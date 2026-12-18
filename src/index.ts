import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config';
import { logger } from './utils/logger';
import { waClient } from './whatsapp/client';
import { authRoutes } from './routes/auth.routes';
import { messageRoutes } from './routes/message.routes';
import { configRoutes } from './routes/config.routes';
import { adminRoutes } from './routes/admin.routes';
import { accountRoutes } from './routes/account.routes';
import { authService } from './admin/auth.service';
import { accountStore } from './accounts/accountStore';
import { tenantManager } from './accounts/tenantManager';
import { FAVICON_SVG } from './utils/favicon';

async function bootstrap() {
  const app = Fastify({
    logger: false, // usamos nosso pino logger customizado
  });

  await app.register(cors, {
    origin: '*',
  });

  // Middleware de Autenticação Multi-Tenant (Chave de API da conta, Chave Mestre ou Sessão Admin)
  app.addHook('onRequest', async (req, reply) => {
    const reqPath = req.url.split('?')[0];
    const query = (req.query as any) || {};
    const providedKey = (req.headers['x-api-key'] || query.key) as string | undefined;
    const requestedAccountId = (req.headers['x-account-id'] || query.accountId) as string | undefined;

    req.isMaster = false;
    req.account = null;
    req.tenant = tenantManager.getTenant('default');

    // 1. Rotas públicas ou controladas pela interface do painel
    if (
      reqPath === '/login' ||
      reqPath === '/admin' ||
      reqPath.startsWith('/admin/api/') ||
      reqPath === '/dashboard' ||
      reqPath === '/health' ||
      reqPath === '/favicon.svg' ||
      reqPath === '/favicon.ico' ||
      reqPath === '/'
    ) {
      return;
    }

    // 2. Se a requisição possui uma sessão válida (via cookie ou bearer), aplica o escopo (admin ou conta)
    const sessionToken = authService.extractToken(req);
    const session = authService.getSession(sessionToken);
    if (session) {
      if (session.role === 'admin') {
        req.isMaster = true;
        if (requestedAccountId && requestedAccountId !== 'default') {
          const acc = accountStore.findById(requestedAccountId);
          if (acc) {
            req.account = acc;
            req.tenant = tenantManager.getTenant(acc.id);
          }
        }
        return;
      }

      if (session.role === 'account' && session.accountId) {
        const acc = accountStore.findById(session.accountId);
        if (!acc || !acc.active) {
          return reply.status(403).send({
            success: false,
            message: 'Esta conta está desativada ou não existe.',
          });
        }
        if (requestedAccountId && requestedAccountId !== session.accountId) {
          return reply.status(403).send({
            success: false,
            message: 'Acesso negado a outra conta.',
          });
        }
        req.isMaster = false;
        req.account = acc;
        req.tenant = tenantManager.getTenant(acc.id);
        return;
      }
    }

    // 3. Autenticação por token x-api-key (ou ?key=)
    if (providedKey) {
      // 3a. Verifica se é uma chave de conta (tenant)
      const tenantAccount = accountStore.findByApiKey(providedKey);
      if (tenantAccount) {
        if (!tenantAccount.active) {
          return reply.status(403).send({
            success: false,
            message: 'Esta conta está desativada.',
          });
        }
        req.account = tenantAccount;
        req.tenant = tenantManager.getTenant(tenantAccount.id);
        req.isMaster = false;
        return;
      }

      // 3b. Verifica se é a chave mestre (MASTER_API_KEY / API_KEY)
      if (providedKey === config.masterApiKey || (config.apiKey && providedKey === config.apiKey)) {
        req.isMaster = true;
        if (requestedAccountId && requestedAccountId !== 'default') {
          const acc = accountStore.findById(requestedAccountId);
          if (!acc) {
            return reply.status(404).send({
              success: false,
              message: `Conta "${requestedAccountId}" não encontrada.`,
            });
          }
          req.account = acc;
          req.tenant = tenantManager.getTenant(acc.id);
        }
        return;
      }

      return reply.status(401).send({
        success: false,
        message: 'Chave de API inválida.',
      });
    }

    // 4. Página HTML /auth/qr sem chave continua acessível para a conta default (retrocompatibilidade)
    if (reqPath === '/auth/qr') {
      return;
    }

    return reply.status(401).send({
      success: false,
      message: 'Acesso não autorizado. Envie o cabeçalho "x-api-key" com o token da conta.',
    });
  });

  // Favicon (SVG)
  app.get('/favicon.svg', async (_req, reply) => {
    return reply
      .header('Cache-Control', 'public, max-age=86400')
      .type('image/svg+xml')
      .send(FAVICON_SVG);
  });

  app.get('/favicon.ico', async (_req, reply) => {
    return reply.redirect('/favicon.svg');
  });

  // Health check endpoint
  app.get('/health', async () => ({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    whatsappState: waClient.getStatus().state,
  }));

  // Endpoint Raiz: abre tela de login se acessado pelo navegador
  app.get('/', async (req, reply) => {
    const accept = (req.headers['accept'] || '').toString();
    if (accept.includes('text/html')) {
      return reply.redirect('/login');
    }

    return reply.send({
      name: 'ViAMessaging API',
      description: 'API WhatsApp Web Anti-Ban com simulação de comportamento humano e esteira de aquecimento.',
      documentation: {
        login: '/login',
        adminDashboard: '/admin',
        qrPage: '/auth/qr',
        status: '/auth/status',
        sendMessage: 'POST /message/send',
        checkNumber: 'POST /message/check-number',
        queueStatus: 'GET /message/queue',
        antibanStats: 'GET /antiban/stats',
      },
    });
  });

  // Registrar Rotas
  await app.register(accountRoutes);
  await app.register(authRoutes);
  await app.register(messageRoutes);
  await app.register(configRoutes);
  await app.register(adminRoutes);

  // Inicializar WhatsApp Clients (default + contas com sessão salva)
  tenantManager.initializeSavedTenants();

  // Iniciar servidor HTTP
  try {
    await app.listen({ port: config.port, host: config.host });
    logger.info(`🚀 ViAMessaging API iniciada com sucesso em http://${config.host}:${config.port}`);
    logger.info(`📊 Painel Administrativo disponível em http://localhost:${config.port}/admin`);
    logger.info(`📱 Acesse http://localhost:${config.port}/auth/qr no seu navegador para escanear o QR Code.`);
  } catch (err) {
    logger.error({ err }, 'Erro ao iniciar servidor Fastify');
    process.exit(1);
  }

  // Graceful shutdown
  const shutdown = async () => {
    logger.info('Encerrando serviço com segurança...');
    await app.close();
    process.exit(0);
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap();
