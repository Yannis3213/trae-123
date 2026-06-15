const path = require('path');

module.exports = {
  port: 8009,
  frontendPort: 3009,
  frontendUrl: 'http://localhost:3009',
  database: {
    path: path.join(__dirname, '..', 'data', 'equipment.db')
  },
  jwt: {
    secret: 'sports-stadium-equipment-secret-key-2024',
    expiresIn: '24h'
  },
  roles: {
    REGISTRAR: 'registrar',
    SUPERVISOR: 'supervisor',
    MANAGER: 'manager'
  },
  statuses: {
    DRAFT: 'draft',
    PENDING_DISPATCH: 'pending_dispatch',
    PROCESSING: 'processing',
    PENDING_REVIEW: 'pending_review',
    SUPPLEMENT_NEEDED: 'supplement_needed',
    RETURNED: 'returned',
    COMPLETED: 'completed',
    CLOSED: 'closed'
  }
};
