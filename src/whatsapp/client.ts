import type {
  WASocket,
  ConnectionState as BaileysConnectionState,
  WAVersion,
  WAMessage,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import path from 'path';
import fs from 'fs';
import QRCode from 'qrcode';
import { config, GroupCaptureConfig } from '../config';
import { logger } from '../utils/logger';
import { normalizeGroupJid } from '../utils/phone';
import { ConnectionState, WhatsAppStatus } from './types';
import { WarmupTracker, warmupTracker } from '../antiban/warmup';
import { MessageStore, messageStore } from '../storage/messageStore';

type BaileysModule = typeof import('@whiskeysockets/baileys');
const loadBaileys = new Function('return import("@whiskeysockets/baileys")') as () => Promise<BaileysModule>;

export interface WhatsAppClientOptions {
  accountId?: string;
  sessionDir?: string;
  messageStore?: MessageStore;
  warmupTracker?: WarmupTracker;
  getWebhookUrl?: () => string;
  getGroupCaptureConfig?: () => GroupCaptureConfig;
}

export class WhatsAppClient {
  private sock: WASocket | null = null;
  private accountId: string;
  private sessionDir: string;
  private store: MessageStore;
  private warmup: WarmupTracker;
  private getWebhookUrl: () => string;
  private getGroupCaptureConfig: () => GroupCaptureConfig;
  private connectionState: ConnectionState = 'DISCONNECTED';
  private qrCodeRaw: string | null = null;
  private qrCodeDataUrl: string | null = null;
  private userJid: string | null = null;
  private userName: string | null = null;
  private lastConnected: Date | null = null;
  private isReconnecting = false;
  private isInitializing = false;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private apiSentMessageIds = new Set<string>();

  constructor(options?: WhatsAppClientOptions) {
    this.accountId = options?.accountId || 'default';
    this.sessionDir = options?.sessionDir || path.join(config.dataDir, 'sessions');
    this.store = options?.messageStore || messageStore;
    this.warmup = options?.warmupTracker || warmupTracker;
    this.getWebhookUrl = options?.getWebhookUrl || (() => config.webhookUrl);
    this.getGroupCaptureConfig =
      options?.getGroupCaptureConfig ||
      (() => ({
        captureGroupMessages: config.captureGroupMessages,
        captureGroupJid: normalizeGroupJid(config.captureGroupJid),
      }));
    if (!fs.existsSync(this.sessionDir)) {
      fs.mkdirSync(this.sessionDir, { recursive: true });
    }
  }

  private async resolveWaVersion(baileys: BaileysModule): Promise<WAVersion> {
    const waWeb = await baileys.fetchLatestWaWebVersion({ signal: AbortSignal.timeout(10000) } as any);
    if (waWeb.isLatest) {
      logger.info({ version: waWeb.version.join('.'), source: 'wa-web' }, 'Versão do WhatsApp Web obtida com sucesso.');
      return waWeb.version;
    }

    logger.warn({ err: waWeb.error }, 'Falha ao obter versão do WhatsApp Web; tentando fallback do Baileys.');
    const baileysLatest = await baileys.fetchLatestBaileysVersion({ signal: AbortSignal.timeout(10000) } as any);
    logger.info(
      { version: baileysLatest.version.join('.'), isLatest: baileysLatest.isLatest, source: 'baileys' },
      'Usando versão de fallback do WhatsApp Web.'
    );
    return baileysLatest.version;
  }

  public async initialize(): Promise<void> {
    if (this.sock || this.isInitializing) {
      logger.info('Cliente WhatsApp já instanciado ou em inicialização.');
      return;
    }

    this.isInitializing = true;
    try {
      this.connectionState = 'CONNECTING';
      const baileys = await loadBaileys();
      const makeWASocket = (baileys as any).default ?? (baileys as any).makeWASocket;
      const { DisconnectReason, useMultiFileAuthState, Browsers, makeCacheableSignalKeyStore } = baileys;
      const baileysLogger = logger.child({ module: 'baileys' });

      const { state, saveCreds } = await useMultiFileAuthState(this.sessionDir);
      this.store.reconcileLidContactsFromSessions(this.sessionDir);
      const auth = makeCacheableSignalKeyStore
        ? { creds: state.creds, keys: makeCacheableSignalKeyStore(state.keys, baileysLogger as any) }
        : state;
      const version = await this.resolveWaVersion(baileys);

      // Instanciação com assinatura de navegador realista (evita detecção de headless)
      const sock: WASocket = makeWASocket({
        version,
        auth,
        // Usando identificador oficial de Desktop macOS/Chrome
        browser: Browsers.macOS('Desktop'),
        syncFullHistory: true,
        markOnlineOnConnect: true,
        logger: baileysLogger as any,
      });
      this.sock = sock;

      sock.ev.on('creds.update', saveCreds);

      sock.ev.on('contacts.upsert', async (contacts) => {
        await this.syncContactsFromBaileys(contacts);
      });

      sock.ev.on('contacts.update', async (updates) => {
        await this.syncContactsFromBaileys(updates);
      });

      sock.ev.on('messaging-history.set', async ({ chats, contacts }) => {
        if (contacts?.length) {
          await this.syncContactsFromBaileys(contacts);
        }
        if (chats?.length) {
          this.store.syncChatsFromBaileys(chats, this.sessionDir);
        }
      });

      sock.ev.on('chats.upsert', (chats) => {
        if (chats?.length) {
          this.store.syncChatsFromBaileys(chats, this.sessionDir);
        }
      });

      sock.ev.on('connection.update', async (update: Partial<BaileysConnectionState> & { qr?: string }) => {
        if (this.sock !== sock) return;
        const { connection, lastDisconnect, qr } = update;

        if (qr) {
          this.qrCodeRaw = qr;
          this.connectionState = 'SCAN_QR';
          try {
            this.qrCodeDataUrl = await QRCode.toDataURL(qr, { width: 320, margin: 2 });
          } catch (e) {
            logger.error({ e }, 'Erro ao gerar QRCode Data URL');
          }
          logger.info('Novo QR Code gerado. Acesse a rota /auth/qr para autenticar seu WhatsApp.');
        }

        if (connection === 'open') {
          this.connectionState = 'CONNECTED';
          this.qrCodeRaw = null;
          this.qrCodeDataUrl = null;
          this.lastConnected = new Date();
          this.userJid = this.sock?.user?.id || null;
          this.userName = this.sock?.user?.name || 'WhatsApp User';
          this.isReconnecting = false;
          logger.info({ user: this.userJid, name: this.userName }, 'WhatsApp Conectado com Sucesso!');
        }

        if (connection === 'close') {
          this.connectionState = 'DISCONNECTED';
          this.qrCodeRaw = null;
          this.qrCodeDataUrl = null;
          const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
          const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

          logger.warn({ statusCode, shouldReconnect }, 'Conexão com WhatsApp encerrada.');

          if (shouldReconnect) {
            if (!this.isReconnecting) {
              this.isReconnecting = true;
              logger.info('Tentando reconexão automática em 5 segundos...');
              if (this.reconnectTimer) {
                clearTimeout(this.reconnectTimer);
              }
              this.reconnectTimer = setTimeout(() => {
                this.reconnectTimer = null;
                this.isReconnecting = false;
                this.sock = null;
                this.initialize();
              }, 5000);
            }
          } else {
            logger.error('Sessão desconectada/revogada pelo WhatsApp (Logged Out). Limpando credenciais locais e reiniciando para gerar novo QR Code...');
            this.clearSession();
            this.reconnectTimer = setTimeout(() => {
              this.reconnectTimer = null;
              this.initialize();
            }, 1500);
          }
        }
      });

      // Captura de mensagens recebidas (Inbound) e enviadas pelo celular (Outbound phone)
      sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        for (const msg of messages) {
          const from = msg.key.remoteJid;
          if (!from || from === 'status@broadcast' || from.endsWith('@broadcast')) continue;

          if (from.endsWith('@g.us')) {
            const groupConfig = this.getGroupCaptureConfig();
            if (!groupConfig.captureGroupMessages) {
              continue;
            }
            const targetGroupJid = normalizeGroupJid(groupConfig.captureGroupJid);
            if (targetGroupJid && from !== targetGroupJid) {
              continue;
            }
          }

          // Mensagens enviadas pela própria conta (celular / WhatsApp Web)
          if (msg.key.fromMe) {
            const waMessageId = msg.key.id || undefined;
            if (this.isApiSentMessage(waMessageId)) continue;

            const text = this.extractMessageText(msg.message, true);
            if (!text) continue;

            const resolved = await this.resolveContactJid(from, (msg.key as any).remoteJidAlt);

            this.store.recordOutbound({
              id: waMessageId || `phone_${Date.now()}`,
              waMessageId,
              source: 'phone',
              phone: resolved.phone,
              jid: resolved.jid,
              content: text,
              status: 'SENT',
              timestamp: msg.messageTimestamp
                ? new Date(Number(msg.messageTimestamp) * 1000).toISOString()
                : new Date().toISOString(),
            });

            logger.info({ to: resolved.jid, targetPhone: resolved.phone, text }, 'Mensagem enviada pelo celular registrada (Outbound phone)');
            continue;
          }

          this.warmup.incrementInbound();
          const pushName = msg.pushName || 'Desconhecido';
          const text = this.extractMessageText(msg.message, false) || '[Mídia/Outro]';

          // Extrai número ou JID individual resolvendo @lid para número real
          let inboundJid = from;
          let senderPhone: string;
          if (from.endsWith('@g.us')) {
            if (msg.key.participant) {
              const resolvedParticipant = await this.resolveContactJid(
                msg.key.participant,
                (msg.key as any).participantAlt
              );
              senderPhone = resolvedParticipant.phone;
            } else {
              senderPhone = from.replace(/@g\.us$/g, '');
            }
          } else {
            const resolved = await this.resolveContactJid(from, (msg.key as any).remoteJidAlt);
            inboundJid = resolved.jid;
            senderPhone = resolved.phone;
          }

          // Registra no banco persistente de mensagens e contatos
          this.store.recordInbound({
            id: msg.key.id || `in_${Date.now()}`,
            phone: senderPhone,
            jid: inboundJid,
            pushName,
            text,
            timestamp: msg.messageTimestamp
              ? new Date(Number(msg.messageTimestamp) * 1000).toISOString()
              : new Date().toISOString(),
          });

          logger.info({ from: inboundJid, senderPhone, pushName, text }, 'Mensagem recebida registrada (Inbound dialogue +1)');

          // Disparar Webhook caso configurado
          const webhookUrl = this.getWebhookUrl();
          if (webhookUrl) {
            const mediaInfo = await this.extractInboundMedia(msg, baileys);
            const quoted = this.extractQuotedInfo(msg.message);
            this.forwardToWebhook({
              accountId: this.accountId,
              messageId: msg.key.id || null,
              from: inboundJid,
              senderPhone,
              pushName,
              isGroup: from.endsWith('@g.us'),
              type: mediaInfo ? mediaInfo.type : 'text',
              text,
              media: mediaInfo ? mediaInfo.media : null,
              quoted,
              timestamp: msg.messageTimestamp,
            });
          }
        }
      });

    } catch (err) {
      this.connectionState = 'DISCONNECTED';
      logger.error({ err }, 'Erro ao inicializar WhatsApp Client');
    } finally {
      this.isInitializing = false;
    }
  }

  public markApiSentMessage(waMessageId?: string | null): void {
    if (!waMessageId) return;
    this.apiSentMessageIds.add(waMessageId);
    if (this.apiSentMessageIds.size > 1000) {
      const oldest = this.apiSentMessageIds.values().next().value;
      if (oldest) {
        this.apiSentMessageIds.delete(oldest);
      }
    }
  }

  public isApiSentMessage(waMessageId?: string | null): boolean {
    return Boolean(waMessageId && this.apiSentMessageIds.has(waMessageId));
  }

  private async syncContactsFromBaileys(
    contacts: Array<{ id?: string | null; lid?: string | null; phoneNumber?: string | null; name?: string | null }>
  ): Promise<void> {
    const entries: Array<{ phone: string; name: string }> = [];

    for (const c of contacts) {
      const savedName = c.name?.trim();
      if (!savedName || !c.id || c.id.endsWith('@g.us') || c.id === 'status@broadcast' || c.id.endsWith('@broadcast')) {
        continue;
      }

      const altJid = c.phoneNumber || (c.id.endsWith('@s.whatsapp.net') ? c.lid : undefined);
      const resolved = await this.resolveContactJid(c.id, altJid);
      if (resolved.phone) {
        entries.push({ phone: resolved.phone, name: savedName });
      }
    }

    if (entries.length > 0) {
      const updated = this.store.upsertSavedContactNames(entries);
      if (updated > 0) {
        logger.info({ updated, totalReceived: entries.length }, 'Nomes da agenda de contatos sincronizados.');
      }
    }
  }

  private normalizePhoneFromJid(jidOrPhone: string): string {
    return jidOrPhone.split('@')[0].split(':')[0].replace(/\D/g, '');
  }

  private async resolveContactJid(jid: string, altJid?: string | null): Promise<{ jid: string; phone: string }> {
    if (jid.endsWith('@g.us')) {
      return { jid, phone: jid.replace(/@g\.us$/g, '') };
    }

    if (jid.endsWith('@lid')) {
      const lidPhone = this.normalizePhoneFromJid(jid);
      let realPhone = '';

      if (altJid && !altJid.endsWith('@lid') && !altJid.endsWith('@g.us')) {
        realPhone = this.normalizePhoneFromJid(altJid);
      }

      if (!realPhone) {
        try {
          const pn = await (this.sock as any)?.signalRepository?.lidMapping?.getPNForLID?.(jid);
          if (typeof pn === 'string' && pn.trim()) {
            realPhone = this.normalizePhoneFromJid(pn);
          }
        } catch {}
      }

      if (!realPhone && lidPhone) {
        try {
          const mappingFile = path.join(this.sessionDir, `lid-mapping-${lidPhone}_reverse.json`);
          if (fs.existsSync(mappingFile)) {
            const parsed = JSON.parse(fs.readFileSync(mappingFile, 'utf-8'));
            if (typeof parsed === 'string' && parsed.trim()) {
              realPhone = this.normalizePhoneFromJid(parsed);
            }
          }
        } catch {}
      }

      if (realPhone) {
        const realJid = `${realPhone}@s.whatsapp.net`;
        this.store.mergeLidContact(lidPhone, realPhone, realJid);
        return { jid: realJid, phone: realPhone };
      }

      return { jid, phone: lidPhone };
    }

    const phone = this.normalizePhoneFromJid(jid);
    const normalizedJid = phone ? `${phone}@s.whatsapp.net` : jid;

    if (altJid && altJid.endsWith('@lid') && phone) {
      const lidPhone = this.normalizePhoneFromJid(altJid);
      if (lidPhone) {
        this.store.mergeLidContact(lidPhone, phone, normalizedJid);
      }
    }

    return { jid: normalizedJid, phone };
  }

  private extractMessageText(message: any, isFromMe: boolean): string | null {
    if (!message) return null;

    const unwrapped =
      message.ephemeralMessage?.message ||
      message.viewOnceMessage?.message ||
      message.viewOnceMessageV2?.message ||
      message.documentWithCaptionMessage?.message ||
      message;

    if (unwrapped.conversation) return unwrapped.conversation;
    if (unwrapped.extendedTextMessage?.text) return unwrapped.extendedTextMessage.text;
    if (unwrapped.imageMessage) return unwrapped.imageMessage.caption || '[Imagem]';
    if (unwrapped.videoMessage) return unwrapped.videoMessage.caption || '[Vídeo]';
    if (unwrapped.audioMessage) return '[Áudio]';
    if (unwrapped.documentMessage) {
      return unwrapped.documentMessage.caption ||
        (unwrapped.documentMessage.fileName ? `[Documento: ${unwrapped.documentMessage.fileName}]` : '[Documento]');
    }
    if (unwrapped.stickerMessage) return '[Figurinha]';
    if (unwrapped.contactMessage || unwrapped.contactsArrayMessage) return '[Contato]';
    if (unwrapped.locationMessage) return '[Localização]';

    return isFromMe ? null : '[Mídia/Outro]';
  }

  private extractQuotedInfo(message: any): { messageId: string | null; text: string | null; participant: string | null } | null {
    if (!message) return null;

    // Desembrulha mensagens encapsuladas (ephemeral / viewOnce)
    const inner =
      message.ephemeralMessage?.message ||
      message.viewOnceMessage?.message ||
      message.viewOnceMessageV2?.message ||
      message;

    const contextInfo =
      inner.extendedTextMessage?.contextInfo ||
      inner.imageMessage?.contextInfo ||
      inner.videoMessage?.contextInfo ||
      inner.documentMessage?.contextInfo ||
      inner.audioMessage?.contextInfo ||
      inner.stickerMessage?.contextInfo ||
      null;

    if (!contextInfo?.stanzaId && !contextInfo?.quotedMessage) {
      return null;
    }

    const quotedText = contextInfo.quotedMessage
      ? this.extractMessageText(contextInfo.quotedMessage, false) || null
      : null;

    return {
      messageId: contextInfo.stanzaId || null,
      text: quotedText,
      participant: contextInfo.participant || null,
    };
  }

  private async extractInboundMedia(
    msg: WAMessage,
    baileys: BaileysModule
  ): Promise<{
    type: 'image' | 'document' | 'audio' | 'video';
    media: { mimetype: string; fileName: string | null; base64: string };
  } | null> {
    const raw = msg.message;
    if (!raw) return null;

    const unwrapped =
      raw.ephemeralMessage?.message ||
      raw.viewOnceMessage?.message ||
      raw.viewOnceMessageV2?.message ||
      raw.documentWithCaptionMessage?.message ||
      raw;

    let type: 'image' | 'document' | 'audio' | 'video' | null = null;
    let mimetype = 'application/octet-stream';
    let fileName: string | null = null;

    if (unwrapped.imageMessage) {
      type = 'image';
      mimetype = unwrapped.imageMessage.mimetype || 'image/jpeg';
    } else if (unwrapped.documentMessage) {
      type = 'document';
      mimetype = unwrapped.documentMessage.mimetype || 'application/pdf';
      fileName = unwrapped.documentMessage.fileName || null;
    } else if (unwrapped.audioMessage) {
      type = 'audio';
      mimetype = unwrapped.audioMessage.mimetype || 'audio/ogg';
    } else if (unwrapped.videoMessage) {
      type = 'video';
      mimetype = unwrapped.videoMessage.mimetype || 'video/mp4';
    }

    if (!type) return null;

    try {
      const buffer = (await baileys.downloadMediaMessage(
        msg,
        'buffer',
        {},
        {
          logger: logger as any,
          reuploadRequest: this.sock!.updateMediaMessage,
        }
      )) as Buffer;

      return {
        type,
        media: {
          mimetype,
          fileName,
          base64: buffer.toString('base64'),
        },
      };
    } catch (err) {
      logger.warn({ err, messageId: msg.key.id, type }, 'Falha ao baixar mídia recebida para o Webhook.');
      return null;
    }
  }

  private async forwardToWebhook(payload: Record<string, any>) {
    const webhookUrl = this.getWebhookUrl();
    if (!webhookUrl) return;

    try {
      await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      logger.warn({ err, accountId: this.accountId }, 'Falha ao enviar mensagem recebida para o Webhook configurado.');
    }
  }

  public async requestPairingCode(phoneNumber: string): Promise<string> {
    if (this.isReady()) {
      throw new Error('WhatsApp já está conectado nesta conta.');
    }

    const cleanPhone = phoneNumber.replace(/\D/g, '');
    if (cleanPhone.length < 10 || cleanPhone.length > 15) {
      throw new Error('Número de telefone inválido para pareamento. Informe DDI + DDD + número (ex: 5511999998888).');
    }

    if (!this.sock && !this.isInitializing) {
      this.initialize().catch((err) => {
        logger.error({ err, accountId: this.accountId }, 'Erro ao inicializar socket para Pairing Code');
      });
    }

    // Aguarda o socket ser instanciado pelo initialize()
    const deadline = Date.now() + 15000;
    while (!this.sock && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 250));
    }

    if (!this.sock) {
      throw new Error('Não foi possível inicializar a sessão do WhatsApp a tempo.');
    }

    if (this.sock.authState?.creds?.registered) {
      throw new Error('Esta sessão já está registrada. Faça logout antes de parear outro número.');
    }

    const code = await this.sock.requestPairingCode(cleanPhone);
    return code;
  }

  public clearSession(): void {
    try {
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
      this.isReconnecting = false;
      const oldSock = this.sock;
      this.sock = null;
      oldSock?.end(undefined);
      this.userJid = null;
      this.userName = null;
      this.connectionState = 'DISCONNECTED';
      this.qrCodeRaw = null;
      this.qrCodeDataUrl = null;

      if (fs.existsSync(this.sessionDir)) {
        fs.rmSync(this.sessionDir, { recursive: true, force: true });
        fs.mkdirSync(this.sessionDir, { recursive: true });
      }
      logger.info('Sessão limpa com sucesso.');
    } catch (err) {
      logger.error({ err }, 'Erro ao limpar pasta de sessão');
    }
  }

  public getStatus(): WhatsAppStatus {
    return {
      state: this.connectionState,
      userJid: this.userJid,
      userName: this.userName,
      qrCodeDataUrl: this.qrCodeDataUrl,
      lastConnected: this.lastConnected,
    };
  }

  public setGroupCaptureConfigGetter(getter: () => GroupCaptureConfig): void {
    this.getGroupCaptureConfig = getter;
  }

  public async getGroups(): Promise<Array<{ jid: string; name: string; participantsCount?: number }>> {
    if (this.sock && this.isReady() && typeof (this.sock as any).groupFetchAllParticipating === 'function') {
      try {
        const groupsMap = (await (this.sock as any).groupFetchAllParticipating()) as Record<string, any>;
        return Object.values(groupsMap || {})
          .map((g: any) => ({
            jid: String(g.id),
            name: String(g.subject || g.id),
            participantsCount: Array.isArray(g.participants) ? g.participants.length : undefined,
          }))
          .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
      } catch (err) {
        logger.warn({ err, accountId: this.accountId }, 'Falha ao buscar grupos participantes no WhatsApp; usando histórico local.');
      }
    }

    const stored = this.store.getContacts({ chatType: 'group', limit: 100 });
    return stored.contacts
      .map((c) => ({
        jid: c.jid,
        name: c.name || c.formattedPhone || c.phone,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  }

  public getRawSocket(): WASocket | null {
    return this.sock;
  }

  public isReady(): boolean {
    return this.connectionState === 'CONNECTED' && this.sock !== null;
  }

  /**
   * Verifica se o número existe na rede do WhatsApp antes de qualquer envio.
   * Evita penalizações de entrega (delivery failure penalties da Meta).
   */
  public async checkNumberExists(jidCandidates: string[]): Promise<string | null> {
    if (!this.sock || !this.isReady()) {
      throw new Error('WhatsApp não está conectado.');
    }

    try {
      for (const jid of jidCandidates) {
        const cleanNumber = jid.split('@')[0];
        const results = await this.sock.onWhatsApp(cleanNumber);
        if (results && results.length > 0 && results[0].exists) {
          return results[0].jid;
        }
      }
      return null;
    } catch (err) {
      logger.error({ err, jidCandidates }, 'Erro ao consultar onWhatsApp');
      return null;
    }
  }
}

export const waClient = new WhatsAppClient();
