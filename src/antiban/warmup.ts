import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { logger } from '../utils/logger';

export interface DailyWarmupData {
  date: string; // YYYY-MM-DD
  sentCount: number;
  inboundCount: number;
  failedCount: number;
  profile: 'NEW_CHIP' | 'WARMING' | 'MATURE' | 'CUSTOM';
  customDailyLimit?: number;
}

const PROFILE_LIMITS = {
  NEW_CHIP: 20,    // Chip com menos de 7 dias
  WARMING: 60,     // Chip em aquecimento (1 a 3 semanas)
  MATURE: 200,     // Chip maduro com histórico real
  CUSTOM: config.antiban.customDailyLimit,
};

export class WarmupTracker {
  private filePath: string;
  private defaultProfile: 'NEW_CHIP' | 'WARMING' | 'MATURE' | 'CUSTOM';
  private defaultCustomDailyLimit: number;
  private currentData: DailyWarmupData;

  constructor(
    dataDir: string = config.dataDir,
    options?: {
      defaultProfile?: 'NEW_CHIP' | 'WARMING' | 'MATURE' | 'CUSTOM';
      defaultCustomDailyLimit?: number;
    }
  ) {
    this.filePath = path.join(dataDir, 'warmup_state.json');
    this.defaultProfile = options?.defaultProfile || config.antiban.warmupProfile;
    this.defaultCustomDailyLimit = options?.defaultCustomDailyLimit || config.antiban.customDailyLimit;
    this.currentData = this.loadState();
  }

  private getTodayString(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private loadState(): DailyWarmupData {
    const today = this.getTodayString();
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed: DailyWarmupData = JSON.parse(raw);
        if (parsed.date === today) {
          return parsed;
        }
      }
    } catch (err) {
      logger.warn({ err }, 'Não foi possível carregar estado de aquecimento anterior, iniciando novo.');
    }

    return {
      date: today,
      sentCount: 0,
      inboundCount: 0,
      failedCount: 0,
      profile: this.defaultProfile,
      customDailyLimit: this.defaultCustomDailyLimit,
    };
  }

  private saveState(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.filePath, JSON.stringify(this.currentData, null, 2), 'utf-8');
    } catch (err) {
      logger.error({ err }, 'Erro ao salvar warmup_state.json');
    }
  }

  public getDailyLimit(): number {
    if (this.currentData.profile === 'CUSTOM') {
      return this.currentData.customDailyLimit ?? this.defaultCustomDailyLimit;
    }
    return PROFILE_LIMITS[this.currentData.profile] || 20;
  }

  public canSend(): { allowed: boolean; reason?: string; remaining: number } {
    const today = this.getTodayString();
    if (this.currentData.date !== today) {
      // Virou o dia! Resetar contadores
      this.currentData = {
        date: today,
        sentCount: 0,
        inboundCount: 0,
        failedCount: 0,
        profile: this.currentData.profile,
        customDailyLimit: this.currentData.customDailyLimit,
      };
      this.saveState();
    }

    const limit = this.getDailyLimit();
    const remaining = Math.max(0, limit - this.currentData.sentCount);

    if (remaining <= 0) {
      return {
        allowed: false,
        reason: `Limite diário de segurança atingido para o perfil ${this.currentData.profile} (${this.currentData.sentCount}/${limit} disparos hoje). Protegendo o número contra banimento.`,
        remaining: 0,
      };
    }

    return { allowed: true, remaining };
  }

  public incrementSent(): void {
    this.currentData.sentCount++;
    this.saveState();
  }

  public incrementInbound(): void {
    this.currentData.inboundCount++;
    this.saveState();
  }

  public incrementFailed(): void {
    this.currentData.failedCount++;
    this.saveState();
  }

  public setProfile(profile: 'NEW_CHIP' | 'WARMING' | 'MATURE' | 'CUSTOM', customLimit?: number): void {
    this.currentData.profile = profile;
    if (customLimit !== undefined) {
      this.currentData.customDailyLimit = customLimit;
    }
    this.saveState();
  }

  public getStats() {
    const today = this.getTodayString();
    if (this.currentData.date !== today) {
      this.canSend(); // aciona reset de virada de dia
    }
    const limit = this.getDailyLimit();
    const remaining = Math.max(0, limit - this.currentData.sentCount);
    const dialogRatio = this.currentData.sentCount > 0 
      ? (this.currentData.inboundCount / this.currentData.sentCount).toFixed(2)
      : '0.00';

    return {
      date: this.currentData.date,
      profile: this.currentData.profile,
      dailyLimit: limit,
      sentToday: this.currentData.sentCount,
      remainingToday: remaining,
      inboundReceivedToday: this.currentData.inboundCount,
      failedToday: this.currentData.failedCount,
      inboundOutboundRatio: dialogRatio,
      healthStatus: parseFloat(dialogRatio) > 0.3 ? 'EXCELENTE (Conversa bidirecional ativa)' : 'ALERTA (Poucas respostas recebidas, alto risco de denúncia se frio)',
    };
  }
}

export const warmupTracker = new WarmupTracker();
