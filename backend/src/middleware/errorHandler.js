const env = require('../config/env');
const { AppError, NotFoundError } = require('../utils/errors');

function notFoundHandler(req, _res, next) {
  next(new NotFoundError(`Route not found: ${req.method} ${req.originalUrl}`));
}

function errorHandler(err, _req, res, _next) {
  // Handle malformed JSON payloads from express.json()
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({
      success: false,
      error: {
        code: 'INVALID_JSON',
        message: 'Malformed JSON request body',
      },
    });
  }

  // Handle SQLite constraint errors cleanly
  if (err.code === 'ERR_SQLITE_ERROR' || (err.message && err.message.includes('SQLITE_CONSTRAINT'))) {
    const msg = err.message || '';
    const isCheckOrFk = msg.includes('CHECK constraint') || msg.includes('FOREIGN KEY constraint');
    return res.status(isCheckOrFk ? 400 : 409).json({
      success: false,
      error: {
        code: 'DATABASE_CONSTRAINT_ERROR',
        message: isCheckOrFk ? 'Invalid data or reference constraint violation' : 'Duplicate resource conflict',
      },
    });
  }

  if (err instanceof AppError) {
    const payload = {
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    };
    if (err.details) {
      payload.error.details = err.details;
    }
    return res.status(err.statusCode).json(payload);
  }

  if (env.nodeEnv !== 'test') {
    console.error('[Unhandled Error]', err);
  }

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: env.nodeEnv === 'production' ? 'An unexpected error occurred' : err.message,
    },
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
