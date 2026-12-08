const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  jwtSecret: process.env.JWT_SECRET || 'onehash-dev-secret-change-in-production',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  dbPath: process.env.DB_PATH || path.resolve(__dirname, '../../data/onehash.db'),
  corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
};

if (env.nodeEnv === 'production' && env.jwtSecret === 'onehash-dev-secret-change-in-production') {
  throw new Error('JWT_SECRET must be explicitly set in production');
}

module.exports = env;
