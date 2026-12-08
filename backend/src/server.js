const env = require('./config/env');
const { initDatabase, closeDatabase } = require('./db/connection');
const createApp = require('./app');

initDatabase(env.dbPath);

const app = createApp();

const server = app.listen(env.port, () => {
  console.log(`OneHash API running on http://localhost:${env.port}/api/v1 (${env.nodeEnv})`);
});

function shutdown(signal) {
  console.log(`Received ${signal}. Shutting down gracefully...`);
  server.close(() => {
    closeDatabase();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
