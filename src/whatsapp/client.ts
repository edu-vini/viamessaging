import makeWASocket, {
  DisconnectReason,
  useMultiFileAuthState,
  Browsers,
  WASocket,
  ConnectionState as BaileysConnectionState,
} from '@whiskeysockets/baileys';
import { Boom } from '@hapi/boom';
import path from 'path';
import fs from 'fs';
import QRCode from 'qrcode';
import { config } from '../config';
import { logger } from '../utils/logger';
import { ConnectionState, WhatsAppStatus } from './types';
import { warmupTracker } from '../antiban/warmup';
import { messageStore } from '../storage/messageStore';

export class WhatsAppClient {
  private sock: WASocket | null = null;
  private sessionDir: string;
  private connectionState: ConnectionState = 'DISCONNECTED';
  private qrCodeRaw: string | null = null;
  private qrCodeDataUrl: string | null = null;
  private userJid: string | null = null;
  private userName: string | null = null;
  private lastConnected: Date | null = null;
  private isReconnecting = false;

  constructor() {
    this.sessionDir = path.join(config.dataDir, 'sessions');
    if (!fs.existsSync(this.sessionDir)) {
      fs.mkdirSync(this.sessionDir, { recursive: true });
    }
  }

  public async initialize(): Promise<void> {
    if (this.sock) {
      logger.info('Cliente WhatsApp já instanciado.');
      return;
    }

    try {
      this.connectionState = 'CONNECTING';
      const { state, saveCreds } = await useMultiFileAuthState(this.sessionDir);

      // Instanciação com assinatura de navegador realista (evita detecção de headless)
      this.sock = makeWASocket({
        auth: state,
        printQRInTerminal: true,
        // Usando identificador oficial de Desktop macOS/Chrome
        browser: Browsers.macOS('Desktop'),
        syncFullHistory: false,
        markOnlineOnConnect: true,
        logger: logger.child({ module: 'baileys' }) as any,
      });

      this.sock.ev.on('creds.update', saveCreds);

      this.sock.ev.on('connection.update', async (update: Partial<BaileysConnectionState> & { qr?: string }) => {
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
          const statusCode = (lastDisconnect?.error as Boom)?.output?.statusCode;
          const shouldReconnect = statusCode !== DisconnectReason.loggedOut;

          logger.warn({ statusCode, shouldReconnect }, 'Conexão com WhatsApp encerrada.');

          if (shouldReconnect) {
            if (!this.isReconnecting) {
              this.isReconnecting = true;
              logger.info('Tentando reconexão automática em 5 segundos...');
              setTimeout(() => {
                this.isReconnecting = false;
                this.sock = null;
                this.initialize();
              }, 5000);
            }
          } else {
            logger.error('Sessão desconectada/revogada pelo WhatsApp (Logged Out). Limpando credenciais locais.');
            this.clearSession();
          }
        }
      });

      // Captura de mensagens recebidas (Inbound) - Crucial para a saúde da conta!
      this.sock.ev.on('messages.upsert', async ({ messages, type }) => {
        if (type !== 'notify') return;

        for (const msg of messages) {
          // Ignora mensagens enviadas pelo próprio bot
          if (msg.key.fromMe) continue;

          const from = msg.key.remoteJid;
          if (!from || from === 'status@broadcast') continue;

          warmupTracker.incrementInbound();
          const pushName = msg.pushName || 'Desconhecido';
          const text = msg.message?.conversation ||
            msg.message?.extendedTextMessage?.text ||
            msg.message?.imageMessage?.caption ||
            msg.message?.videoMessage?.caption ||
            '[Mídia/Outro]';

          // Extrai número ou JID individual
          let senderPhone = from;
          if (from.endsWith('@g.us') && msg.key.participant) {
            senderPhone = msg.key.participant;
          }
          senderPhone = senderPhone.replace(/@s\.whatsapp\.net|@lid|@g\.us/g, '');

          // Registra no banco persistente de mensagens e contatos
          messageStore.recordInbound({
            id: msg.key.id || `in_${Date.now()}`,
            phone: senderPhone,
            jid: from,
            pushName,
            text,
            timestamp: msg.messageTimestamp
              ? new Date(Number(msg.messageTimestamp) * 1000).toISOString()
              : new Date().toISOString(),
          });

          logger.info({ from, senderPhone, pushName, text }, 'Mensagem recebida registrada (Inbound dialogue +1)');

          // Disparar Webhook caso configurado
          if (config.webhookUrl) {
            this.forwardToWebhook({
              from,
              senderPhone,
              pushName,
              text,
              timestamp: msg.messageTimestamp,
            });
          }
        }
      });

    } catch (err) {
      this.connectionState = 'DISCONNECTED';
      logger.error({ err }, 'Erro ao inicializar WhatsApp Client');
    }
  }

  private async forwardToWebhook(payload: Record<string, any>) {
    try {
      await fetch(config.webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch (err) {
      logger.warn({ err }, 'Falha ao enviar mensagem recebida para o Webhook configurado.');
    }
  }

  public clearSession(): void {
    try {
      this.sock?.end(undefined);
      this.sock = null;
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
