module.exports = {
  port: 18010,
  jwtSecret: 'eye-clinic-secret-key-2024',
  jwtExpiresIn: '24h',
  corsWhitelist: ['http://localhost:31010'],
  database: {
    path: './data/clinic.db'
  },
  upload: {
    dest: './uploads/',
    limits: {
      fileSize: 10 * 1024 * 1024
    }
  },
  deadlineDays: {
    registration: 3,
    verification: 2,
    review: 1
  },
  warningDays: 3
};
