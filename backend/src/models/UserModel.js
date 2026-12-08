const { getDb } = require('../db/connection');

const ROLES = Object.freeze({
  JOB_SEEKER: 'job_seeker',
  EMPLOYER: 'employer',
});

function sanitizeUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const UserModel = {
  ROLES,

  create({ name, email, passwordHash, role }) {
    const db = getDb();
    const result = db
      .prepare(`
        INSERT INTO users (name, email, password, role)
        VALUES (?, ?, ?, ?)
      `)
      .run(name.trim(), email.toLowerCase().trim(), passwordHash, role);
    return this.findById(Number(result.lastInsertRowid));
  },

  findById(id) {
    const db = getDb();
    const row = db
      .prepare('SELECT id, name, email, role, created_at, updated_at FROM users WHERE id = ?')
      .get(id);
    return sanitizeUser(row);
  },

  findByEmailWithPassword(email) {
    const db = getDb();
    return db
      .prepare('SELECT id, name, email, password, role, created_at, updated_at FROM users WHERE email = ?')
      .get(email.toLowerCase().trim());
  },

  findByEmail(email) {
    const db = getDb();
    const row = db
      .prepare('SELECT id, name, email, role, created_at, updated_at FROM users WHERE email = ?')
      .get(email.toLowerCase().trim());
    return sanitizeUser(row);
  },
};

module.exports = UserModel;
