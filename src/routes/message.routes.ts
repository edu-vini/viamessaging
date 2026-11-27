import { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { antiBanQueue } from '../antiban/queue';
import { waClient } from '../whatsapp/client';
import { getBrazilianPhoneVariations } from '../utils/phone';

const SendMessageSchema = z.object({
  phone: z.string().min(8, 'Número de telefone inválido'),
  message: z.string().min(1, 'Mensagem não pode ser vazia'),
  variables: z.record(z.string()).optional(),
  priority: z.enum(['normal', 'urgent']).optional().default('normal'),
  skipSafetyCheck: z.boolean().optional().default(false),
});

const CheckNumberSchema = z.object({
  phone: z.string().min(8, 'Número de telefone inválido'),
});

export const messageRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Enfileirar Envio de Mensagem com Proteções Anti-Ban
  app.post('/message/send', async (req, reply) => {
    const parseResult = SendMessageSchema.safeParse(req.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        errors: parseResult.error.format(),
      });
    }

    try {
      const result = await antiBanQueue.enqueue(parseResult.data);
      return reply.send({
        success: true,
        data: result,
      });
    } catch (err: any) {
      return reply.status(422).send({
        success: false,
        message: err.message || 'Erro ao agendar mensagem',
      });
    }
  });

  // Checar se o número existe no WhatsApp (sem mandar mensagem)
  app.post('/message/check-number', async (req, reply) => {
    const parseResult = CheckNumberSchema.safeParse(req.body);
    if (!parseResult.success) {
      return reply.status(400).send({
        success: false,
        errors: parseResult.error.format(),
      });
    }

    try {
      const variations = getBrazilianPhoneVariations(parseResult.data.phone);
      const validJid = await waClient.checkNumberExists(variations);

      return reply.send({
        success: true,
        data: {
          inputPhone: parseResult.data.phone,
          exists: validJid !== null,
          registeredJid: validJid,
        },
      });
    } catch (err: any) {
      return reply.status(500).send({
        success: false,
        message: err.message || 'Falha ao verificar número no WhatsApp',
      });
    }
  });

  // Ver estado da fila de envio
  app.get('/message/queue', async (req, reply) => {
    return reply.send({
      success: true,
      data: antiBanQueue.getQueueStatus(),
    });
  });

  // Cancelar/Limpar fila de envio
  app.delete('/message/queue', async (req, reply) => {
    const clearedCount = antiBanQueue.clearQueue();
    return reply.send({
      success: true,
      message: `${clearedCount} mensagens foram removidas da fila com sucesso.`,
    });
  });
};
