import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { warmupTracker } from '../antiban/warmup';
import { config } from '../config';

const ProfileSchema = z.object({
  profile: z.enum(['NEW_CHIP', 'WARMING', 'MATURE', 'CUSTOM']),
  customLimit: z.number().int().positive().optional(),
});

export const configRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Estatísticas de saúde do chip e limites do motor Anti-Ban
  app.get('/antiban/stats', async (req, reply) => {
    return reply.send({
      success: true,
      data: {
        warmup: warmupTracker.getStats(),
        parameters: {
          minDelaySeconds: config.antiban.minDelaySeconds,
          maxDelaySeconds: config.antiban.maxDelaySeconds,
          simulateTyping: config.antiban.simulateTyping,
          coolDownEveryN: config.antiban.coolDownEveryN,
          coolDownMinutes: config.antiban.coolDownMinutes,
          nightSleepEnabled: config.antiban.nightSleepEnabled,
          nightSleepWindow: `${config.antiban.nightSleepStartHour}:00h até ${config.antiban.nightSleepEndHour}:00h`,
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
    warmupTracker.setProfile(profile, customLimit);

    return reply.send({
      success: true,
      message: `Perfil de aquecimento atualizado com sucesso para ${profile}.`,
      data: warmupTracker.getStats(),
    });
  });
};
