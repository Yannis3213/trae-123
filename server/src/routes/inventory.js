import { Hono } from 'hono';
import { getDb } from '../db/index.js';

const app = new Hono();

app.get('/', (c) => {
  const db = getDb();
  const { keyword } = c.req.query();
  if (keyword) {
    const list = db.prepare('SELECT * FROM inventory WHERE reagent_name LIKE ? OR reagent_spec LIKE ? ORDER BY id').all(`%${keyword}%`, `%${keyword}%`);
    return c.json({ list });
  }
  const list = db.prepare('SELECT * FROM inventory ORDER BY id').all();
  return c.json({ list });
});

app.get('/:id', (c) => {
  const db = getDb();
  const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(Number(c.req.param('id')));
  if (!item) return c.json({ error: '库存项不存在' }, 404);
  return c.json(item);
});

app.post('/', async (c) => {
  const db = getDb();
  const body = await c.req.json();
  const { reagent_name, reagent_spec, stock_quantity, unit, safety_check_required } = body;
  if (!reagent_name || !reagent_spec || !unit) {
    return c.json({ error: '缺少必填字段' }, 400);
  }
  const existing = db.prepare('SELECT id FROM inventory WHERE reagent_name = ? AND reagent_spec = ?').get(reagent_name, reagent_spec);
  if (existing) return c.json({ error: '该试剂规格已存在' }, 400);

  const info = db.prepare(
    'INSERT INTO inventory (reagent_name, reagent_spec, stock_quantity, unit, safety_check_required) VALUES (?, ?, ?, ?, ?)'
  ).run(reagent_name, reagent_spec, stock_quantity || 0, unit, safety_check_required ?? 1);

  const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(info.lastInsertRowid);
  return c.json(item, 201);
});

app.put('/:id', async (c) => {
  const db = getDb();
  const id = Number(c.req.param('id'));
  const existing = db.prepare('SELECT * FROM inventory WHERE id = ?').get(id);
  if (!existing) return c.json({ error: '库存项不存在' }, 404);

  const body = await c.req.json();
  const { reagent_name, reagent_spec, stock_quantity, unit, safety_check_required } = body;

  if (reagent_name && reagent_spec && (reagent_name !== existing.reagent_name || reagent_spec !== existing.reagent_spec)) {
    const dup = db.prepare('SELECT id FROM inventory WHERE reagent_name = ? AND reagent_spec = ? AND id != ?').get(reagent_name, reagent_spec, id);
    if (dup) return c.json({ error: '该试剂规格已存在' }, 400);
  }

  db.prepare(
    'UPDATE inventory SET reagent_name = ?, reagent_spec = ?, stock_quantity = ?, unit = ?, safety_check_required = ? WHERE id = ?'
  ).run(
    reagent_name || existing.reagent_name,
    reagent_spec || existing.reagent_spec,
    stock_quantity ?? existing.stock_quantity,
    unit || existing.unit,
    safety_check_required ?? existing.safety_check_required,
    id
  );

  const item = db.prepare('SELECT * FROM inventory WHERE id = ?').get(id);
  return c.json(item);
});

export default app;
