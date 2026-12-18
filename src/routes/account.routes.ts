import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { accountStore } from '../accounts/accountStore';
import { tenantManager } from '../accounts/tenantManager';

const AntibanPatchSchema = z.object({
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
});

const CreateAccountSchema = z.object({
  name: z.string().min(2, 'Nome da conta é obrigatório'),
  username: z.string().min(2, 'Usuário deve ter pelo menos 2 caracteres').optional().or(z.literal('')),
  password: z.string().min(4, 'Senha deve ter pelo menos 4 caracteres').optional().or(z.literal('')),
  webhookUrl: z.string().url('webhookUrl inválida').optional().or(z.literal('')),
  captureGroupMessages: z.boolean().optional(),
  captureGroupJid: z.string().optional(),
  antiban: AntibanPatchSchema.optional(),
});

const UpdateAccountSchema = z.object({
  name: z.string().min(2).optional(),
  username: z.string().min(2).optional().or(z.literal('')),
  password: z.string().min(4).optional().or(z.literal('')),
  webhookUrl: z.string().url('webhookUrl inválida').optional().or(z.literal('')),
  active: z.boolean().optional(),
  captureGroupMessages: z.boolean().optional(),
  captureGroupJid: z.string().optional(),
  antiban: AntibanPatchSchema.optional(),
});

const SelfWebhookSchema = z.object({
  webhookUrl: z.string().url('webhookUrl inválida').or(z.literal('')),
});

const SelfGroupCaptureSchema = z.object({
  captureGroupMessages: z.boolean().optional(),
  captureGroupJid: z.string().optional(),
});

export const accountRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // ==========================================================
  // ROTAS DA PRÓPRIA CONTA (acessível com a apiKey do cliente)
  // ==========================================================
  app.get('/account/me', async (req, reply) => {
    const status = req.tenant.waClient.getStatus();
    const groupCapture = req.tenant.getGroupCaptureConfig();
    if (!req.account) {
      return reply.send({
        success: true,
        data: {
          id: req.tenant.accountId,
          name: 'Default Account',
          active: true,
          webhookUrl: req.tenant.getWebhookUrl(),
          ...groupCapture,
          whatsapp: status,
        },
      });
    }

    return reply.send({
      success: true,
      data: {
        id: req.account.id,
        name: req.account.name,
        active: req.account.active,
        webhookUrl: req.account.webhookUrl,
        ...groupCapture,
        antiban: req.tenant.getAntibanConfig(),
        createdAt: req.account.createdAt,
        whatsapp: status,
      },
    });
  });

  app.patch('/account/webhook', async (req, reply) => {
    if (!req.account) {
      return reply.status(400).send({
        success: false,
        message: 'A conta default utiliza WEBHOOK_URL configurada no ambiente.',
      });
    }

    const parsed = SelfWebhookSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        errors: parsed.error.format(),
      });
    }

    const updated = accountStore.update(req.account.id, { webhookUrl: parsed.data.webhookUrl });
    return reply.send({
      success: true,
      data: {
        id: updated?.id,
        webhookUrl: updated?.webhookUrl,
      },
    });
  });

  app.patch('/account/group-capture', async (req, reply) => {
    const parsed = SelfGroupCaptureSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        errors: parsed.error.format(),
      });
    }

    const updated = req.tenant.updateGroupCaptureConfig(parsed.data);
    return reply.send({
      success: true,
      data: {
        id: req.tenant.accountId,
        ...updated,
      },
    });
  });

  // ==========================================================
  // ROTAS MASTER (apenas MASTER_API_KEY ou sessão admin)
  // ==========================================================
  const requireMaster = async (req: any, reply: any) => {
    if (!req.isMaster) {
      return reply.status(403).send({
        success: false,
        message: 'Acesso restrito. Apenas a chave mestre (MASTER_API_KEY) ou administrador pode gerenciar contas.',
      });
    }
  };

  app.post('/accounts', { preHandler: requireMaster }, async (req, reply) => {
    const parsed = CreateAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Dados inválidos para criar conta.',
        errors: parsed.error.format(),
      });
    }

    try {
      const created = accountStore.create(parsed.data);
      return reply.status(201).send({
        success: true,
        data: accountStore.sanitize(created),
      });
    } catch (err: any) {
      return reply.status(400).send({
        success: false,
        message: err.message || 'Erro ao criar conta.',
      });
    }
  });

  app.get('/accounts', { preHandler: requireMaster }, async (req, reply) => {
    const list = accountStore.list().map((acc) => {
      const loaded = tenantManager.getLoadedTenant(acc.id);
      return {
        id: acc.id,
        name: acc.name,
        username: acc.username || '',
        apiKey: acc.apiKey,
        active: acc.active,
        webhookUrl: acc.webhookUrl,
        captureGroupMessages: acc.captureGroupMessages ?? true,
        captureGroupJid: acc.captureGroupJid || '',
        createdAt: acc.createdAt,
        updatedAt: acc.updatedAt,
        whatsapp: loaded
          ? loaded.waClient.getStatus()
          : { state: 'DISCONNECTED', userJid: null, userName: null, qrCodeDataUrl: null, lastConnected: null },
      };
    });

    return reply.send({
      success: true,
      data: list,
    });
  });

  app.get('/accounts/:id', { preHandler: requireMaster }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const acc = accountStore.findById(id);
    if (!acc) {
      return reply.status(404).send({
        success: false,
        message: 'Conta não encontrada.',
      });
    }

    const loaded = tenantManager.getLoadedTenant(acc.id);
    return reply.send({
      success: true,
      data: {
        ...accountStore.sanitize(acc),
        whatsapp: loaded
          ? loaded.waClient.getStatus()
          : { state: 'DISCONNECTED', userJid: null, userName: null, qrCodeDataUrl: null, lastConnected: null },
      },
    });
  });

  app.patch('/accounts/:id', { preHandler: requireMaster }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const parsed = UpdateAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      return reply.status(400).send({
        success: false,
        message: 'Dados inválidos para atualizar conta.',
        errors: parsed.error.format(),
      });
    }

    try {
      const updated = accountStore.update(id, parsed.data);
      if (!updated) {
        return reply.status(404).send({
          success: false,
          message: 'Conta não encontrada.',
        });
      }

      if (parsed.data.active === false) {
        tenantManager.destroyTenant(id, false);
      }

      return reply.send({
        success: true,
        data: accountStore.sanitize(updated),
      });
    } catch (err: any) {
      return reply.status(400).send({
        success: false,
        message: err.message || 'Erro ao atualizar conta.',
      });
    }
  });

  app.post('/accounts/:id/rotate-key', { preHandler: requireMaster }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const updated = accountStore.rotateApiKey(id);
    if (!updated) {
      return reply.status(404).send({
        success: false,
        message: 'Conta não encontrada.',
      });
    }

    return reply.send({
      success: true,
      data: {
        id: updated.id,
        apiKey: updated.apiKey,
      },
    });
  });

  app.delete('/accounts/:id', { preHandler: requireMaster }, async (req, reply) => {
    const { id } = req.params as { id: string };
    const existed = accountStore.delete(id);
    if (!existed) {
      return reply.status(404).send({
        success: false,
        message: 'Conta não encontrada.',
      });
    }

    tenantManager.destroyTenant(id, true);
    return reply.send({
      success: true,
      message: 'Conta e sessão removidas com sucesso.',
    });
  });
};
