import db from '../database.js';

export async function checkFormAccess(request, reply) {
  const { id } = request.params;
  const form = await db.queryOne('SELECT id, status, created_by, current_handler FROM mortgage_forms WHERE id = ?', [id]);

  if (!form) {
    return reply.status(404).send({ error: '抵押资料单不存在' });
  }

  const user = request.user;
  let hasAccess = false;

  if (user.role === 'credit_officer' || user.role === 'risk_control' || user.role === 'loan_supervisor') {
    hasAccess = true;
  } else if (user.role === 'registrar') {
    hasAccess = form.current_handler === user.id && ['pending_assign', 'processing'].includes(form.status);
  } else if (user.role === 'supervisor') {
    hasAccess = form.current_handler === user.id && form.status === 'processing';
  } else if (user.role === 'reviewer') {
    hasAccess = form.current_handler === user.id && ['pending_assign', 'processing', 'closed'].includes(form.status);
  }

  if (!hasAccess) {
    return reply.status(403).send({ error: '无权访问该抵押资料单', locked: true });
  }

  request.form = form;
}
