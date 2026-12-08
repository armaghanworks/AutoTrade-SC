'use strict';
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

// Password hashing, token handling and keyed CNIC hashing live in one small helper.
class Security {
  constructor({ jwtSecret, cnicSecret }) {
    this.jwtSecret = jwtSecret;
    this.cnicSecret = cnicSecret;
  }
  hashPassword(plain) { return bcrypt.hashSync(plain, 10); }
  checkPassword(plain, hash) { return bcrypt.compareSync(plain, hash); }
  signToken(user) {
    return jwt.sign({ sub: user.id, role: user.role }, this.jwtSecret, { expiresIn: '2h' });
  }
  verifyToken(token) { return jwt.verify(token, this.jwtSecret); }
  // Keyed hash (HMAC) so the same CNIC always maps to the same value but cannot be reversed without the secret.
  hashCnic(cnic) { return crypto.createHmac('sha256', this.cnicSecret).update(cnic).digest('hex'); }
}
module.exports = Security;
