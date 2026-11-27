import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { renderAdminHtml } from '../admin/admin.view';
import { renderLoginHtml } from '../admin/login.view';
import { authService } from '../admin/auth.service';
import { config } from '../config';
import { messageStore } from '../storage/messageStore';
import { antiBanQueue } from '../antiban/queue';
import { warmupTracker } from '../antiban/warmup';
import { waClient } from '../whatsapp/client';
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

export const adminRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Hook de Proteção para rotas /admin/api/*
  app.addHook('preHandler', async (req, reply) => {
    if (!req.url.startsWith('/admin/api/') || req.url === '/admin/api/login') {
      return;
    }

    const token = authService.extractToken(req);
    const isTokenValid = authService.validateSessionToken(token);
    const providedKey = req.headers['x-api-key'] || (req.query as any)?.key;
    const isKeyValid = config.apiKey && providedKey === config.apiKey;

    if (!isTokenValid && !isKeyValid) {
      return reply.status(401).send({
        success: false,
        message: 'Sessão expirada ou não autorizada. Faça login novamente.',
      });
    }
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

  // 3. API de Login (Usuário e Senha)
  app.post('/admin/api/login', async (req, reply) => {
    const parsed = LoginSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Preencha usuário e senha.',
      });
    }

    const { username, password } = parsed.data;
    if (!authService.validateCredentials(username, password)) {
      return reply.status(401).send({
        success: false,
        message: 'Usuário ou senha incorretos.',
      });
    }

    const session = authService.createSession(username);
    reply.header('Set-Cookie', `viamessaging_session=${session.token}; Path=/; Max-Age=604800; SameSite=Lax`);

    return reply.send({
      success: true,
      message: 'Autenticado com sucesso.',
      token: session.token,
      user: session.username,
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

  // 5. Overview / KPIs e Gráficos
  app.get('/admin/api/overview', async (req, reply) => {
    const stats = messageStore.getOverviewStats();
    const recent = messageStore.getMessages({ limit: 6 });

    return reply.send({
      success: true,
      data: {
        ...stats,
        recentActivity: recent.messages,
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

    const result = messageStore.getContacts({
      page,
      limit,
      search,
      respondedOnly: status === 'responded',
    });

    return reply.send({
      success: true,
      data: result,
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

    const result = messageStore.getMessages({
      page,
      limit,
      direction: direction === 'all' ? undefined : direction,
      status: status === 'all' ? undefined : status,
      search,
      phone,
    });

    return reply.send({
      success: true,
      data: result,
    });
  });

  // 8. Conversa Completa com um Número (Chat View)
  app.get('/admin/api/conversation/:phone', async (req, reply) => {
    const { phone } = req.params as { phone: string };
    const conversation = messageStore.getConversation(phone);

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
      const result = await antiBanQueue.enqueue(parsed.data);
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
      const validJid = await waClient.checkNumberExists(variations);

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

    warmupTracker.setProfile(parsed.data.profile, parsed.data.customLimit);

    return reply.send({
      success: true,
      message: `Perfil de aquecimento atualizado para ${parsed.data.profile}.`,
      data: warmupTracker.getStats(),
    });
  });

  // 12. Cancelar / Limpar Fila
  app.delete('/admin/api/queue', async (req, reply) => {
    const count = antiBanQueue.clearQueue();
    return reply.send({
      success: true,
      message: `${count} mensagens removidas da fila.`,
    });
  });

  // 13. Exportação CSV
  app.get('/admin/api/export', async (req, reply) => {
    const query = req.query as any;
    const type = query?.type === 'contacts' ? 'contacts' : 'messages';
    const csvData = messageStore.exportCsv(type);
    const filename = `viamessaging_${type}_${new Date().toISOString().slice(0, 10)}.csv`;

    return reply
      .header('Content-Type', 'text/csv; charset=utf-8')
      .header('Content-Disposition', `attachment; filename="${filename}"`)
      .send('\uFEFF' + csvData);
  });
};
