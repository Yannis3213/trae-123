function getVisibilityClause(role, userId) {
  if (role === 'registrar') {
    return { clause: '(registrar_id = ? OR registrar_id IS NULL)', params: [userId] };
  }
  if (role === 'supervisor') {
    return { clause: 'status IN (?, ?)', params: ['待分派', '已转办'] };
  }
  if (role === 'reviewer') {
    return { clause: 'status IN (?, ?)', params: ['已转办', '已回访'] };
  }
  return { clause: '1=1', params: [] };
}

function canViewComplaint(complaint, role, userId) {
  if (!complaint) return false;
  if (role === 'registrar') {
    return complaint.registrar_id === null || complaint.registrar_id === userId;
  }
  if (role === 'supervisor') {
    return complaint.status === '待分派' || complaint.status === '已转办';
  }
  if (role === 'reviewer') {
    return complaint.status === '已转办' || complaint.status === '已回访';
  }
  return true;
}

module.exports = { getVisibilityClause, canViewComplaint };
