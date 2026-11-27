export type ConnectionState = 'DISCONNECTED' | 'SCAN_QR' | 'CONNECTING' | 'CONNECTED';

export interface SendMessageOptions {
  phone: string;
  message: string;
  variables?: Record<string, string>;
  priority?: 'normal' | 'urgent';
  skipSafetyCheck?: boolean;
}

export interface QueuedMessage {
  id: string;
  phone: string;
  targetJid: string;
  originalMessage: string;
  finalMessage: string;
  priority: 'normal' | 'urgent';
  createdAt: Date;
  status: 'PENDING' | 'PROCESSING' | 'SENT' | 'FAILED';
  error?: string;
}

export interface WhatsAppStatus {
  state: ConnectionState;
  userJid: string | null;
  userName: string | null;
  qrCodeDataUrl: string | null;
  lastConnected: Date | null;
}
