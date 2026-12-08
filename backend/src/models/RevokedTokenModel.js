const { getDb } = require('../db/connection');

const RevokedTokenModel = {
  revoke({ jti, userId, expiresAt }) {
    const db = getDb();
    db.prepare(`
      INSERT OR IGNORE INTO revoked_tokens (jti, user_id, expires_at)
      VALUES (?, ?, ?)
    `).run(jti, userId, expiresAt);
  },

  isRevoked(jti) {
    if (!jti) return false;
    const db = getDb();
    const row = db
      .prepare('SELECT 1 AS found FROM revoked_tokens WHERE jti = ?')
      .get(jti);
    return Boolean(row);
  },

  purgeExpired() {
    const db = getDb();
    const nowSeconds = Math.floor(Date.now() / 1000);
    db.prepare('DELETE FROM revoked_tokens WHERE expires_at < ?').run(nowSeconds);
  },
};

module.exports = RevokedTokenModel;
