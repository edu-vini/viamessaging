import fs from 'fs';
import path from 'path';
import { config } from '../config';
import { logger } from '../utils/logger';
import { WarmupTracker, warmupTracker } from '../antiban/warmup';
import { sanitizePhoneNumber } from '../utils/phone';

export interface StoredMessage {
  id: string;
  waMessageId?: string;
  source?: 'api' | 'phone';
  direction: 'outbound' | 'inbound';
  phone: string;
  formattedPhone: string;
  jid: string;
  isGroup?: boolean;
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
  isGroup?: boolean;
  name?: string;
  totalSent: number;
  totalReceived: number;
  lastDirection: 'outbound' | 'inbound';
  lastMessage: string;
  lastTimestamp: string;
  hasResponded: boolean;
  responseRate: number; // 0 a 100
}

export function isGroupJid(jid?: string): boolean {
  return typeof jid === 'string' && jid.endsWith('@g.us');
}

export interface StoredChat {
  phone: string;
  jid: string;
  name?: string;
  conversationTimestamp?: number;
}

export interface MessageStoreData {
  messages: StoredMessage[];
  contacts: Record<string, ContactSummary>;
  addressBook?: Record<string, string>;
  chats?: Record<string, StoredChat>;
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
  private dataDir: string;
  private filePath: string;
  private warmup: WarmupTracker;
  private data: MessageStoreData;
  private saveTimeout: NodeJS.Timeout | null = null;

  constructor(dataDir: string = config.dataDir, warmup: WarmupTracker = warmupTracker) {
    this.dataDir = dataDir;
    this.filePath = path.join(dataDir, 'messages_store.json');
    this.warmup = warmup;
    this.data = this.loadData();
    this.normalizeGroupPoisonedContacts();
  }

  /**
   * Corrige contatos que foram criados a partir de mensagens de grupo (@g.us),
   * mas possuem mensagens diretas (individuais) registradas no histórico.
   */
  private normalizeGroupPoisonedContacts(): void {
    let changed = false;
    for (const contact of Object.values(this.data.contacts)) {
      if (!isGroupJid(contact.jid) && !contact.isGroup) continue;

      const directMsgs = this.data.messages.filter(m => m.phone === contact.phone && !isGroupJid(m.jid));
      if (directMsgs.length === 0) continue;

      const preferred = directMsgs.find(m => m.jid.endsWith('@s.whatsapp.net')) || directMsgs[0];
      contact.jid = preferred.jid;
      contact.isGroup = false;
      changed = true;
    }

    if (changed) {
      this.scheduleSave();
    }
  }

  private applyContactChatType(contact: ContactSummary, jid: string, isGroup: boolean): void {
    if (!isGroup) {
      if (isGroupJid(contact.jid) || !contact.jid || jid.endsWith('@s.whatsapp.net')) {
        contact.jid = jid;
      }
      contact.isGroup = false;
    } else {
      contact.isGroup = contact.isGroup ?? true;
    }
  }

  private loadData(): MessageStoreData {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed.messages) && parsed.contacts) {
          parsed.addressBook = parsed.addressBook || {};
          parsed.chats = parsed.chats || {};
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
      const warmupFile = path.join(this.dataDir, 'warmup_state.json');
      if (fs.existsSync(warmupFile)) {
        const warmupData = JSON.parse(fs.readFileSync(warmupFile, 'utf-8'));
        baselineSent = Number(warmupData.sentCount) || 0;
        baselineInbound = Number(warmupData.inboundCount) || 0;
      }
    } catch {}

    return {
      messages: [],
      contacts: {},
      addressBook: {},
      chats: {},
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
    waMessageId?: string;
    source?: 'api' | 'phone';
    phone: string;
    jid?: string;
    content: string;
    originalContent?: string;
    status: 'SENT' | 'FAILED';
    priority?: 'normal' | 'urgent';
    error?: string;
    timestamp?: string;
  }): StoredMessage {
    const existingMsg = this.data.messages.find(m =>
      m.id === params.id ||
      (params.waMessageId && (m.id === params.waMessageId || m.waMessageId === params.waMessageId))
    );

    if (existingMsg) {
      if (params.source === 'api') {
        existingMsg.source = 'api';
        existingMsg.waMessageId = params.waMessageId || existingMsg.waMessageId;
        existingMsg.originalContent = params.originalContent ?? existingMsg.originalContent;
        existingMsg.priority = params.priority ?? existingMsg.priority;
        existingMsg.status = params.status;
        existingMsg.error = params.error;
        this.scheduleSave();
      }
      return existingMsg;
    }

    const cleanPhone = sanitizePhoneNumber(params.phone);
    const jid = params.jid || `${cleanPhone}@s.whatsapp.net`;
    const isGroup = isGroupJid(jid);
    const formatted = formatPhoneReadable(cleanPhone);
    const time = params.timestamp || new Date().toISOString();
    const existingContact = this.data.contacts[cleanPhone];
    const savedName = this.data.addressBook?.[cleanPhone];

    const storedMsg: StoredMessage = {
      id: params.id,
      waMessageId: params.waMessageId,
      source: params.source || 'api',
      direction: 'outbound',
      phone: cleanPhone,
      formattedPhone: formatted,
      jid,
      isGroup,
      contactName: savedName || existingContact?.name,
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
    const contact = existingContact || {
      phone: cleanPhone,
      formattedPhone: formatted,
      jid,
      isGroup,
      name: savedName,
      totalSent: 0,
      totalReceived: 0,
      lastDirection: 'outbound',
      lastMessage: params.content,
      lastTimestamp: time,
      hasResponded: false,
      responseRate: 0,
    };

    if (savedName) {
      contact.name = savedName;
    }

    this.applyContactChatType(contact, jid, isGroup);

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
    const isGroup = isGroupJid(params.jid);
    const formatted = formatPhoneReadable(cleanPhone);
    const time = params.timestamp || new Date().toISOString();
    const savedName = this.data.addressBook?.[cleanPhone];

    const storedMsg: StoredMessage = {
      id: params.id,
      direction: 'inbound',
      phone: cleanPhone,
      formattedPhone: formatted,
      jid: params.jid,
      isGroup,
      contactName: savedName || params.pushName,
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
      isGroup,
      name: savedName || params.pushName,
      totalSent: 0,
      totalReceived: 0,
      lastDirection: 'inbound',
      lastMessage: params.text,
      lastTimestamp: time,
      hasResponded: true,
      responseRate: 100,
    };

    this.applyContactChatType(contact, params.jid, isGroup);

    if (savedName) {
      contact.name = savedName;
    } else if (params.pushName && (!contact.name || contact.name === 'Desconhecido')) {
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

  public upsertSavedContactNames(entries: Array<{ phone: string; name: string }>): number {
    this.data.addressBook = this.data.addressBook || {};
    let updatedCount = 0;

    for (const entry of entries) {
      const cleanPhone = sanitizePhoneNumber(entry.phone);
      const trimmedName = (entry.name || '').trim();
      if (!cleanPhone || !trimmedName) continue;

      let entryUpdated = false;
      if (this.data.addressBook[cleanPhone] !== trimmedName) {
        this.data.addressBook[cleanPhone] = trimmedName;
        entryUpdated = true;
      }

      const contact = this.data.contacts[cleanPhone];
      if (contact && contact.name !== trimmedName) {
        contact.name = trimmedName;
        entryUpdated = true;
      }

      if (entryUpdated) {
        updatedCount++;
      }
    }

    if (updatedCount > 0) {
      this.scheduleSave();
    }

    return updatedCount;
  }

  public mergeLidContact(lidPhone: string, realPhone: string, realJid?: string): boolean {
    const cleanLid = sanitizePhoneNumber(lidPhone);
    const cleanReal = sanitizePhoneNumber(realPhone);
    if (!cleanLid || !cleanReal || cleanLid === cleanReal) {
      return false;
    }

    const lidJid = `${cleanLid}@lid`;
    const lidContact = this.data.contacts[cleanLid];
    const hasLidMessages = this.data.messages.some(m => m.phone === cleanLid || m.jid === lidJid);

    if (!lidContact && !hasLidMessages) {
      return false;
    }

    const normalizedJid = realJid || `${cleanReal}@s.whatsapp.net`;
    const formatted = formatPhoneReadable(cleanReal);

    for (const msg of this.data.messages) {
      if (msg.phone === cleanLid || msg.jid === lidJid) {
        msg.phone = cleanReal;
        msg.formattedPhone = formatted;
        msg.jid = normalizedJid;
        msg.isGroup = false;
      }
    }

    if (lidContact) {
      const realContact = this.data.contacts[cleanReal];
      if (realContact) {
        const savedName = this.data.addressBook?.[cleanReal];
        const bestName =
          savedName ||
          (realContact.name && realContact.name !== 'Desconhecido'
            ? realContact.name
            : lidContact.name);
        const totalSent = (realContact.totalSent || 0) + (lidContact.totalSent || 0);
        const totalReceived = (realContact.totalReceived || 0) + (lidContact.totalReceived || 0);
        const lidTime = new Date(lidContact.lastTimestamp).getTime() || 0;
        const realTime = new Date(realContact.lastTimestamp).getTime() || 0;
        const useLidAsLatest = lidTime > realTime;

        realContact.name = bestName;
        realContact.phone = cleanReal;
        realContact.formattedPhone = formatted;
        realContact.jid = normalizedJid;
        realContact.isGroup = false;
        realContact.totalSent = totalSent;
        realContact.totalReceived = totalReceived;
        realContact.hasResponded = Boolean(realContact.hasResponded || lidContact.hasResponded || totalReceived > 0);
        realContact.responseRate = totalSent > 0
          ? Math.min(100, Math.round((totalReceived / totalSent) * 100))
          : (totalReceived > 0 ? 100 : 0);

        if (useLidAsLatest) {
          realContact.lastDirection = lidContact.lastDirection;
          realContact.lastMessage = lidContact.lastMessage;
          realContact.lastTimestamp = lidContact.lastTimestamp;
        }
      } else {
        this.data.contacts[cleanReal] = {
          ...lidContact,
          phone: cleanReal,
          formattedPhone: formatted,
          jid: normalizedJid,
          isGroup: false,
        };
      }
      delete this.data.contacts[cleanLid];
    }

    this.scheduleSave();
    return true;
  }

  /**
   * Resolve um identificador numérico @lid para o telefone real usando os arquivos
   * `lid-mapping-<lid>_reverse.json` salvos pela sessão do Baileys.
   */
  private resolveLidPhoneFromSession(lidPhone: string, sessionDir: string): string | null {
    if (!lidPhone || !fs.existsSync(sessionDir)) {
      return null;
    }

    const mappingFile = path.join(sessionDir, `lid-mapping-${lidPhone}_reverse.json`);
    if (!fs.existsSync(mappingFile)) {
      return null;
    }

    try {
      const raw = fs.readFileSync(mappingFile, 'utf-8');
      const parsed = JSON.parse(raw);
      if (typeof parsed === 'string' && parsed.trim()) {
        const realPhone = sanitizePhoneNumber(parsed.replace(/:.*$/, ''));
        return realPhone || null;
      }
    } catch (err) {
      logger.warn({ err, lidPhone }, 'Falha ao ler arquivo de mapeamento @lid.');
    }

    return null;
  }

  public reconcileLidContactsFromSessions(sessionDir: string): number {
    if (!fs.existsSync(sessionDir)) {
      return 0;
    }

    const lidPhones = new Set<string>();
    for (const contact of Object.values(this.data.contacts)) {
      if (contact.jid?.endsWith('@lid')) {
        lidPhones.add(sanitizePhoneNumber(contact.phone));
      }
    }
    for (const msg of this.data.messages) {
      if (msg.jid?.endsWith('@lid')) {
        lidPhones.add(sanitizePhoneNumber(msg.phone));
      }
    }

    let mergedCount = 0;
    for (const lidPhone of lidPhones) {
      const realPhone = this.resolveLidPhoneFromSession(lidPhone, sessionDir);
      if (realPhone && this.mergeLidContact(lidPhone, realPhone, `${realPhone}@s.whatsapp.net`)) {
        mergedCount++;
      }
    }

    if (mergedCount > 0) {
      this.persistNow();
      logger.info({ mergedCount }, 'Contatos @lid unificados com números reais.');
    }

    return mergedCount;
  }

  public getOverviewStats() {
    const warmupStats = this.warmup.getStats();
    const today = new Date().toISOString().slice(0, 10);

    // Apenas mensagens individuais (pessoas, sem grupos)
    const directMessages = this.data.messages.filter(m => !isGroupJid(m.jid));
    const allOutbound = directMessages.filter(m => m.direction === 'outbound');
    const allInbound = directMessages.filter(m => m.direction === 'inbound');

    const totalSent = allOutbound.filter(m => m.status === 'SENT').length;
    const totalReceived = allInbound.length;
    const totalFailed = allOutbound.filter(m => m.status === 'FAILED').length;

    const sentToday = allOutbound.filter(m => m.status === 'SENT' && m.timestamp.slice(0, 10) === today).length;
    const receivedToday = allInbound.filter(m => m.timestamp.slice(0, 10) === today).length;
    const failedToday = allOutbound.filter(m => m.status === 'FAILED' && m.timestamp.slice(0, 10) === today).length;

    const contactsList = Object.values(this.data.contacts);
    const directContacts = contactsList.filter(c => !isGroupJid(c.jid));
    const totalContacts = directContacts.length;
    const directContactsCount = directContacts.length;
    const groupContactsCount = contactsList.filter(c => isGroupJid(c.jid)).length;
    const contactsResponded = directContacts.filter(c => c.totalReceived > 0).length;

    const totalMessages = directMessages.length;
    const directMessagesCount = directMessages.length;
    const groupMessagesCount = this.data.messages.filter(m => isGroupJid(m.jid)).length;

    // Taxa de resposta de contatos individuais (%)
    const contactResponseRate = totalContacts > 0
      ? Math.round((contactsResponded / totalContacts) * 100)
      : 0;

    // Razão de mensagens recebidas / enviadas
    const dialogRatio = totalSent > 0
      ? (totalReceived / totalSent).toFixed(2)
      : '0.00';

    // Cálculo dos últimos 7 dias para gráficos (apenas mensagens individuais)
    const daysMap: Record<string, { sent: number; received: number }> = {};
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const dayStr = d.toISOString().slice(0, 10);
      daysMap[dayStr] = { sent: 0, received: 0 };
    }

    for (const msg of directMessages) {
      const day = msg.timestamp.slice(0, 10);
      if (daysMap[day]) {
        if (msg.direction === 'outbound' && msg.status === 'SENT') {
          daysMap[day].sent++;
        } else if (msg.direction === 'inbound') {
          daysMap[day].received++;
        }
      }
    }

    const weekdayShort = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
    const weekdayFull = ['Domingo', 'Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado'];

    // Agregação por dia da semana (Seg -> Dom, apenas mensagens individuais)
    const weekdayBuckets: Array<{ dayIndex: number; shortName: string; dayName: string; sent: number; received: number; total: number }> = [1, 2, 3, 4, 5, 6, 0].map((idx) => ({
      dayIndex: idx,
      shortName: weekdayShort[idx],
      dayName: weekdayFull[idx],
      sent: 0,
      received: 0,
      total: 0,
    }));
    const bucketByDayIndex = new Map(weekdayBuckets.map((b) => [b.dayIndex, b]));

    for (const msg of directMessages) {
      const dt = new Date(msg.timestamp);
      if (Number.isNaN(dt.getTime())) continue;
      const bucket = bucketByDayIndex.get(dt.getDay());
      if (!bucket) continue;
      if (msg.direction === 'outbound' && msg.status === 'SENT') {
        bucket.sent++;
        bucket.total++;
      } else if (msg.direction === 'inbound') {
        bucket.received++;
        bucket.total++;
      }
    }

    const history7Days = Object.entries(daysMap).map(([date, counts]) => {
      const [y, m, d] = date.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const dayIdx = dt.getDay();
      return {
        date,
        label: `${date.slice(8, 10)}/${date.slice(5, 7)}`,
        weekday: weekdayShort[dayIdx],
        weekdayLabel: `${weekdayShort[dayIdx]} ${date.slice(8, 10)}/${date.slice(5, 7)}`,
        sent: counts.sent,
        received: counts.received,
      };
    });

    const sum7Sent = history7Days.reduce((acc, d) => acc + d.sent, 0);
    const sum7Received = history7Days.reduce((acc, d) => acc + d.received, 0);
    const avgSentPerDay = Number((sum7Sent / 7).toFixed(1));
    const avgReceivedPerDay = Number((sum7Received / 7).toFixed(1));

    const peakBucket = weekdayBuckets.reduce((best, cur) => (cur.total > best.total ? cur : best), weekdayBuckets[0]);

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
      directContactsCount,
      groupContactsCount,
      totalMessages,
      directMessagesCount,
      groupMessagesCount,
      contactsResponded,
      contactResponseRate,
      dialogRatio,
      avgSentPerDay,
      avgReceivedPerDay,
      peakWeekday: peakBucket.total > 0 ? peakBucket.dayName : '-',
      weekdayStats: weekdayBuckets,
      history7Days,
    };
  }

  public getMessages(filters: {
    page?: number;
    limit?: number;
    phone?: string;
    direction?: 'all' | 'outbound' | 'inbound';
    status?: string;
    search?: string;
    chatType?: 'all' | 'direct' | 'group';
  }) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 20));

    const allCount = this.data.messages.length;
    const groupCount = this.data.messages.filter(m => isGroupJid(m.jid)).length;
    const directCount = allCount - groupCount;

    let list = this.data.messages;

    if (filters.chatType === 'group') {
      list = list.filter(m => isGroupJid(m.jid));
    } else if (filters.chatType === 'direct') {
      list = list.filter(m => !isGroupJid(m.jid));
    }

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
      list = list.filter(m => {
        const resolvedName = m.contactName || this.data.contacts[m.phone]?.name;
        return (
          m.phone.includes(q) ||
          m.content.toLowerCase().includes(q) ||
          (resolvedName && resolvedName.toLowerCase().includes(q))
        );
      });
    }

    const total = list.length;
    const startIndex = (page - 1) * limit;
    const paginated = list.slice(startIndex, startIndex + limit).map(m => ({
      ...m,
      isGroup: isGroupJid(m.jid),
      contactName: this.data.addressBook?.[m.phone] || m.contactName || this.data.contacts[m.phone]?.name,
    }));

    return {
      messages: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      counts: {
        all: allCount,
        direct: directCount,
        group: groupCount,
      },
    };
  }

  public getContacts(filters: {
    page?: number;
    limit?: number;
    search?: string;
    respondedOnly?: boolean;
    chatType?: 'all' | 'direct' | 'group';
    sortBy?: 'lastTimestamp' | 'totalSent' | 'totalReceived';
  }) {
    const page = Math.max(1, filters.page || 1);
    const limit = Math.min(100, Math.max(1, filters.limit || 25));

    const allContacts = Object.values(this.data.contacts);
    const allCount = allContacts.length;
    const groupCount = allContacts.filter(c => isGroupJid(c.jid)).length;
    const directCount = allCount - groupCount;

    let list = allContacts;

    if (filters.chatType === 'group') {
      list = list.filter(c => isGroupJid(c.jid));
    } else if (filters.chatType === 'direct') {
      list = list.filter(c => !isGroupJid(c.jid));
    }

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
    const paginated = list.slice(startIndex, startIndex + limit).map(c => ({
      ...c,
      name: this.data.addressBook?.[c.phone] || c.name,
      isGroup: isGroupJid(c.jid),
    }));

    return {
      contacts: paginated,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
      counts: {
        all: allCount,
        direct: directCount,
        group: groupCount,
      },
    };
  }

  public getConversation(phone: string): { contact?: ContactSummary; messages: StoredMessage[] } {
    const cleanPhone = sanitizePhoneNumber(phone);
    const rawContact = this.data.contacts[cleanPhone];
    const savedName = this.data.addressBook?.[cleanPhone];
    const contact = rawContact
      ? { ...rawContact, name: savedName || rawContact.name, isGroup: isGroupJid(rawContact.jid) }
      : undefined;
    const messages = this.data.messages
      .filter(m => m.phone === cleanPhone)
      .slice()
      .reverse() // Ordem cronológica para exibição no chat
      .map(m => ({
        ...m,
        isGroup: isGroupJid(m.jid),
        contactName: savedName || m.contactName || contact?.name,
      }));

    return {
      contact,
      messages,
    };
  }

  /**
   * Persiste conversas individuais recebidas do histórico do Baileys (ignorando grupos/broadcasts).
   */
  public syncChatsFromBaileys(chats: any[], sessionDir: string = path.join(this.dataDir, 'sessions')): number {
    if (!Array.isArray(chats) || chats.length === 0) {
      return 0;
    }

    this.data.chats = this.data.chats || {};
    let syncedCount = 0;

    for (const chat of chats) {
      const chatId = typeof chat?.id === 'string' ? chat.id.trim() : '';
      if (!chatId) continue;

      if (
        chatId.includes('@g.us') ||
        chatId.includes('@broadcast') ||
        chatId.includes('@newsletter') ||
        chatId === 'status@broadcast'
      ) {
        continue;
      }

      let phone = '';
      let jid = '';

      if (chatId.endsWith('@lid')) {
        const lidPhone = chatId.split('@')[0].split(':')[0].replace(/\D/g, '');
        const realPhone = this.resolveLidPhoneFromSession(lidPhone, sessionDir);
        if (!realPhone) continue;
        phone = realPhone;
        jid = `${realPhone}@s.whatsapp.net`;
      } else if (chatId.endsWith('@s.whatsapp.net')) {
        phone = chatId.split('@')[0].replace(/\D/g, '');
        if (!phone) continue;
        jid = `${phone}@s.whatsapp.net`;
      } else {
        continue;
      }

      const existing = this.data.chats[phone];
      const rawName = typeof chat?.name === 'string' ? chat.name.trim() : '';
      const name = this.data.addressBook?.[phone] || rawName || existing?.name || phone;

      const tsRaw = chat?.conversationTimestamp;
      let conversationTimestamp = existing?.conversationTimestamp;
      if (typeof tsRaw === 'number' && Number.isFinite(tsRaw) && tsRaw > 0) {
        conversationTimestamp = tsRaw;
      } else if (tsRaw && typeof tsRaw === 'object' && typeof tsRaw.toNumber === 'function') {
        const num = tsRaw.toNumber();
        if (Number.isFinite(num) && num > 0) {
          conversationTimestamp = num;
        }
      } else if (tsRaw != null) {
        const num = Number(tsRaw);
        if (Number.isFinite(num) && num > 0) {
          conversationTimestamp = num;
        }
      }

      this.data.chats[phone] = {
        phone,
        jid,
        name,
        ...(conversationTimestamp !== undefined ? { conversationTimestamp } : {}),
      };
      syncedCount++;
    }

    if (syncedCount > 0) {
      this.scheduleSave();
    }

    return syncedCount;
  }

  public getChats(): StoredChat[] {
    return Object.values(this.data.chats || {}).map(chat => ({
      ...chat,
      name: this.data.addressBook?.[chat.phone] || chat.name || chat.phone,
    }));
  }

  public exportCsv(type: 'messages' | 'contacts', chatType: 'all' | 'direct' | 'group' = 'all'): string {
    if (type === 'contacts') {
      const headers = ['Telefone', 'TelefoneFormatado', 'Nome', 'Tipo', 'Enviadas', 'Recebidas', 'Respondeu', 'TaxaResposta', 'UltimaInteracao', 'UltimaMensagem'];
      let contacts = Object.values(this.data.contacts);
      if (chatType === 'group') contacts = contacts.filter(c => isGroupJid(c.jid));
      else if (chatType === 'direct') contacts = contacts.filter(c => !isGroupJid(c.jid));

      const rows = contacts.map(c => [
        `"${c.phone}"`,
        `"${c.formattedPhone}"`,
        `"${(c.name || '').replace(/"/g, '""')}"`,
        isGroupJid(c.jid) ? 'GRUPO' : 'NUMERO',
        c.totalSent,
        c.totalReceived,
        c.hasResponded ? 'SIM' : 'NAO',
        `${c.responseRate}%`,
        `"${c.lastTimestamp}"`,
        `"${(c.lastMessage || '').replace(/"/g, '""')}"`,
      ]);
      return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    }

    const headers = ['ID', 'DataHora', 'Tipo', 'Direcao', 'Telefone', 'Nome', 'Status', 'Prioridade', 'Mensagem', 'Erro'];
    let messages = this.data.messages;
    if (chatType === 'group') messages = messages.filter(m => isGroupJid(m.jid));
    else if (chatType === 'direct') messages = messages.filter(m => !isGroupJid(m.jid));

    const rows = messages.map(m => [
      `"${m.id}"`,
      `"${m.timestamp}"`,
      isGroupJid(m.jid) ? 'GRUPO' : 'NUMERO',
      m.direction === 'outbound' ? 'ENVIADA' : 'RECEBIDA',
      `"${m.phone}"`,
      `"${(m.contactName || this.data.contacts[m.phone]?.name || '').replace(/"/g, '""')}"`,
      m.status,
      m.priority || 'normal',
      `"${m.content.replace(/"/g, '""')}"`,
      `"${(m.error || '').replace(/"/g, '""')}"`,
    ]);
    return [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  }
}

export const messageStore = new MessageStore();
