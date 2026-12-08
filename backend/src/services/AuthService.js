'use strict';
const v = require('../utils/validators');
const { ConflictError, AuthError, NotFoundError } = require('../errors');
const { UserFactory } = require('../models/User');

class AuthService {
  constructor(userRepo, security) {
    this.users = userRepo;
    this.security = security;
  }

  async register(input) {
    const name = v.string(input.name, 'Name', { min: 2, max: 100 });
    const email = v.email(input.email);
    const phone = v.phone(input.phone);
    const password = v.password(input.password);
    if (await this.users.findByEmail(email)) throw new ConflictError('Email already registered.');
    const id = await this.users.create({ name, email, phone, passwordHash: this.security.hashPassword(password) });
    return UserFactory.fromRow(await this.users.findById(id)).toPublic();
  }

  async login(input) {
    const email = String(input.email || '').trim().toLowerCase();
    const row = email ? await this.users.findByEmail(email) : null;
    // One generic message so nobody can find out which emails exist.
    if (!row || typeof input.password !== 'string' || !this.security.checkPassword(input.password, row.password_hash)) {
      throw new AuthError('Invalid email or password.');
    }
    const user = UserFactory.fromRow(row);
    return { token: this.security.signToken(user), user: user.toPublic() };
  }

  async getUser(id) {
    const row = await this.users.findById(id);
    if (!row) throw new NotFoundError('Account not found.');
    return UserFactory.fromRow(row);
  }

  // Creates the first admin from environment variables (never from public sign-up).
  async ensureAdmin(email, password) {
    if (!email || !password || (await this.users.hasAdmin())) return false;
    await this.users.create({ name: 'AutoTrade Admin', email: v.email(email), phone: null, role: 'admin',
      verificationStatus: 'VERIFIED', passwordHash: this.security.hashPassword(password) });
    return true;
  }
}
module.exports = AuthService;
