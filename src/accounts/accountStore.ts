import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { config } from '../config';
import { logger } from '../utils/logger';
import { normalizeGroupJid } from '../utils/phone';

export interface AccountAntibanConfig {
  minDelaySeconds?: number;
  maxDelaySeconds?: number;
  simulateTyping?: boolean;
  minTypingSeconds?: number;
  maxTypingSeconds?: number;
  coolDownEveryN?: number;
  coolDownMinutes?: number;
  nightSleepEnabled?: boolean;
  nightSleepStartHour?: number;
  nightSleepEndHour?: number;
  warmupProfile?: 'NEW_CHIP' | 'WARMING' | 'MATURE' | 'CUSTOM';
  customDailyLimit?: number;
}

export interface AccountRecord {
  id: string;
  name: string;
  apiKey: string;
  username?: string;
  passwordHash?: string;
  webhookUrl: string;
  active: boolean;
  captureGroupMessages?: boolean;
  captureGroupJid?: string;
  antiban?: AccountAntibanConfig;
  createdAt: string;
  updatedAt: string;
}

export type PublicAccountRecord = Omit<AccountRecord, 'passwordHash'>;

interface AccountsFileData {
  accounts: AccountRecord[];
}

export class AccountStore {
  private filePath: string;
  private accounts: Map<string, AccountRecord> = new Map();
  private keyIndex: Map<string, string> = new Map();

  constructor(dataDir: string = config.dataDir) {
    this.filePath = path.join(dataDir, 'accounts.json');
    this.load();
  }

  private load(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed: AccountsFileData = JSON.parse(raw);
        if (Array.isArray(parsed.accounts)) {
          for (const acc of parsed.accounts) {
            this.accounts.set(acc.id, acc);
            this.keyIndex.set(acc.apiKey, acc.id);
          }
        }
      }
    } catch (err) {
      logger.warn({ err }, 'Não foi possível carregar accounts.json; iniciando vazio.');
    }
  }

  private save(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const data: AccountsFileData = {
        accounts: Array.from(this.accounts.values()),
      };
      fs.writeFileSync(this.filePath, JSON.stringify(data, null, 2), 'utf-8');
    } catch (err) {
      logger.error({ err }, 'Erro ao salvar accounts.json');
    }
  }

  private generateApiKey(): string {
    return `via_${crypto.randomBytes(24).toString('hex')}`;
  }

  private generateAccountId(): string {
    return `acc_${crypto.randomBytes(8).toString('hex')}`;
  }

  private hashPassword(password: string): string {
    const salt = crypto.randomBytes(16).toString('hex');
    const derived = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derived}`;
  }

  public verifyPassword(account: AccountRecord, password: string): boolean {
    if (!account.passwordHash || !password) return false;
    const parts = account.passwordHash.split(':');
    if (parts.length !== 2) return false;
    const [salt, storedHex] = parts;
    const derived = crypto.scryptSync(password, salt, 64);
    const storedBuf = Buffer.from(storedHex, 'hex');
    if (derived.length !== storedBuf.length) return false;
    return crypto.timingSafeEqual(derived, storedBuf);
  }

  public sanitize(account: AccountRecord): PublicAccountRecord {
    const { passwordHash: _removed, ...rest } = account;
    return rest;
  }

  private normalizeUsername(username?: string): string | undefined {
    if (!username) return undefined;
    const trimmed = username.trim().toLowerCase();
    return trimmed.length > 0 ? trimmed : undefined;
  }

  private assertUsernameAvailable(username: string, ignoreAccountId?: string): void {
    const normalized = username.trim().toLowerCase();
    if (normalized === config.admin.username.trim().toLowerCase()) {
      throw new Error('Este nome de usuário é reservado ao administrador do sistema.');
    }
    for (const acc of this.accounts.values()) {
      if (acc.id !== ignoreAccountId && acc.username && acc.username.toLowerCase() === normalized) {
        throw new Error(`O usuário "${username}" já está em uso por outra conta.`);
      }
    }
  }

  public create(input: {
    name: string;
    username?: string;
    password?: string;
    webhookUrl?: string;
    captureGroupMessages?: boolean;
    captureGroupJid?: string;
    antiban?: AccountAntibanConfig;
  }): AccountRecord {
    const normalizedUsername = this.normalizeUsername(input.username);
    if (normalizedUsername) {
      this.assertUsernameAvailable(normalizedUsername);
      if (!input.password || input.password.length < 4) {
        throw new Error('Informe uma senha com pelo menos 4 caracteres para o usuário da conta.');
      }
    }

    const now = new Date().toISOString();
    const record: AccountRecord = {
      id: this.generateAccountId(),
      name: input.name.trim(),
      apiKey: this.generateApiKey(),
      ...(normalizedUsername ? { username: normalizedUsername } : {}),
      ...(normalizedUsername && input.password ? { passwordHash: this.hashPassword(input.password) } : {}),
      webhookUrl: input.webhookUrl || '',
      active: true,
      captureGroupMessages: input.captureGroupMessages ?? config.captureGroupMessages,
      captureGroupJid: normalizeGroupJid(input.captureGroupJid ?? config.captureGroupJid),
      antiban: input.antiban,
      createdAt: now,
      updatedAt: now,
    };

    this.accounts.set(record.id, record);
    this.keyIndex.set(record.apiKey, record.id);
    this.save();
    return record;
  }

  public list(): AccountRecord[] {
    return Array.from(this.accounts.values());
  }

  public findById(id: string): AccountRecord | undefined {
    return this.accounts.get(id);
  }

  public findByApiKey(apiKey: string): AccountRecord | undefined {
    const id = this.keyIndex.get(apiKey);
    if (!id) return undefined;
    return this.accounts.get(id);
  }

  public findByUsername(username: string): AccountRecord | undefined {
    const normalized = this.normalizeUsername(username);
    if (!normalized) return undefined;
    for (const acc of this.accounts.values()) {
      if (acc.username && acc.username.toLowerCase() === normalized) {
        return acc;
      }
    }
    return undefined;
  }

  public update(
    id: string,
    patch: {
      name?: string;
      username?: string;
      password?: string;
      webhookUrl?: string;
      active?: boolean;
      captureGroupMessages?: boolean;
      captureGroupJid?: string;
      antiban?: AccountAntibanConfig;
    }
  ): AccountRecord | undefined {
    const existing = this.accounts.get(id);
    if (!existing) return undefined;

    if (patch.username !== undefined) {
      const normalized = this.normalizeUsername(patch.username);
      if (normalized) {
        this.assertUsernameAvailable(normalized, id);
        existing.username = normalized;
      } else {
        delete existing.username;
        delete existing.passwordHash;
      }
    }

    if (patch.password !== undefined && patch.password.length > 0) {
      if (!existing.username) {
        throw new Error('Defina um nome de usuário antes de configurar uma senha.');
      }
      if (patch.password.length < 4) {
        throw new Error('A senha deve ter pelo menos 4 caracteres.');
      }
      existing.passwordHash = this.hashPassword(patch.password);
    } else if (existing.username && !existing.passwordHash) {
      throw new Error('Informe uma senha com pelo menos 4 caracteres para o usuário da conta.');
    }

    if (patch.name !== undefined) existing.name = patch.name.trim();
    if (patch.webhookUrl !== undefined) existing.webhookUrl = patch.webhookUrl;
    if (patch.active !== undefined) existing.active = patch.active;
    if (patch.captureGroupMessages !== undefined) existing.captureGroupMessages = patch.captureGroupMessages;
    if (patch.captureGroupJid !== undefined) existing.captureGroupJid = normalizeGroupJid(patch.captureGroupJid);
    if (patch.antiban !== undefined) {
      existing.antiban = { ...(existing.antiban || {}), ...patch.antiban };
    }
    existing.updatedAt = new Date().toISOString();

    this.save();
    return existing;
  }

  public rotateApiKey(id: string): AccountRecord | undefined {
    const existing = this.accounts.get(id);
    if (!existing) return undefined;

    this.keyIndex.delete(existing.apiKey);
    existing.apiKey = this.generateApiKey();
    existing.updatedAt = new Date().toISOString();
    this.keyIndex.set(existing.apiKey, existing.id);

    this.save();
    return existing;
  }

  public delete(id: string): boolean {
    const existing = this.accounts.get(id);
    if (!existing) return false;

    this.keyIndex.delete(existing.apiKey);
    this.accounts.delete(id);
    this.save();
    return true;
  }
}

export const accountStore = new AccountStore();
