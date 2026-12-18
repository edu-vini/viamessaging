import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';

const ProfileSchema = z.object({
  profile: z.enum(['NEW_CHIP', 'WARMING', 'MATURE', 'CUSTOM']),
  customLimit: z.number().int().positive().optional(),
});

const GroupCaptureSchema = z.object({
  captureGroupMessages: z.boolean().optional(),
  captureGroupJid: z.string().optional(),
});

export const configRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Estatísticas de saúde do chip e limites do motor Anti-Ban
  app.get('/antiban/stats', async (req, reply) => {
    const antiban = req.tenant.getAntibanConfig();
    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      data: {
        warmup: req.tenant.warmupTracker.getStats(),
        parameters: {
          minDelaySeconds: antiban.minDelaySeconds,
          maxDelaySeconds: antiban.maxDelaySeconds,
          simulateTyping: antiban.simulateTyping,
          coolDownEveryN: antiban.coolDownEveryN,
          coolDownMinutes: antiban.coolDownMinutes,
          nightSleepEnabled: antiban.nightSleepEnabled,
          nightSleepWindow: `${antiban.nightSleepStartHour}:00h até ${antiban.nightSleepEndHour}:00h`,
        },
      },
    });
  });

  // Atualizar Perfil de Aquecimento (Warm-up)
  app.post('/antiban/profile', async (req, reply) => {
    const parseResult = ProfileSchema.safeParse(req.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        errors: parseResult.error.format(),
      });
    }

    const { profile, customLimit } = parseResult.data;
    req.tenant.warmupTracker.setProfile(profile, customLimit);

    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      message: `Perfil de aquecimento atualizado com sucesso para ${profile}.`,
      data: req.tenant.warmupTracker.getStats(),
    });
  });

  // Listar grupos do WhatsApp disponíveis na conta
  app.get('/groups', async (req, reply) => {
    const groups = await req.tenant.waClient.getGroups();
    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      data: groups,
    });
  });

  // Consultar configuração de captura de mensagens de grupos
  app.get('/config/groups', async (req, reply) => {
    const groupConfig = req.tenant.getGroupCaptureConfig();
    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      data: groupConfig,
    });
  });

  // Atualizar configuração de captura de mensagens de grupos
  const updateGroupCaptureHandler = async (req: any, reply: any) => {
    const parseResult = GroupCaptureSchema.safeParse(req.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        errors: parseResult.error.format(),
      });
    }

    const updated = req.tenant.updateGroupCaptureConfig(parseResult.data);
    return reply.send({
      success: true,
      accountId: req.tenant.accountId,
      message: 'Configuração de captura de grupos atualizada com sucesso.',
      data: updated,
    });
  };

  app.patch('/config/groups', updateGroupCaptureHandler);
  app.put('/config/groups', updateGroupCaptureHandler);
};
