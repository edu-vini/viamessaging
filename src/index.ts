import Fastify from 'fastify';
import cors from '@fastify/cors';
import { config } from './config';
import { logger } from './utils/logger';
import { waClient } from './whatsapp/client';
import { authRoutes } from './routes/auth.routes';
import { messageRoutes } from './routes/message.routes';
import { configRoutes } from './routes/config.routes';
import { adminRoutes } from './routes/admin.routes';

async function bootstrap() {
  const app = Fastify({
    logger: false, // usamos nosso pino logger customizado
  });

  await app.register(cors, {
    origin: '*',
  });

  // Middleware de Autenticação por Chave de API
  app.addHook('onRequest', async (req, reply) => {
    // Rotas públicas ou controladas por sessão de usuário no painel administrativo
    if (
      req.url === '/login' ||
      req.url.startsWith('/login?') ||
      req.url === '/admin' ||
      req.url.startsWith('/admin?') ||
      req.url.startsWith('/admin/api/') ||
      req.url === '/dashboard' ||
      req.url.startsWith('/auth/qr') ||
      req.url === '/health' ||
      req.url === '/'
    ) {
      return;
    }

    const providedKey = req.headers['x-api-key'] || (req.query as any)?.key;
    if (config.apiKey && providedKey !== config.apiKey) {
      return reply.status(401).send({
        success: false,
        message: 'Acesso não autorizado. Envie o cabeçalho "x-api-key" com seu token configurado.',
      });
    }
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
  await app.register(authRoutes);
  await app.register(messageRoutes);
  await app.register(configRoutes);
  await app.register(adminRoutes);

  // Inicializar WhatsApp Client
  waClient.initialize().catch((err) => {
    logger.error({ err }, 'Erro fatal ao conectar no WhatsApp');
  });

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
