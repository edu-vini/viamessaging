import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { logger } from '../utils/logger';
import { warmupTracker } from '../antiban/warmup';
import { sanitizePhoneNumber } from '../utils/phone';

export interface StoredMessage {
  id: string;
  direction: 'outbound' | 'inbound';
  phone: string;
  formattedPhone: string;
  jid: string;
  contactName?: string;
  content: string;
  originalContent?: string;
  status: 'SENT' | 'RECEIVED' | 'FAILED' | 'PENDING';
  error?: string;
  priority?: 'normal' | 'urgent';
  timestamp: string;
}

export interface ContactSummary {
  phone: string;
  formattedPhone: string;
  jid: string;
  name?: string;
  totalSent: number;
  totalReceived: number;
  lastDirection: 'outbound' | 'inbound';
  lastMessage: string;
  lastTimestamp: string;
  hasResponded: boolean;
  responseRate: number; // 0 a 100
}

export interface MessageStoreData {
  messages: StoredMessage[];
  contacts: Record<string, ContactSummary>;
  baselineSent: number;
  baselineInbound: number;
  lastUpdated: string;
}

export function formatPhoneReadable(phone: string): string {
  const digits = sanitizePhoneNumber(phone);
  if (digits.startsWith('55') && digits.length === 13) {
    // 55 11 99999 8888
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 9)}-${digits.slice(9)}`;
  } else if (digits.startsWith('55') && digits.length === 12) {
    // 55 11 9999 8888
    return `+55 (${digits.slice(2, 4)}) ${digits.slice(4, 8)}-${digits.slice(8)}`;
  } else if (digits.length > 8) {
    return `+${digits}`;
  }
  return phone;
}

export class MessageStore {
  private filePath: string;
  private data: MessageStoreData;
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor() {
    this.filePath = path.join(config.dataDir, 'messages_store.json');
    this.data = this.loadData();
  }

  private loadData(): MessageStoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.messages) && parsed.contacts) {
          return parsed;
        }
      }
    } catch (err) {
      logger.warn({ err }, 'Não foi possível carregar messages_store.json, criando nova base.');
    }

    // Carrega dados iniciais do warmup se disponíveis
    let baselineSent = 0;
    let baselineInbound = 0;
    try {
      const warmupFile = path.join(config.dataDir, 'warmup_state.json');
      if (fs.existsSync(warmupFile)) {
        const warmupData = JSON.parse(fs.readFileSync(warmupFile, 'utf-8'));
        baselineSent = Number(warmupData.sentCount) || 0;
        baselineInbound = Number(warmupData.inboundCount) || 0;
      }
    } catch {}

    return {
      messages: [],
      contacts: {},
      baselineSent,
      baselineInbound,
      lastUpdated: new Date().toISOString(),
    };
  }

  private scheduleSave(): void {
    if (this.saveTimeout) {
      clearTimeout(this.saveTimeout);
    }
    this.saveTimeout = setTimeout(() => {
      this.persistNow();
    }, 1500); // Debounce de 1.5s
  }

  public persistNow(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      this.data.lastUpdated = new Date().toISOString();
      fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf-8');
    } catch (err) {
      logger.error({ err }, 'Erro ao gravar messages_store.json');
    }
  }

  public recordOutbound(params: {
    id: string;
    phone: string;
    jid?: string;
    content: string;
    originalContent?: string;
    status: 'SENT' | 'FAILED';
    priority?: 'normal' | 'urgent';
    error?: string;
    timestamp?: string;
  }): StoredMessage {
    const cleanPhone = sanitizePhoneNumber(params.phone);
    const jid = params.jid || `${cleanPhone}@s.whatsapp.net`;
    const formatted = formatPhoneReadable(cleanPhone);
    const time = params.timestamp || new Date().toISOString();

    const storedMsg: StoredMessage = {
      id: params.id,
      direction: 'outbound',
      phone: cleanPhone,
      formattedPhone: formatted,
      jid,
      content: params.content,
      originalContent: params.originalContent,
      status: params.status,
      priority: params.priority || 'normal',
      error: params.error,
      timestamp: time,
    };

    this.data.messages.unshift(storedMsg);
    // Limite razoável para manter performance fluida
    if (this.data.messages.length > 5000) {
      this.data.messages.pop();
    }

    // Atualiza ou cria contato
    const contact = this.data.contacts[cleanPhone] || {
      phone: cleanPhone,
      formattedPhone: formatted,
      jid,
      totalSent: 0,
      totalReceived: 0,
      lastDirection: 'outbound',
      lastMessage: params.content,
      lastTimestamp: time,
      hasResponded: false,
      responseRate: 0,
    };

    if (params.status === 'SENT') {
      contact.totalSent++;
    }
    contact.lastDirection = 'outbound';
    contact.lastMessage = params.content;
    contact.lastTimestamp = time;
    contact.responseRate = contact.totalSent > 0
      ? Math.min(100, Math.round((contact.totalReceived / contact.totalSent) * 100))
      : 0;

    this.data.contacts[cleanPhone] = contact;
    this.scheduleSave();
    return storedMsg;
  }

  public recordInbound(params: {
    id: string;
    phone: string;
    jid: string;
    pushName?: string;
    text: string;
    timestamp?: string;
  }): StoredMessage {
    const cleanPhone = sanitizePhoneNumber(params.phone);
    const formatted = formatPhoneReadable(cleanPhone);
    const time = params.timestamp || new Date().toISOString();

    const storedMsg: StoredMessage = {
      id: params.id,
      direction: 'inbound',
      phone: cleanPhone,
      formattedPhone: formatted,
      jid: params.jid,
      contactName: params.pushName,
      content: params.text,
      status: 'RECEIVED',
      timestamp: time,
    };

    this.data.messages.unshift(storedMsg);
    if (this.data.messages.length > 5000) {
      this.data.messages.pop();
    }

    const contact = this.data.contacts[cleanPhone] || {
      phone: cleanPhone,
      formattedPhone: formatted,
      jid: params.jid,
      name: params.pushName,
      totalSent: 0,
      totalReceived: 0,
      lastDirection: 'inbound',
      lastMessage: params.text,
      lastTimestamp: time,
      hasResponded: true,
      responseRate: 100,
    };

    if (params.pushName && (!contact.name || contact.name === 'Desconhecido')) {
      contact.name = params.pushName;
    }
    contact.totalReceived++;
    contact.hasResponded = true;
    contact.lastDirection = 'inbound';
    contact.lastMessage = params.text;
    contact.lastTimestamp = time;
    contact.responseRate = contact.totalSent > 0
      ? Math.min(100, Math.round((contact.totalReceived / contact.totalSent) * 100))
      : 100;

    this.data.contacts[cleanPhone] = contact;
    this.scheduleSave();
    return storedMsg;
  }

  public getOverviewStats() {
    const warmupStats = warmupTracker.getStats();
    const today = new Date().toISOString().slice(0, 10);

    // Contagens reais das mensagens registradas
    const allOutbound = this.data.messages.filter(m => m.direction === 'outbound');
    const allInbound = this.data.messages.filter(m => m.direction === 'inbound');

    const totalSent = Math.max(allOutbound.filter(m => m.status === 'SENT').length, this.data.baselineSent);
    const totalReceived = Math.max(allInbound.length, this.data.baselineInbound);
    const totalFailed = allOutbound.filter(m => m.status === 'FAILED').length + (warmupStats.failedToday || 0);

    const sentToday = warmupStats.sentToday;
    const receivedToday = warmupStats.inboundReceivedToday;
    const failedToday = warmupStats.failedToday;

    const contactsList = Object.values(this.data.contacts);
    const totalContacts = contactsList.length;
    const contactsResponded = contactsList.filter(c => c.totalReceived > 0).length;

    // Taxa de resposta de contatos (%)
    const contactResponseRate = totalContacts > 0
      ? Math.round((contactsResponded / totalContacts) * 100)
      : (totalSent > 0 && totalReceived > 0 ? Math.min(100, Math.round((totalReceived / totalSent) * 100)) : 0);

    // Razão de mensagens recebidas / enviadas
    const dialogRatio = totalSent > 0
      ? (totalReceived / totalSent).toFixed(2)
      : '0.00';

    // Cálculo dos últimos 7 dias para gráficos
    const daysMap: Record<string, { sent: number; received: number }> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayStr = d.toISOString().slice(0, 10);
      daysMap[dayStr] = { sent: 0, received: 0 };
    }

    // Preenche com mensagens gravadas
    for (const msg of this.data.messages) {
      const day = msg.timestamp.slice(0, 10);
      if (daysMap[day]) {
        if (msg.direction === 'outbound' && msg.status === 'SENT') {
          daysMap[day].sent++;
        } else if (msg.direction === 'inbound') {
          daysMap[day].received++;
        }
      }
    }

    // Se hoje tem contagem maior no warmupTracker, sincroniza no gráfico
    if (daysMap[today]) {
      daysMap[today].sent = Math.max(daysMap[today].sent, sentToday);
      daysMap[today].received = Math.max(daysMap[today].received, receivedToday);
    }

    return {
      totalSent,
      totalReceived,
      totalFailed,
      sentToday,
      receivedToday,
      failedToday,
      remainingToday: warmupStats.remainingToday,
      dailyLimit: warmupStats.dailyLimit,
      profile: warmupStats.profile,
      healthStatus: warmupStats.healthStatus,
      totalContacts,
      contactsResponded,
      contactResponseRate,
      dialogRatio,
      history7Days: Object.entries(daysMap).map(([date, counts]) => ({
        date,
        label: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
        sent: counts.sent,
        received: counts.received,
      })),
    };
  }

  public getMessages(filters: {
    page?: number;
    limit?: number;
    phone?: string;
    direction?: 'all' | 'outbound' | 'inbound';
    status?: string;
    search?: string;
  }) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 20));

    let list = this.data.messages;

    if (filters.phone) {
      const clean = sanitizePhoneNumber(filters.phone);
      list = list.filter(m => m.phone.includes(clean));
    }

    if (filters.direction && filters.direction !== 'all') {
      list = list.filter(m => m.direction === filters.direction);
    }

    if (filters.status && filters.status !== 'all') {
      list = list.filter(m => m.status === filters.status);
    }

    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(m =>
        m.phone.includes(q) ||
        m.content.toLowerCase().includes(q) ||
        (m.contactName && m.contactName.toLowerCase().includes(q))
      );
    }

    const total = list.length;
    const startIndex = (page - 1) * limit;
    const paginated = list.slice(startIndex, startIndex + limit);

    return {
      messages: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  public getContacts(filters: {
    page?: number;
    limit?: number;
    search?: string;
    respondedOnly?: boolean;
    sortBy?: 'lastTimestamp' | 'totalSent' | 'totalReceived';
  }) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 25));

    let list = Object.values(this.data.contacts);

    if (filters.respondedOnly) {
      list = list.filter(c => c.hasResponded);
    }

    if (filters.search) {
      const q = filters.search.toLowerCase();
      list = list.filter(c =>
        c.phone.includes(q) ||
        c.formattedPhone.toLowerCase().includes(q) ||
        (c.name && c.name.toLowerCase().includes(q)) ||
        c.lastMessage.toLowerCase().includes(q)
      );
    }

    const sortBy = filters.sortBy || 'lastTimestamp';
    list.sort((a, b) => {
      if (sortBy === 'totalSent') return b.totalSent - a.totalSent;
      if (sortBy === 'totalReceived') return b.totalReceived - a.totalReceived;
      return new Date(b.lastTimestamp).getTime() - new Date(a.lastTimestamp).getTime();
    });

    const total = list.length;
    const startIndex = (page - 1) * limit;
    const paginated = list.slice(startIndex, startIndex + limit);

    return {
      contacts: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    };
  }

  public getConversation(phone: string): { contact?: ContactSummary; messages: StoredMessage[] } {
    const cleanPhone = sanitizePhoneNumber(phone);
    const contact = this.data.contacts[cleanPhone];
    const messages = this.data.messages
      .filter(m => m.phone === cleanPhone)
      .slice()
      .reverse(); // Ordem cronológica para exibição no chat

    return {
      contact,
      messages,
    };
  }

  public exportCsv(type: 'messages' | 'contacts'): string {
    if (type === 'contacts') {
      const headers = ['Telefone', 'TelefoneFormatado', 'Nome', 'Enviadas', 'Recebidas', 'Respondeu', 'TaxaResposta', 'UltimaInteracao', 'UltimaMensagem'];
      const rows = Object.values(this.data.contacts).map(c => [
        `"${c.phone}"`,
        `"${c.formattedPhone}"`,
        `"${(c.name || '').replace(/"/g, '""')}"`,
        c.totalSent,
        c.totalReceived,
        c.hasResponded ? 'SIM' : 'NAO',
        `${c.responseRate}%`,
        `"${c.lastTimestamp}"`,
        `"${(c.lastMessage || '').replace(/"/g, '""')}"`,
      ]);
      return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    }

    const headers = ['ID', 'DataHora', 'Direcao', 'Telefone', 'Nome', 'Status', 'Prioridade', 'Mensagem', 'Erro'];
    const rows = this.data.messages.map(m => [
      `"${m.id}"`,
      `"${m.timestamp}"`,
      m.direction === 'outbound' ? 'ENVIADA' : 'RECEBIDA',
      `"${m.phone}"`,
      `"${(m.contactName || '').replace(/"/g, '""')}"`,
      m.status,
      m.priority || 'normal',
      `"${m.content.replace(/"/g, '""')}"`,
      `"${(m.error || '').replace(/"/g, '""')}"`,
    ]);
    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }
}

export const messageStore = new MessageStore();
