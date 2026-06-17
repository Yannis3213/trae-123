export default () => ({
  port: parseInt(process.env.PORT, 10) || 3010,
  database: {
    type: 'better-sqlite3',
    database: process.env.DB_PATH || './data/gym.db',
    synchronize: true,
    logging: false,
  },
  cors: {
    origin: ['http://localhost:8010', 'http://127.0.0.1:8010'],
    credentials: true,
  },
  verify: {
    timeoutDays: 3,
    warningDays: 1,
  },
});
