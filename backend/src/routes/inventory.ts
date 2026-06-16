import { FastifyInstance } from 'fastify';
import { queryAll, queryOne } from '../db/index.js';
import { requireAuth } from './auth.js';

export async function inventoryRoutes(fastify: FastifyInstance) {
  fastify.addHook('preHandler', async (request, reply) => {
    await requireAuth(request, reply);
  });

  fastify.get('/api/inventory', async (request) => {
    const { keyword, low_stock } = request.query as { keyword?: string; low_stock?: string };

    let query = 'SELECT * FROM inventory WHERE 1=1';
    const params: any[] = [];

    if (keyword) {
      query += ' AND (item_name LIKE ? OR item_code LIKE ? OR specification LIKE ?)';
      const kw = `%${keyword}%`;
      params.push(kw, kw, kw);
    }

    if (low_stock === 'true') {
      query += ' AND quantity <= 10';
    }

    query += ' ORDER BY item_code';

    const items = await queryAll(query, params);

    return {
      items,
      total: items.length,
    };
  });

  fastify.get('/api/inventory/:itemCode', async (request, reply) => {
    const { itemCode } = request.params as { itemCode: string };

    const item = await queryOne('SELECT * FROM inventory WHERE item_code = ?', [itemCode]);

    if (!item) {
      return reply.status(404).send({ error: '库存项不存在' });
    }

    return item;
  });
}
