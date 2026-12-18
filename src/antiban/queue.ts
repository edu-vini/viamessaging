import { config } from '../config';
import { logger } from '../utils/logger';
import { WhatsAppClient, waClient } from '../whatsapp/client';
import { QueuedMessage, SendMessageOptions } from '../whatsapp/types';
import { parseSpintax, addAntiHashJitter } from './spintax';
import { evaluateMessageSafety } from './safety';
import { WarmupTracker, warmupTracker } from './warmup';
import { getBrazilianPhoneVariations } from '../utils/phone';
import { MessageStore, messageStore } from '../storage/messageStore';

export interface AntiBanQueueDeps {
  waClient?: WhatsAppClient;
  warmupTracker?: WarmupTracker;
  messageStore?: MessageStore;
  getAntibanConfig?: () => typeof config.antiban;
}

export class AntiBanQueue {
  private queue: QueuedMessage[] = [];
  private isProcessing = false;
  private consecutiveSent = 0;
  private recentSentHistory: QueuedMessage[] = [];
  private client: WhatsAppClient;
  private warmup: WarmupTracker;
  private store: MessageStore;
  private getAntibanConfig: () => typeof config.antiban;

  constructor(deps?: AntiBanQueueDeps) {
    this.client = deps?.waClient || waClient;
    this.warmup = deps?.warmupTracker || warmupTracker;
    this.store = deps?.messageStore || messageStore;
    this.getAntibanConfig = deps?.getAntibanConfig || (() => config.antiban);
  }

  public getQueueStatus() {
    const antiban = this.getAntibanConfig();
    return {
      isProcessing: this.isProcessing,
      queueLength: this.queue.length,
      pendingCount: this.queue.filter(m => m.status === 'PENDING').length,
      consecutiveSentInBatch: this.consecutiveSent,
      coolDownThreshold: antiban.coolDownEveryN,
      recentHistory: this.recentSentHistory.slice(-10),
    };
  }

  public clearQueue(): number {
    const count = this.queue.length;
    this.queue = [];
    logger.info({ count }, 'Fila de mensagens cancelada e esvaziada pelo usuário.');
    return count;
  }

  public async enqueue(options: SendMessageOptions): Promise<{ id: string; queued: boolean; message: string; warnings?: string[] }> {
    // 1. Processar Spintax e Variáveis
    let finalMessage = parseSpintax(options.message, options.variables || {});
    finalMessage = addAntiHashJitter(finalMessage);

    // 2. Análise de Segurança Anti-Spam
    const warnings: string[] = [];
    if (!options.skipSafetyCheck) {
      const safety = evaluateMessageSafety(finalMessage);
      if (!safety.safe) {
        throw new Error(`Mensagem bloqueada pelo filtro de segurança anti-ban: ${safety.warnings.join('; ')}`);
      }
      if (safety.warnings.length > 0) {
        warnings.push(...safety.warnings);
      }
    }

    // 3. Checar cota de aquecimento
    const quota = this.warmup.canSend();
    if (!quota.allowed) {
      throw new Error(`Envio recusado: ${quota.reason}`);
    }

    // 4. Resolver variações do número
    const variations = getBrazilianPhoneVariations(options.phone);
    const targetJid = variations[0]; // será verificado via onWhatsApp antes do disparo

    const item: QueuedMessage = {
      id: `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      phone: options.phone,
      targetJid,
      originalMessage: options.message,
      finalMessage,
      priority: options.priority || 'normal',
      createdAt: new Date(),
      status: 'PENDING',
    };

    if (item.priority === 'urgent') {
      this.queue.unshift(item);
    } else {
      this.queue.push(item);
    }

    logger.info({ id: item.id, phone: item.phone, queueSize: this.queue.length }, 'Nova mensagem enfileirada no motor Anti-Ban.');

    // Inicia o loop de processamento se estiver parado
    this.triggerProcess();

    return {
      id: item.id,
      queued: true,
      message: 'Mensagem aceita e agendada na fila anti-ban com cadência humana.',
      warnings: warnings.length > 0 ? warnings : undefined,
    };
  }

  private triggerProcess(): void {
    if (this.isProcessing) return;
    this.isProcessing = true;
    this.processLoop().catch((err) => {
      logger.error({ err }, 'Erro inesperado no loop da fila Anti-Ban');
      this.isProcessing = false;
    });
  }

  private async processLoop(): Promise<void> {
    while (this.queue.length > 0) {
      const antiban = this.getAntibanConfig();
      // 1. Verificar se o cliente WhatsApp está conectado
      if (!this.client.isReady()) {
        logger.warn('WhatsApp desconectado. Aguardando 10 segundos antes de tentar novamente...');
        await this.sleep(10000);
        continue;
      }

      // 2. Verificar Modo Noturno (Sleep Mode)
      if (antiban.nightSleepEnabled) {
        const currentHour = new Date().getHours();
        const isNight = antiban.nightSleepStartHour > antiban.nightSleepEndHour
          ? (currentHour >= antiban.nightSleepStartHour || currentHour < antiban.nightSleepEndHour)
          : (currentHour >= antiban.nightSleepStartHour && currentHour < antiban.nightSleepEndHour);

        if (isNight) {
          const nextItem = this.queue[0];
          if (nextItem && nextItem.priority !== 'urgent') {
            logger.info({ currentHour }, 'Modo noturno ativo (22h - 08h). Pausando envios por 15 minutos para simular descanso humano.');
            await this.sleep(15 * 60 * 1000);
            continue;
          }
        }
      }

      // 3. Verificar se precisa de pausa de resfriamento (Cool-down)
      if (this.consecutiveSent >= antiban.coolDownEveryN) {
        logger.info(
          { consecutiveSent: this.consecutiveSent, coolDownMinutes: antiban.coolDownMinutes },
          `Atingido o lote de ${antiban.coolDownEveryN} mensagens. Iniciando pausa de resfriamento (cool-down) de ${antiban.coolDownMinutes} minutos...`
        );
        this.consecutiveSent = 0;
        await this.sleep(antiban.coolDownMinutes * 60 * 1000);
      }

      // 4. Pegar próximo item
      const item = this.queue.shift();
      if (!item) break;

      item.status = 'PROCESSING';

      try {
        const waMessageId = await this.sendMessageWithHumanEmulation(item);
        item.status = 'SENT';
        this.consecutiveSent++;
        this.warmup.incrementSent();
        this.recentSentHistory.push(item);
        if (this.recentSentHistory.length > 50) this.recentSentHistory.shift();

        // Registra disparo com sucesso no MessageStore persistente
        this.store.recordOutbound({
          id: item.id,
          waMessageId,
          source: 'api',
          phone: item.phone,
          jid: item.targetJid,
          content: item.finalMessage,
          originalContent: item.originalMessage,
          status: 'SENT',
          priority: item.priority,
        });

        // 5. Aplicar atraso aleatório (Jitter gaussiano simulado)
        if (this.queue.length > 0) {
          const delaySeconds = this.getRandomDelay(
            antiban.minDelaySeconds,
            antiban.maxDelaySeconds
          );
          logger.info({ delaySeconds, remainingInQueue: this.queue.length }, `Aguardando ${delaySeconds}s antes da próxima mensagem para evitar detecção de robô.`);
          await this.sleep(delaySeconds * 1000);
        }

      } catch (err: any) {
        item.status = 'FAILED';
        item.error = err.message || 'Falha no envio';
        this.warmup.incrementFailed();
        this.recentSentHistory.push(item);

        // Registra falha no MessageStore persistente
        this.store.recordOutbound({
          id: item.id,
          phone: item.phone,
          jid: item.targetJid,
          content: item.finalMessage,
          originalContent: item.originalMessage,
          status: 'FAILED',
          priority: item.priority,
          error: item.error,
        });

        logger.error({ id: item.id, phone: item.phone, error: item.error, err }, 'Falha ao processar mensagem na fila.');
      }
    }

    this.isProcessing = false;
    logger.info('Fila de mensagens concluída.');
  }

  private async sendMessageWithHumanEmulation(item: QueuedMessage): Promise<string | undefined> {
    const antiban = this.getAntibanConfig();
    const sock = this.client.getRawSocket();
    if (!sock) {
      throw new Error('Socket do WhatsApp indisponível.');
    }

    // A. Validação prévia no WhatsApp para evitar telemetria de número inexistente
    const variations = getBrazilianPhoneVariations(item.phone);
    const validJid = await this.client.checkNumberExists(variations);
    if (!validJid) {
      throw new Error(`O número ${item.phone} não está registrado no WhatsApp.`);
    }

    item.targetJid = validJid;

    // B. Simulação de Presença "Digitando..." proporcional ao tamanho do texto
    if (antiban.simulateTyping) {
      const charCount = item.finalMessage.length;
      // Calcula tempo aproximado: ~40 chars por segundo, respeitando min e max
      const calculatedSeconds = Math.max(
        antiban.minTypingSeconds,
        Math.min(antiban.maxTypingSeconds, Math.round(charCount / 35))
      );

      logger.info({ phone: item.phone, typingDuration: `${calculatedSeconds}s` }, 'Simulando digitação humana (composing)...');
      
      try {
        await sock.sendPresenceUpdate('composing', validJid);
      } catch (e) {
        // Ignora erro de presença caso o contato tenha privacidade restrita
      }

      await this.sleep(calculatedSeconds * 1000);

      try {
        await sock.sendPresenceUpdate('paused', validJid);
      } catch (e) {}
    }

    // C. Disparo real da mensagem
    const sent = await sock.sendMessage(validJid, { text: item.finalMessage });
    const waMessageId = sent?.key?.id || undefined;
    if (waMessageId) {
      this.client.markApiSentMessage(waMessageId);
    }
    logger.info({ id: item.id, waMessageId, targetJid: validJid }, 'Mensagem disparada com sucesso via Baileys.');
    return waMessageId;
  }

  private getRandomDelay(min: number, max: number): number {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

export const antiBanQueue = new AntiBanQueue();
