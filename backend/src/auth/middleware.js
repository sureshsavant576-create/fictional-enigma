const UserModel = require('../models/UserModel');
const RevokedTokenModel = require('../models/RevokedTokenModel');
const { UnauthorizedError, ForbiddenError } = require('../utils/errors');
const { verifyAccessToken } = require('./jwt');

/**
 * Verifies the Bearer JWT, checks token revocation, and attaches req.user & req.auth.
 */
function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next(new UnauthorizedError('Missing or malformed Authorization header'));
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(new UnauthorizedError('Authentication token is required'));
  }

  try {
    const payload = verifyAccessToken(token);

    if (RevokedTokenModel.isRevoked(payload.jti)) {
      return next(new UnauthorizedError('Authentication token has been revoked'));
    }

    const user = UserModel.findById(Number(payload.sub));
    if (!user) {
      return next(new UnauthorizedError('User associated with token no longer exists'));
    }

    req.user = user;
    req.auth = {
      jti: payload.jti,
      exp: payload.exp,
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Enforces that req.user has one of the allowed roles.
 */
function requireRole(...allowedRoles) {
  return function checkRole(req, _res, next) {
    if (!req.user) {
      return next(new UnauthorizedError('Authentication required'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new ForbiddenError(`Access restricted to: ${allowedRoles.join(', ')}`)
      );
    }
    return next();
  };
}

module.exports = {
  authenticate,
  requireRole,
};
