import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export interface GroupCaptureConfig {
  captureGroupMessages: boolean;
  captureGroupJid: string;
}

export const config = {
  port: parseInt(process.env.PORT || '3333', 10),
  host: process.env.HOST || '0.0.0.0',
  apiKey: process.env.API_KEY || 'via_secret_token_123456',
  masterApiKey: process.env.MASTER_API_KEY || process.env.API_KEY || 'via_secret_token_123456',
  dataDir: process.env.DATA_DIR || path.join(process.cwd(), 'data'),
  
  antiban: {
    minDelaySeconds: parseInt(process.env.ANTIBAN_MIN_DELAY_SECONDS || '15', 10),
    maxDelaySeconds: parseInt(process.env.ANTIBAN_MAX_DELAY_SECONDS || '35', 10),
    simulateTyping: process.env.ANTIBAN_SIMULATE_TYPING !== 'false',
    minTypingSeconds: parseInt(process.env.ANTIBAN_MIN_TYPING_SECONDS || '3', 10),
    maxTypingSeconds: parseInt(process.env.ANTIBAN_MAX_TYPING_SECONDS || '8', 10),
    coolDownEveryN: parseInt(process.env.ANTIBAN_COOL_DOWN_EVERY_N || '15', 10),
    coolDownMinutes: parseInt(process.env.ANTIBAN_COOL_DOWN_MINUTES || '4', 10),
    nightSleepEnabled: process.env.ANTIBAN_NIGHT_SLEEP_ENABLED !== 'false',
    nightSleepStartHour: parseInt(process.env.ANTIBAN_NIGHT_SLEEP_START_HOUR || '22', 10),
    nightSleepEndHour: parseInt(process.env.ANTIBAN_NIGHT_SLEEP_END_HOUR || '8', 10),
    warmupProfile: (process.env.ANTIBAN_WARMUP_PROFILE || 'NEW_CHIP') as 'NEW_CHIP' | 'WARMING' | 'MATURE' | 'CUSTOM',
    customDailyLimit: parseInt(process.env.ANTIBAN_CUSTOM_DAILY_LIMIT || '20', 10),
  },

  webhookUrl: process.env.WEBHOOK_URL || '',
  captureGroupMessages: process.env.CAPTURE_GROUP_MESSAGES !== 'false',
  captureGroupJid: process.env.CAPTURE_GROUP_JID || '',

  admin: {
    username: process.env.ADMIN_USERNAME || 'admin',
    password: process.env.ADMIN_PASSWORD || 'admin123',
  },
};
