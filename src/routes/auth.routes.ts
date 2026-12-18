import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const PairingCodeSchema = z.object({
  phone: z.string().min(10, 'Informe o número completo com DDI + DDD (ex: 5511999998888)'),
});

export const authRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Status da Conexão
  app.get('/auth/status', async (req, reply) => {
    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      data: req.tenant.waClient.getStatus(),
    });
  });

  // Página HTML interativa com QR Code e auto-refresh
  app.get('/auth/qr', async (req, reply) => {
    const client = req.tenant.waClient;
    let status = client.getStatus();
    if (status.state === 'DISCONNECTED') {
      client.initialize();
      status = client.getStatus();
    }

    let bodyContent = '';

    if (status.state === 'CONNECTED') {
      bodyContent = `
        <div class="card success">
          <div class="icon">✅</div>
          <h2>WhatsApp Conectado!</h2>
          <p><strong>Usuário:</strong> ${status.userName || 'WhatsApp'}</p>
          <p><strong>Número/JID:</strong> ${status.userJid || 'N/A'}</p>
          <p class="sub">A API está pronta para enfileirar e despachar mensagens com proteção anti-ban.</p>
        </div>
      `;
    } else if (status.qrCodeDataUrl) {
      bodyContent = `
        <div class="card">
          <h2>Conecte seu WhatsApp</h2>
          <p>Abra o WhatsApp no seu celular > <strong>Aparelhos Conectados</strong> > <strong>Conectar um Aparelho</strong> e aponte a câmera para o QR Code abaixo:</p>
          <div class="qr-container">
            <img src="${status.qrCodeDataUrl}" alt="QR Code WhatsApp" />
          </div>
          <p class="sub">Esta página se atualiza automaticamente a cada 5 segundos.</p>
        </div>
      `;
    } else {
      bodyContent = `
        <div class="card loading">
          <div class="spinner"></div>
          <h2>Iniciando sessão do WhatsApp...</h2>
          <p>Estado atual: <strong>${status.state}</strong></p>
          <p class="sub">Aguardando geração do QR Code ou reconexão...</p>
        </div>
      `;
    }

    const html = `
      <!DOCTYPE html>
      <html lang="pt-BR">
      <head>
        <meta charset="UTF-8">
        <meta name="viewport" content="width=device-width, initial-scale=1.0">
        <title>ViAMessaging - Conexão WhatsApp</title>
        <link rel="icon" type="image/svg+xml" href="/favicon.svg">
        <meta http-equiv="refresh" content="5">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; }
          body { background: #0f172a; color: #f8fafc; display: flex; align-items: center; justify-content: center; min-height: 100vh; padding: 20px; }
          .card { background: #1e293b; border-radius: 16px; padding: 32px; max-width: 440px; width: 100%; text-align: center; box-shadow: 0 10px 25px rgba(0,0,0,0.5); border: 1px solid #334155; }
          .card.success { border-color: #10b981; }
          h2 { font-size: 1.5rem; margin-bottom: 12px; color: #38bdf8; }
          p { font-size: 0.95rem; color: #cbd5e1; line-height: 1.5; margin-bottom: 20px; }
          .qr-container { background: #ffffff; padding: 16px; border-radius: 12px; display: inline-block; margin-bottom: 16px; box-shadow: 0 4px 12px rgba(0,0,0,0.2); }
          .qr-container img { width: 280px; height: 280px; display: block; }
          .sub { font-size: 0.8rem; color: #94a3b8; margin-top: 10px; margin-bottom: 0; }
          .icon { font-size: 3rem; margin-bottom: 12px; }
          .spinner { border: 4px solid rgba(255,255,255,0.1); width: 50px; height: 50px; border-radius: 50%; border-left-color: #38bdf8; animation: spin 1s linear infinite; margin: 0 auto 20px auto; }
          @keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
        </style>
      </head>
      <body>
        ${bodyContent}
      </body>
      </html>
    `;

    return reply.type('text/html').send(html);
  });

  // QR Code em JSON / Raw Data URL
  app.get('/auth/qr.raw', async (req, reply) => {
    const client = req.tenant.waClient;
    let status = client.getStatus();
    if (status.state === 'DISCONNECTED') {
      client.initialize();
      status = client.getStatus();
    }
    if (!status.qrCodeDataUrl) {
      return reply.status(status.state === 'CONNECTED' ? 409 : 202).send({
        success: false,
        accountId: req.tenant.accountId,
        state: status.state,
        message: status.state === 'CONNECTED' ? 'WhatsApp já está conectado.' : 'QR Code ainda em geração. Tente novamente em alguns segundos.',
      });
    }

    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      state: status.state,
      qrDataUrl: status.qrCodeDataUrl,
    });
  });

  // Pareamento via Código Numérico (sem câmera / sem QR Code)
  app.post('/auth/pairing-code', async (req, reply) => {
    const parsed = PairingCodeSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        errors: parsed.error.format(),
      });
    }

    try {
      const code = await req.tenant.waClient.requestPairingCode(parsed.data.phone);
      return reply.send({
        success: true,
        accountId: req.tenant.accountId,
        phone: parsed.data.phone.replace(/\D/g, ''),
        pairingCode: code,
        message: 'No WhatsApp do celular, acesse Aparelhos Conectados > Conectar aparelho > Conectar com número de telefone e digite o código.',
      });
    } catch (err: any) {
      return reply.status(422).send({
        success: false,
        message: err.message || 'Não foi possível gerar o código de pareamento.',
      });
    }
  });

  // Logout / Desconectar e Resetar Sessão
  app.post('/auth/logout', async (req, reply) => {
    const client = req.tenant.waClient;
    client.clearSession();
    setTimeout(() => {
      client.initialize();
    }, 1000);

    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      message: 'Sessão desconectada e limpa. Novo QR Code será gerado em instantes.',
    });
  });
};
