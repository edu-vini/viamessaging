import 'fastify';
import { TenantContext } from '../accounts/tenantManager';
import { AccountRecord } from '../accounts/accountStore';

declare module 'fastify' {
  interface FastifyRequest {
    tenant: TenantContext;
    account?: AccountRecord | null;
    isMaster: boolean;
  }
}
