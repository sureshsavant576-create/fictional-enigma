const env = require('../config/env');
const { initDatabase, closeDatabase } = require('./connection');

try {
  initDatabase(env.dbPath);
  console.log(`OneHash database initialized successfully at: ${env.dbPath}`);
} finally {
  closeDatabase();
}
