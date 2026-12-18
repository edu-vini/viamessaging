import fs from 'fs';
import path from 'path';
import { config, GroupCaptureConfig } from '../config';
import { logger } from '../utils/logger';
import { normalizeGroupJid } from '../utils/phone';
import { WhatsAppClient, waClient } from '../whatsapp/client';
import { WarmupTracker, warmupTracker } from '../antiban/warmup';
import { MessageStore, messageStore } from '../storage/messageStore';
import { AntiBanQueue, antiBanQueue } from '../antiban/queue';
import { accountStore } from './accountStore';

export interface TenantContext {
  accountId: string;
  waClient: WhatsAppClient;
  warmupTracker: WarmupTracker;
  messageStore: MessageStore;
  antiBanQueue: AntiBanQueue;
  getAntibanConfig: () => typeof config.antiban;
  getWebhookUrl: () => string;
  getGroupCaptureConfig: () => GroupCaptureConfig;
  updateGroupCaptureConfig: (patch: Partial<GroupCaptureConfig>) => GroupCaptureConfig;
}

export class TenantManager {
  private tenants: Map<string, TenantContext> = new Map();

  private defaultGroupConfigPath: string;
  private defaultGroupConfigCache: GroupCaptureConfig | null = null;

  constructor() {
    this.defaultGroupConfigPath = path.join(config.dataDir, 'group-capture.json');

    const getDefaultGroupCaptureConfig = (): GroupCaptureConfig => {
      if (this.defaultGroupConfigCache) {
        return this.defaultGroupConfigCache;
      }
      const fallback: GroupCaptureConfig = {
        captureGroupMessages: config.captureGroupMessages,
        captureGroupJid: normalizeGroupJid(config.captureGroupJid),
      };
      try {
        if (fs.existsSync(this.defaultGroupConfigPath)) {
          const parsed = JSON.parse(fs.readFileSync(this.defaultGroupConfigPath, 'utf-8'));
          this.defaultGroupConfigCache = {
            captureGroupMessages:
              typeof parsed.captureGroupMessages === 'boolean'
                ? parsed.captureGroupMessages
                : fallback.captureGroupMessages,
            captureGroupJid:
              parsed.captureGroupJid !== undefined
                ? normalizeGroupJid(parsed.captureGroupJid)
                : fallback.captureGroupJid,
          };
          return this.defaultGroupConfigCache;
        }
      } catch (err) {
        logger.warn({ err }, 'Não foi possível ler group-capture.json; usando valores padrão.');
      }
      this.defaultGroupConfigCache = fallback;
      return fallback;
    };

    const updateDefaultGroupCaptureConfig = (patch: Partial<GroupCaptureConfig>): GroupCaptureConfig => {
      const current = getDefaultGroupCaptureConfig();
      const next: GroupCaptureConfig = {
        captureGroupMessages:
          patch.captureGroupMessages !== undefined ? patch.captureGroupMessages : current.captureGroupMessages,
        captureGroupJid:
          patch.captureGroupJid !== undefined ? normalizeGroupJid(patch.captureGroupJid) : current.captureGroupJid,
      };
      this.defaultGroupConfigCache = next;
      try {
        if (!fs.existsSync(config.dataDir)) {
          fs.mkdirSync(config.dataDir, { recursive: true });
        }
        fs.writeFileSync(this.defaultGroupConfigPath, JSON.stringify(next, null, 2), 'utf-8');
      } catch (err) {
        logger.error({ err }, 'Erro ao salvar group-capture.json');
      }
      return next;
    };

    waClient.setGroupCaptureConfigGetter(getDefaultGroupCaptureConfig);

    // Registra a conta 'default' usando os singletons/diretórios originais para retrocompatibilidade
    this.tenants.set('default', {
      accountId: 'default',
      waClient,
      warmupTracker,
      messageStore,
      antiBanQueue,
      getAntibanConfig: () => config.antiban,
      getWebhookUrl: () => config.webhookUrl,
      getGroupCaptureConfig: getDefaultGroupCaptureConfig,
      updateGroupCaptureConfig: updateDefaultGroupCaptureConfig,
    });
  }

  public getTenant(accountId: string = 'default'): TenantContext {
    const existing = this.tenants.get(accountId);
    if (existing) {
      return existing;
    }

    const accountDir = path.join(config.dataDir, 'accounts', accountId);
    const sessionDir = path.join(accountDir, 'sessions');
    if (!fs.existsSync(sessionDir)) {
      fs.mkdirSync(sessionDir, { recursive: true });
    }

    const getAntibanConfig = (): typeof config.antiban => {
      const record = accountStore.findById(accountId);
      return {
        ...config.antiban,
        ...(record?.antiban || {}),
      };
    };

    const getWebhookUrl = (): string => {
      const record = accountStore.findById(accountId);
      return record?.webhookUrl || '';
    };

    const getGroupCaptureConfig = (): GroupCaptureConfig => {
      const record = accountStore.findById(accountId);
      return {
        captureGroupMessages:
          record?.captureGroupMessages !== undefined ? record.captureGroupMessages : config.captureGroupMessages,
        captureGroupJid: normalizeGroupJid(
          record?.captureGroupJid !== undefined ? record.captureGroupJid : config.captureGroupJid
        ),
      };
    };

    const updateGroupCaptureConfig = (patch: Partial<GroupCaptureConfig>): GroupCaptureConfig => {
      accountStore.update(accountId, {
        ...(patch.captureGroupMessages !== undefined ? { captureGroupMessages: patch.captureGroupMessages } : {}),
        ...(patch.captureGroupJid !== undefined ? { captureGroupJid: patch.captureGroupJid } : {}),
      });
      return getGroupCaptureConfig();
    };

    const antiban = getAntibanConfig();
    const tenantWarmup = new WarmupTracker(accountDir, {
      defaultProfile: antiban.warmupProfile,
      defaultCustomDailyLimit: antiban.customDailyLimit,
    });
    const tenantStore = new MessageStore(accountDir, tenantWarmup);
    const tenantWaClient = new WhatsAppClient({
      accountId,
      sessionDir,
      messageStore: tenantStore,
      warmupTracker: tenantWarmup,
      getWebhookUrl,
      getGroupCaptureConfig,
    });
    const tenantQueue = new AntiBanQueue({
      waClient: tenantWaClient,
      warmupTracker: tenantWarmup,
      messageStore: tenantStore,
      getAntibanConfig,
    });

    const ctx: TenantContext = {
      accountId,
      waClient: tenantWaClient,
      warmupTracker: tenantWarmup,
      messageStore: tenantStore,
      antiBanQueue: tenantQueue,
      getAntibanConfig,
      getWebhookUrl,
      getGroupCaptureConfig,
      updateGroupCaptureConfig,
    };

    this.tenants.set(accountId, ctx);
    return ctx;
  }

  public getLoadedTenant(accountId: string): TenantContext | undefined {
    return this.tenants.get(accountId);
  }

  /**
   * Inicializa todas as contas ativas que já possuem sessão salva (creds.json).
   * Não vincula nem inicia automaticamente uma conta principal para o administrador.
   */
  public initializeSavedTenants(): void {
    for (const acc of accountStore.list()) {
      if (!acc.active) continue;
      const credsPath = path.join(config.dataDir, 'accounts', acc.id, 'sessions', 'creds.json');
      if (fs.existsSync(credsPath)) {
        const tenant = this.getTenant(acc.id);
        tenant.waClient.initialize().catch((err) => {
          logger.error({ err, accountId: acc.id }, 'Erro ao reconectar sessão da conta no startup');
        });
      }
    }
  }

  public destroyTenant(accountId: string, removeFiles: boolean = false): void {
    if (accountId === 'default') return;

    const tenant = this.tenants.get(accountId);
    if (tenant) {
      tenant.antiBanQueue.clearQueue();
      tenant.waClient.clearSession();
      this.tenants.delete(accountId);
    }

    if (removeFiles) {
      const accountDir = path.join(config.dataDir, 'accounts', accountId);
      if (fs.existsSync(accountDir)) {
        fs.rmSync(accountDir, { recursive: true, force: true });
      }
    }
  }
}

export const tenantManager = new TenantManager();
