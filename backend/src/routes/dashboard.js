const express = require('express');
const db = require('../config/database');
const config = require('../config/config');

const router = express.Router();

function computeNextHandlerRole(record) {
  if (record.status === 'archived') return null;
  if (record.status === 'draft') return 'optometrist';
  if (record.status === 'pending_review') {
    const lastProcessing = db.prepare(`
      SELECT operator_role, to_status 
      FROM processing_records 
      WHERE record_id = ? 
      ORDER BY id DESC LIMIT 1
    `).get(record.id);
    
    if (record.anomaly_handler_role) {
      return record.anomaly_handler_role;
    }
    
    if (lastProcessing && lastProcessing.operator_role === 'ophthalmologist' && lastProcessing.to_status === 'pending_review') {
      return 'operation_supervisor';
    }
    return 'ophthalmologist';
  }
  return null;
}

function enrichRecord(record) {
  if (!record) return record;
  record.next_handler_role = computeNextHandlerRole(record);
  return record;
}

router.get('/queue', (req, res) => {
  const { role } = req.user;
  const now = new Date();
  const warningDays = config.warningDays || 3;
  
  const addDays = (date, days) => {
    const result = new Date(date);
    result.setDate(result.getDate() + days);
    return result;
  };
  
  const warningDate = addDays(now, warningDays);
  
  db.prepare(`
    UPDATE examination_records 
    SET is_overdue = 1 
    WHERE status != 'archived' 
      AND deadline < datetime('now', 'localtime')
  `).run();
  
  let roleCondition = '';
  const params = [];

  if (role === 'optometrist') {
    roleCondition = 'AND (er.status = ? OR er.anomaly_handler_role = ?)';
    params.push('draft', 'optometrist');
  } else if (role === 'ophthalmologist') {
    roleCondition = `AND (
      (er.status = ? AND er.anomaly_handler_role IS NULL AND (
        SELECT operator_role FROM processing_records pr
        WHERE pr.record_id = er.id ORDER BY pr.id DESC LIMIT 1
      ) != ?)
      OR er.anomaly_handler_role = ?
    )`;
    params.push('pending_review', 'ophthalmologist', 'ophthalmologist');
  } else if (role === 'operation_supervisor') {
    roleCondition = `AND (
      (er.status = ? AND er.anomaly_handler_role IS NULL AND (
        SELECT operator_role FROM processing_records pr
        WHERE pr.record_id = er.id ORDER BY pr.id DESC LIMIT 1
      ) = ?)
      OR er.anomaly_handler_role = ?
    )`;
    params.push('pending_review', 'ophthalmologist', 'operation_supervisor');
  }
  
  const sql = `
    SELECT er.*,
           u1.name as created_by_name,
           u2.name as handler_name,
           er.deadline,
           er.is_overdue,
           er.anomaly_reason,
           er.anomaly_handler_role,
           CASE 
             WHEN er.is_overdue = 1 THEN 'overdue'
             WHEN er.deadline <= ? THEN 'warning'
             ELSE 'normal'
           END as urgency_level
    FROM examination_records er
    LEFT JOIN users u1 ON er.created_by = u1.id
    LEFT JOIN users u2 ON er.current_handler = u2.id
    WHERE er.status != 'archived'
    ${roleCondition}
    ORDER BY 
      CASE urgency_level
        WHEN 'overdue' THEN 1
        WHEN 'warning' THEN 2
        ELSE 3
      END,
      er.deadline ASC
  `;
  
  const allParams = [warningDate.toISOString().replace('T', ' ').substring(0, 19), ...params];
  const records = db.prepare(sql).all(...allParams).map(enrichRecord);
  
  const normal = records.filter(r => r.urgency_level === 'normal');
  const warning = records.filter(r => r.urgency_level === 'warning');
  const overdue = records.filter(r => r.urgency_level === 'overdue');
  
  res.json({
    code: 200,
    message: '获取成功',
    data: {
      total: records.length,
      normal: {
        count: normal.length,
        list: normal
      },
      warning: {
        count: warning.length,
        list: warning
      },
      overdue: {
        count: overdue.length,
        list: overdue
      },
      stats: {
        draft: records.filter(r => r.status === 'draft').length,
        pending_verify: records.filter(r => {
          const lastProcessing = db.prepare(`
            SELECT operator_role FROM processing_records 
            WHERE record_id = ? ORDER BY id DESC LIMIT 1
          `).get(r.id);
          return r.status === 'pending_review' && 
                 (!lastProcessing || lastProcessing.operator_role !== 'ophthalmologist');
        }).length,
        pending_archive: records.filter(r => {
          const lastProcessing = db.prepare(`
            SELECT operator_role FROM processing_records 
            WHERE record_id = ? ORDER BY id DESC LIMIT 1
          `).get(r.id);
          return r.status === 'pending_review' && 
                 lastProcessing && lastProcessing.operator_role === 'ophthalmologist';
        }).length,
        anomaly: records.filter(r => r.anomaly_reason !== null).length
      }
    }
  });
});

router.get('/stats', (req, res) => {
  const totalRecords = db.prepare('SELECT COUNT(*) as count FROM examination_records').get().count;
  const statusStats = db.prepare(`
    SELECT status, COUNT(*) as count 
    FROM examination_records 
    GROUP BY status
  `).all();
  
  const overdueCount = db.prepare(`
    SELECT COUNT(*) as count 
    FROM examination_records 
    WHERE status != 'archived' AND is_overdue = 1
  `).get().count;
  
  const todayCount = db.prepare(`
    SELECT COUNT(*) as count 
    FROM examination_records 
    WHERE DATE(created_at) = DATE('now', 'localtime')
  `).get().count;
  
  const roleStats = db.prepare(`
    SELECT u.role, COUNT(*) as count 
    FROM examination_records er
    LEFT JOIN users u ON er.current_handler = u.id
    WHERE er.status != 'archived'
    GROUP BY u.role
  `).all();
  
  res.json({
    code: 200,
    message: '获取成功',
    data: {
      total: totalRecords,
      todayNew: todayCount,
      overdue: overdueCount,
      byStatus: statusStats.reduce((acc, item) => {
        acc[item.status] = item.count;
        return acc;
      }, {}),
      byRole: roleStats.reduce((acc, item) => {
        acc[item.role || 'unassigned'] = item.count;
        return acc;
      }, {})
    }
  });
});

module.exports = router;
