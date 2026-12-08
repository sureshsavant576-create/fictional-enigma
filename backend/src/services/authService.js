const { getDb } = require('../db/connection');
const UserModel = require('../models/UserModel');
const ProfileModel = require('../models/ProfileModel');
const RevokedTokenModel = require('../models/RevokedTokenModel');
const { hashPassword, verifyPassword } = require('../auth/password');
const { signAccessToken } = require('../auth/jwt');
const { ConflictError, UnauthorizedError, BadRequestError } = require('../utils/errors');

function loadProfileForUser(user) {
  if (user.role === UserModel.ROLES.EMPLOYER) {
    return ProfileModel.getEmployerProfile(user.id);
  }
  return ProfileModel.getJobSeekerProfile(user.id);
}

const authService = {
  async register({ name, email, password, role, companyName, location }) {
    const existing = UserModel.findByEmail(email);
    if (existing) {
      throw new ConflictError('An account with this email already exists');
    }

    if (role === UserModel.ROLES.EMPLOYER && (!companyName || !companyName.trim())) {
      throw new BadRequestError('Company name is required for employer accounts');
    }

    const passwordHash = await hashPassword(password);
    const db = getDb();

    let user;
    let profile;

    db.exec('BEGIN');
    try {
      user = UserModel.create({ name, email, passwordHash, role });
      if (role === UserModel.ROLES.EMPLOYER) {
        profile = ProfileModel.createEmployerProfile(user.id, {
          companyName: companyName.trim(),
          location: location || '',
        });
      } else {
        profile = ProfileModel.createJobSeekerProfile(user.id);
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const token = signAccessToken(user);
    return { user, profile, token };
  },

  async login({ email, password }) {
    const userWithHash = UserModel.findByEmailWithPassword(email);
    if (!userWithHash) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const isValid = await verifyPassword(password, userWithHash.password);
    if (!isValid) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const user = UserModel.findById(userWithHash.id);
    const profile = loadProfileForUser(user);
    const token = signAccessToken(user);

    return { user, profile, token };
  },

  getMe(user) {
    const profile = loadProfileForUser(user);
    return { user, profile };
  },

  updateProfile(user, updates) {
    if (user.role === UserModel.ROLES.EMPLOYER) {
      const profile = ProfileModel.updateEmployerProfile(user.id, updates);
      return { user, profile };
    }
    const profile = ProfileModel.updateJobSeekerProfile(user.id, updates);
    return { user, profile };
  },

  logout(user, auth) {
    if (auth && auth.jti) {
      RevokedTokenModel.revoke({
        jti: auth.jti,
        userId: user.id,
        expiresAt: auth.exp || Math.floor(Date.now() / 1000) + 7 * 24 * 3600,
      });
    }
    RevokedTokenModel.purgeExpired();
  },
};

module.exports = authService;
