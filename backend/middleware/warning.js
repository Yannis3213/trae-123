function calculateWarningLevel(dueDate) {
  const now = new Date();
  const due = new Date(dueDate);
  const diffMs = due - now;
  const diffHours = diffMs / (1000 * 60 * 60);

  if (diffHours < 0) {
    return { level: '逾期', isOverdue: 1, hours: Math.abs(Math.round(diffHours)) };
  } else if (diffHours <= 24) {
    return { level: '临期', isOverdue: 0, hours: Math.round(diffHours) };
  } else {
    return { level: '正常', isOverdue: 0, hours: Math.round(diffHours) };
  }
}

function updateWarningMiddleware(req, res, next) {
  const db = require('../database/db');
  try {
    const appointments = db.all("SELECT id, due_date, warning_level, is_overdue FROM appointments WHERE status != '已关闭'");

    appointments.forEach(apt => {
      const warning = calculateWarningLevel(apt.due_date);
      if (warning.level !== apt.warning_level || warning.isOverdue !== apt.is_overdue) {
        db.run(
          "UPDATE appointments SET warning_level = ?, is_overdue = ?, overdue_reason = CASE WHEN is_overdue = 1 AND overdue_reason IS NULL THEN '节点超时未处理' ELSE overdue_reason END WHERE id = ?",
          [warning.level, warning.isOverdue, apt.id]
        );
      }
    });
  } catch (err) {
    console.error('更新预警级别失败:', err);
  }
  next();
}

module.exports = {
  calculateWarningLevel,
  updateWarningMiddleware
};
