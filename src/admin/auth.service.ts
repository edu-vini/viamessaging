import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { FastifyRequest } from 'fastify';
import { config } from '../config';
import { logger } from '../utils/logger';

export interface AdminSession {
  token: string;
  username: string;
  createdAt: number;
  expiresAt: number;
}

export class AuthService {
  private sessions: Map<string, AdminSession> = new Map();
  private filePath: string;
  // Duração da sessão: 7 dias em ms
  private readonly SESSION_DURATION_MS = 7 * 24 * 60 * 60 * 1000;

  constructor() {
    this.filePath = path.join(config.dataDir, 'admin_sessions.json');
    this.loadSessions();
  }

  private loadSessions(): void {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        const list: AdminSession[] = JSON.parse(raw);
        const now = Date.now();
        for (const s of list) {
          if (s.expiresAt > now) {
            this.sessions.set(s.token, s);
          }
        }
      }
    } catch (err) {
      logger.warn({ err }, 'Não foi possível carregar admin_sessions.json anterior.');
    }
  }

  private saveSessions(): void {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      const list = Array.from(this.sessions.values());
      fs.writeFileSync(this.filePath, JSON.stringify(list, null, 2), 'utf-8');
    } catch (err) {
      logger.error({ err }, 'Erro ao salvar admin_sessions.json');
    }
  }

  public validateCredentials(username?: string, password?: string): boolean {
    if (!username || !password) return false;
    const expectedUser = config.admin.username;
    const expectedPass = config.admin.password;
    return username.trim() === expectedUser && password === expectedPass;
  }

  public createSession(username: string): AdminSession {
    const token = crypto.randomBytes(32).toString('hex');
    const now = Date.now();
    const session: AdminSession = {
      token,
      username,
      createdAt: now,
      expiresAt: now + this.SESSION_DURATION_MS,
    };

    this.sessions.set(token, session);
    this.saveSessions();
    logger.info({ username }, 'Nova sessão de administrador criada.');
    return session;
  }

  public validateSessionToken(token?: string | null): boolean {
    if (!token) return false;
    const session = this.sessions.get(token);
    if (!session) return false;

    if (Date.now() > session.expiresAt) {
      this.sessions.delete(token);
      this.saveSessions();
      return false;
    }

    return true;
  }

  public getSession(token?: string | null): AdminSession | null {
    if (!token) return null;
    if (!this.validateSessionToken(token)) return null;
    return this.sessions.get(token) || null;
  }

  public destroySession(token?: string | null): void {
    if (!token) return;
    this.sessions.delete(token);
    this.saveSessions();
  }

  public extractToken(req: FastifyRequest): string | null {
    // 1. Header Authorization: Bearer <token>
    const authHeader = req.headers['authorization'];
    if (authHeader && authHeader.startsWith('Bearer ')) {
      return authHeader.substring(7).trim();
    }

    // 2. Header customizado x-session-token
    const customHeader = req.headers['x-session-token'];
    if (typeof customHeader === 'string' && customHeader) {
      return customHeader.trim();
    }

    // 3. Cookie viamessaging_session
    const cookieHeader = req.headers['cookie'];
    if (cookieHeader) {
      const match = cookieHeader.match(/viamessaging_session=([a-zA-Z0-9_-]+)/);
      if (match && match[1]) {
        return match[1];
      }
    }

    // 4. Query param ?token=
    const query = req.query as any;
    if (query?.token && typeof query.token === 'string') {
      return query.token.trim();
    }

    return null;
  }
}

export const authService = new AuthService();
