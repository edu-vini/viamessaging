import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { renderAdminHtml } from '../admin/admin.view';
import { renderLoginHtml } from '../admin/login.view';
import { authService } from '../admin/auth.service';
import { config } from '../config';
import { accountStore } from '../accounts/accountStore';
import { tenantManager } from '../accounts/tenantManager';
import { getBrazilianPhoneVariations } from '../utils/phone';

const LoginSchema = z.object({
  username: z.string().min(1, 'Usuário é obrigatório'),
  password: z.string().min(1, 'Senha é obrigatória'),
});

const AdminSendSchema = z.object({
  phone: z.string().min(8, 'Número inválido'),
  message: z.string().min(1, 'Mensagem não pode ser vazia'),
  variables: z.record(z.string()).optional(),
  priority: z.enum(['normal', 'urgent']).optional().default('normal'),
  skipSafetyCheck: z.boolean().optional().default(false),
});

const CheckPhoneSchema = z.object({
  phone: z.string().min(8, 'Número inválido'),
});

const ProfileUpdateSchema = z.object({
  profile: z.enum(['NEW_CHIP', 'WARMING', 'MATURE', 'CUSTOM']),
  customLimit: z.number().int().positive().optional(),
});

const GroupCaptureUpdateSchema = z.object({
  captureGroupMessages: z.boolean().optional(),
  captureGroupJid: z.string().optional(),
});

const AccountSettingsPatchSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres').optional(),
  webhookUrl: z.string().url('webhookUrl inválida').optional().or(z.literal('')),
  captureGroupMessages: z.boolean().optional(),
  captureGroupJid: z.string().optional(),
  antiban: z
    .object({
      minDelaySeconds: z.number().int().min(1).optional(),
      maxDelaySeconds: z.number().int().min(1).optional(),
      simulateTyping: z.boolean().optional(),
      minTypingSeconds: z.number().int().min(1).optional(),
      maxTypingSeconds: z.number().int().min(1).optional(),
      coolDownEveryN: z.number().int().min(1).optional(),
      coolDownMinutes: z.number().int().min(1).optional(),
      nightSleepEnabled: z.boolean().optional(),
      nightSleepStartHour: z.number().int().min(0).max(23).optional(),
      nightSleepEndHour: z.number().int().min(0).max(23).optional(),
      warmupProfile: z.enum(['NEW_CHIP', 'WARMING', 'MATURE', 'CUSTOM']).optional(),
      customDailyLimit: z.number().int().positive().optional(),
    })
    .optional(),
});

export const adminRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Hook de Proteção para rotas /admin/api/*
  app.addHook('preHandler', async (req, reply) => {
    const reqPath = req.url.split('?')[0];
    if (!reqPath.startsWith('/admin/api/') || reqPath === '/admin/api/login') {
      return;
    }

    const token = authService.extractToken(req);
    const session = authService.getSession(token);
    const providedKey = req.headers['x-api-key'] || (req.query as any)?.key;
    const isKeyValid = Boolean(config.apiKey && providedKey === config.apiKey);

    if (!session && !isKeyValid) {
      return reply.status(401).send({
        success: false,
        message: 'Sessão expirada ou não autorizada. Faça login novamente.',
      });
    }

    const queryAccountId = ((req.query as any)?.accountId || req.headers['x-account-id'] || '') as string;

    if (session && session.role === 'account') {
      if (!session.accountId) {
        return reply.status(403).send({ success: false, message: 'Sessão de conta inválida.' });
      }
      if (queryAccountId && queryAccountId !== session.accountId) {
        return reply.status(403).send({ success: false, message: 'Acesso negado a outra conta.' });
      }
      const acc = accountStore.findById(session.accountId);
      if (!acc || !acc.active) {
        return reply.status(403).send({ success: false, message: 'Conta desativada ou não encontrada.' });
      }
      req.account = acc;
      req.tenant = tenantManager.getTenant(acc.id);
      req.isMaster = false;
      (req as any).adminSession = session;
      return;
    }

    // Sessão de Administrador ou Master API Key
    req.isMaster = true;
    (req as any).adminSession = session || { username: 'admin', role: 'admin' };

    if (reqPath === '/admin/api/me' || reqPath === '/admin/api/logout') {
      return;
    }

    if (!queryAccountId) {
      return reply.status(400).send({
        success: false,
        message: 'Selecione uma conta para acessar este recurso.',
      });
    }

    if (queryAccountId !== 'default') {
      const acc = accountStore.findById(queryAccountId);
      if (!acc) {
        return reply.status(404).send({
          success: false,
          message: `Conta "${queryAccountId}" não encontrada.`,
        });
      }
      req.account = acc;
    }
    req.tenant = tenantManager.getTenant(queryAccountId);
  });

  // 1. Tela de Login HTML
  app.get('/login', async (req, reply) => {
    const token = authService.extractToken(req);
    if (authService.validateSessionToken(token)) {
      return reply.redirect('/admin');
    }
    return reply.type('text/html').send(renderLoginHtml());
  });

  // 2. Painel Visual HTML (Protegido por Sessão de Usuário)
  app.get('/admin', async (req, reply) => {
    const token = authService.extractToken(req);
    const key = (req.query as any)?.key || req.headers['x-api-key'];
    const isTokenValid = authService.validateSessionToken(token);
    const isKeyValid = config.apiKey && key === config.apiKey;

    if (!isTokenValid && !isKeyValid) {
      return reply.redirect('/login');
    }
    return reply.type('text/html').send(renderAdminHtml());
  });

  app.get('/dashboard', async (req, reply) => {
    return reply.redirect('/admin');
  });

  // 3. API de Login (Administrador ou Usuário da Conta)
  app.post('/admin/api/login', async (req, reply) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Preencha usuário e senha.',
      });
    }

    const { username, password } = parsed.data;
    const authResult = authService.authenticate(username, password);
    if (!authResult) {
      return reply.status(401).send({
        success: false,
        message: 'Usuário ou senha incorretos.',
      });
    }

    const session = authService.createSession(authResult);
    reply.header('Set-Cookie', `viamessaging_session=${session.token}; Path=/; Max-Age=604800; SameSite=Lax`);

    return reply.send({
      success: true,
      message: 'Autenticado com sucesso.',
      token: session.token,
      user: session.username,
      role: session.role,
      accountId: session.accountId || null,
    });
  });

  // 3.1. Dados da Sessão Atual
  app.get('/admin/api/me', async (req, reply) => {
    const session = (req as any).adminSession;
    return reply.send({
      success: true,
      data: {
        username: session?.username || 'admin',
        role: session?.role || 'admin',
        accountId: session?.accountId || null,
      },
    });
  });

  // 4. API de Logout
  app.post('/admin/api/logout', async (req, reply) => {
    const token = authService.extractToken(req);
    if (token) {
      authService.destroySession(token);
    }
    reply.header('Set-Cookie', 'viamessaging_session=; Path=/; Max-Age=0; SameSite=Lax');
    return reply.send({
      success: true,
      message: 'Sessão encerrada com sucesso.',
    });
  });

  // 4.1. Status do WhatsApp
  app.get('/admin/api/status', async (req, reply) => {
    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      data: req.tenant.waClient.getStatus(),
    });
  });

  // 4.2. Status da Fila Anti-Ban
  app.get('/admin/api/queue-status', async (req, reply) => {
    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      data: req.tenant.antiBanQueue.getQueueStatus(),
    });
  });

  // 5. Overview / KPIs e Gráficos
  app.get('/admin/api/overview', async (req, reply) => {
    const store = req.tenant.messageStore;
    const stats = store.getOverviewStats();
    const recent = store.getMessages({ limit: 6 });
    const recentDirect = store.getMessages({ limit: 6, chatType: 'direct' });
    const recentGroup = store.getMessages({ limit: 6, chatType: 'group' });

    return reply.send({
      success: true,
      data: {
        ...stats,
        recentActivity: recent.messages,
        recentDirectMessages: recentDirect.messages,
        recentGroupMessages: recentGroup.messages,
      },
    });
  });

  // 6. Lista de Contatos / Números
  app.get('/admin/api/contacts', async (req, reply) => {
    const query = req.query as any;
    const page = parseInt(query?.page || '1', 10);
    const limit = parseInt(query?.limit || '20', 10);
    const search = query?.search || '';
    const status = query?.status || 'all';
    const chatType = (['all', 'direct', 'group'].includes(query?.chatType) ? query.chatType : 'all') as 'all' | 'direct' | 'group';

    const result = req.tenant.messageStore.getContacts({
      page,
      limit,
      search,
      respondedOnly: status === 'responded',
      chatType,
    });

    return reply.send({
      success: true,
      data: result,
    });
  });

  // 6b. Lista de Chats individuais sincronizados do histórico
  app.get('/admin/api/chats', async (req, reply) => {
    return reply.send({
      success: true,
      data: req.tenant.messageStore.getChats(),
    });
  });

  // 7. Histórico de Mensagens
  app.get('/admin/api/messages', async (req, reply) => {
    const query = req.query as any;
    const page = parseInt(query?.page || '1', 10);
    const limit = parseInt(query?.limit || '25', 10);
    const direction = query?.direction || 'all';
    const status = query?.status || 'all';
    const search = query?.search || '';
    const phone = query?.phone || '';
    const chatType = (['all', 'direct', 'group'].includes(query?.chatType) ? query.chatType : 'all') as 'all' | 'direct' | 'group';

    const result = req.tenant.messageStore.getMessages({
      page,
      limit,
      direction: direction === 'all' ? undefined : direction,
      status: status === 'all' ? undefined : status,
      search,
      phone,
      chatType,
    });

    return reply.send({
      success: true,
      data: result,
    });
  });

  // 8. Conversa Completa com um Número (Chat View)
  app.get('/admin/api/conversation/:phone', async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const conversation = req.tenant.messageStore.getConversation(phone);

    return reply.send({
      success: true,
      data: conversation,
    });
  });

  // 9. Envio Rápido pelo Painel
  app.post('/admin/api/send', async (req, reply) => {
    const parsed = AdminSendSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Dados inválidos.',
        errors: parsed.error.format(),
      });
    }

    try {
      const result = await req.tenant.antiBanQueue.enqueue(parsed.data);
      return reply.send({
        success: true,
        data: result,
      });
    } catch (err: any) {
      return reply.status(422).send({
        success: false,
        message: err.message || 'Erro ao agendar envio.',
      });
    }
  });

  // 10. Checar Número no WhatsApp
  app.post('/admin/api/check-phone', async (req, reply) => {
    const parsed = CheckPhoneSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Número de telefone inválido.',
      });
    }

    try {
      const variations = getBrazilianPhoneVariations(parsed.data.phone);
      const validJid = await req.tenant.waClient.checkNumberExists(variations);

      return reply.send({
        success: true,
        data: {
          phone: parsed.data.phone,
          exists: validJid !== null,
          registeredJid: validJid,
        },
      });
    } catch (err: any) {
      return reply.status(500).send({
        success: false,
        message: err.message || 'Falha ao consultar WhatsApp.',
      });
    }
  });

  // 11. Atualizar Perfil de Aquecimento
  app.post('/admin/api/warmup/profile', async (req, reply) => {
    const parsed = ProfileUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Dados de perfil inválidos.',
      });
    }

    req.tenant.warmupTracker.setProfile(parsed.data.profile, parsed.data.customLimit);

    return reply.send({
      success: true,
      message: `Perfil de aquecimento atualizado para ${parsed.data.profile}.`,
      data: req.tenant.warmupTracker.getStats(),
    });
  });

  // 12. Cancelar / Limpar Fila
  app.delete('/admin/api/queue', async (req, reply) => {
    const count = req.tenant.antiBanQueue.clearQueue();
    return reply.send({
      success: true,
      message: `${count} mensagens removidas da fila.`,
    });
  });

  // 13. Exportação CSV
  app.get('/admin/api/export', async (req, reply) => {
    const query = req.query as any;
    const type = query?.type === 'contacts' ? 'contacts' : 'messages';
    const chatType = (['all', 'direct', 'group'].includes(query?.chatType) ? query.chatType : 'all') as 'all' | 'direct' | 'group';
    const csvData = req.tenant.messageStore.exportCsv(type, chatType);
    const suffix = chatType !== 'all' ? `_${chatType}` : '';
    const filename = `viamessaging_${type}${suffix}_${new Date().toISOString().slice(0, 10)}.csv`;

    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send('\uFEFF' + csvData);
  });

  // 14. Configuração de Captura de Mensagens de Grupos
  app.get('/admin/api/group-capture', async (req, reply) => {
    const groupConfig = req.tenant.getGroupCaptureConfig();
    const groups = await req.tenant.waClient.getGroups();

    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      data: {
        ...groupConfig,
        groups,
      },
    });
  });

  app.post('/admin/api/group-capture', async (req, reply) => {
    const parsed = GroupCaptureUpdateSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Dados inválidos para configuração de grupos.',
        errors: parsed.error.format(),
      });
    }

    const updated = req.tenant.updateGroupCaptureConfig(parsed.data);
    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      message: 'Configuração de captura de grupos salva com sucesso.',
      data: updated,
    });
  });

  // 15. Parâmetros / Configurações da Conta (Aba Configurações)
  app.get('/admin/api/settings', async (req, reply) => {
    const acc = req.account;
    const antiban = req.tenant.getAntibanConfig();
    const warmup = req.tenant.warmupTracker.getStats();
    const groupCapture = req.tenant.getGroupCaptureConfig();
    const whatsapp = req.tenant.waClient.getStatus();

    return reply.send({
      success: true,
      data: {
        id: req.tenant.accountId,
        name: acc?.name || 'Conta',
        username: acc?.username || '',
        apiKey: acc?.apiKey || '',
        webhookUrl: req.tenant.getWebhookUrl(),
        active: acc?.active ?? true,
        antiban: {
          ...antiban,
          warmupProfile: warmup.profile,
          customDailyLimit: warmup.dailyLimit,
        },
        captureGroupMessages: groupCapture.captureGroupMessages,
        captureGroupJid: groupCapture.captureGroupJid,
        whatsapp,
      },
    });
  });

  app.patch('/admin/api/settings', async (req, reply) => {
    const parsed = AccountSettingsPatchSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Dados inválidos para configurações.',
        errors: parsed.error.format(),
      });
    }

    const { name, webhookUrl, captureGroupMessages, captureGroupJid, antiban } = parsed.data;

    if (req.account) {
      accountStore.update(req.account.id, {
        ...(name !== undefined ? { name } : {}),
        ...(webhookUrl !== undefined ? { webhookUrl } : {}),
        ...(captureGroupMessages !== undefined ? { captureGroupMessages } : {}),
        ...(captureGroupJid !== undefined ? { captureGroupJid } : {}),
        ...(antiban !== undefined ? { antiban } : {}),
      });
    }

    if (antiban?.warmupProfile) {
      req.tenant.warmupTracker.setProfile(antiban.warmupProfile, antiban.customDailyLimit);
    }

    const updatedAntiban = req.tenant.getAntibanConfig();
    const updatedWarmup = req.tenant.warmupTracker.getStats();

    return reply.send({
      success: true,
      message: 'Configurações do número salvas com sucesso.',
      data: {
        id: req.tenant.accountId,
        name: accountStore.findById(req.tenant.accountId)?.name || req.account?.name || 'Conta',
        webhookUrl: req.tenant.getWebhookUrl(),
        antiban: {
          ...updatedAntiban,
          warmupProfile: updatedWarmup.profile,
          customDailyLimit: updatedWarmup.dailyLimit,
        },
      },
    });
  });

  // 16. Conectar / Desconectar WhatsApp da Conta
  app.post('/admin/api/whatsapp/connect', async (req, reply) => {
    const client = req.tenant.waClient;
    const status = client.getStatus();
    if (status.state === 'DISCONNECTED') {
      client.initialize().catch(() => {});
    }
    return reply.send({
      success: true,
      data: client.getStatus(),
    });
  });

  app.post('/admin/api/whatsapp/disconnect', async (req, reply) => {
    req.tenant.waClient.clearSession();
    return reply.send({
      success: true,
      message: 'WhatsApp desconectado com sucesso.',
      data: req.tenant.waClient.getStatus(),
    });
  });
};
