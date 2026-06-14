import type { FastifyInstance, FastifyPluginCallback } from 'fastify';
import * as service from '../services/recordService.js';
import { ApiErrorClass } from '../services/recordService.js';

export const recordsRoutes: FastifyPluginCallback = (fastify: FastifyInstance, _opts, done) => {
  fastify.get('/api/records', async (request, reply) => {
    const { status, module, group, keyword, handlerRole, handlerName, queue } = request.query as any;
    const user = request.currentUser;
    const filters: any = { status, module, group, keyword, handlerRole, handlerName };
    if (queue === 'mine') {
      filters.handlerName = user.displayName;
    }
    const records = service.getRecords(filters, user);
    return records;
  });

  fastify.get('/api/records/:id', async (request, reply) => {
    const { id } = request.params as any;
    try {
      const detail = service.getRecordDetail(id, request.currentUser);
      return detail;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.post('/api/records', async (request, reply) => {
    const body = request.body as any;
    try {
      const record = service.createRecord(body, request.currentUser);
      return record;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.put('/api/records/:id/submit', async (request, reply) => {
    const { id } = request.params as any;
    const { version } = request.body as any;
    try {
      const record = service.submitRecord(id, request.currentUser, version);
      return record;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.put('/api/records/:id/approve', async (request, reply) => {
    const { id } = request.params as any;
    const { version, opinion, auditNote } = request.body as any;
    try {
      const record = service.approveRecord(id, request.currentUser, version, opinion || '', auditNote || '');
      return record;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.put('/api/records/:id/reject', async (request, reply) => {
    const { id } = request.params as any;
    const { version, opinion, auditNote } = request.body as any;
    try {
      const record = service.rejectRecord(id, request.currentUser, version, opinion || '', auditNote || '');
      return record;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.put('/api/records/:id/resubmit', async (request, reply) => {
    const { id } = request.params as any;
    const { version } = request.body as any;
    try {
      const record = service.resubmitRecord(id, request.currentUser, version);
      return record;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.put('/api/records/:id/archive', async (request, reply) => {
    const { id } = request.params as any;
    const { version, opinion, auditNote } = request.body as any;
    try {
      const record = service.archiveRecord(id, request.currentUser, version, opinion || '', auditNote || '');
      return record;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.put('/api/records/:id/supplement', async (request, reply) => {
    const { id } = request.params as any;
    const { fileName, fileUrl } = request.body as any;
    try {
      const record = service.supplementRecord(id, request.currentUser, { fileName, fileUrl });
      return record;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.post('/api/records/batch', async (request, reply) => {
    const { ids, action } = request.body as any;
    try {
      const results = service.batchProcess(ids, action, request.currentUser);
      return results;
    } catch (e: any) {
      if (e instanceof ApiErrorClass) {
        reply.code(e.code).send(e.toApiError());
        return;
      }
      throw e;
    }
  });

  fastify.get('/api/records/:id/audit-trail', async (request, reply) => {
    const { id } = request.params as any;
    const trail = service.getAuditTrail(id);
    return trail;
  });

  fastify.get('/api/warnings', async (request, reply) => {
    const { scope = 'all' } = request.query as any;
    const validScope = scope === 'mine' ? 'mine' : 'all';
    const warnings = service.getWarnings(request.currentUser, validScope);
    return warnings;
  });

  fastify.get('/api/stats', async (request, reply) => {
    const { scope = 'all' } = request.query as any;
    const validScope = scope === 'mine' ? 'mine' : 'all';
    const stats = service.getStats(request.currentUser, validScope);
    return stats;
  });

  done();
};
