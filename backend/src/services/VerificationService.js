'use strict';
const fs = require('fs');
const v = require('../utils/validators');
const { ConflictError, NotFoundError, ValidationError } = require('../errors');

class VerificationService {
  constructor({ userRepo, verificationRepo, notificationService, security }) {
    this.users = userRepo;
    this.requests = verificationRepo;
    this.notifications = notificationService;
    this.security = security;
  }

  #removeFile(p) { if (p) fs.unlink(p, () => {}); }

  // FR-VER-1..3: stores only a keyed hash and the last four digits; the photo is kept only until an admin decides.
  async submit(user, cnicInput, file) {
    try {
      const cnic = v.cnic(cnicInput);
      if (!file) throw new ValidationError('Please upload a photo of your CNIC card.', 'photo');
      if (user.isVerified()) throw new ConflictError('Your account is already verified.');
      if (user.verificationStatus === 'PENDING') throw new ConflictError('Your verification request is already waiting for review.');
      const hash = this.security.hashCnic(cnic);
      const owner = await this.users.findByCnicHash(hash);
      if (owner && owner.user_id !== user.id) throw new ConflictError('This CNIC is already linked to another account.');

      const requestId = await this.requests.create(user.id, file.path);
      await this.users.setVerification(user.id, { status: 'PENDING', cnicHash: hash, last4: cnic.slice(-4) });
      await this.notifications.notifyAdmins('VERIFICATION_SUBMITTED', `${user.name} submitted a CNIC for verification.`, '#/admin');
      return { requestId, status: 'PENDING' };
    } catch (err) {
      this.#removeFile(file && file.path);
      throw err;
    }
  }

  async myStatus(user) {
    const latest = await this.requests.findLatestByUser(user.id);
    return { status: user.verificationStatus, reason: latest && latest.status === 'REJECTED' ? latest.reason : null };
  }

  async listPending() {
    return (await this.requests.findPending()).map((r) => ({
      id: r.request_id, userId: r.user_id, name: r.name, email: r.email, cnicLast4: r.cnic_last4, submittedAt: r.submitted_at,
    }));
  }

  async photoPath(requestId) {
    const r = await this.requests.findById(requestId);
    if (!r || !r.photo_path || !fs.existsSync(r.photo_path)) throw new NotFoundError('Photo not available.');
    return r.photo_path;
  }

  // FR-VER-4
  async review(admin, requestId, decision, reason) {
    const r = await this.requests.findById(requestId);
    if (!r) throw new NotFoundError('Verification request not found.');
    if (r.status !== 'PENDING') throw new ConflictError('This request has already been decided.');
    v.oneOf(decision, 'Decision', ['approve', 'reject']);
    const photo = r.photo_path;

    if (decision === 'approve') {
      await this.requests.decide(requestId, { status: 'APPROVED', adminId: admin.id, reason: null });
      await this.users.setVerificationStatusOnly(r.user_id, 'VERIFIED');
      await this.notifications.notify(r.user_id, 'VERIFICATION_APPROVED', 'Your CNIC is verified. You can now post ads and send offers.', '#/sell');
    } else {
      const why = v.string(reason, 'Reason', { max: 255 });
      await this.requests.decide(requestId, { status: 'REJECTED', adminId: admin.id, reason: why });
      // Free the CNIC again so the user can try once more.
      await this.users.setVerification(r.user_id, { status: 'REJECTED', cnicHash: null, last4: null });
      await this.notifications.notify(r.user_id, 'VERIFICATION_REJECTED', `Your CNIC was not approved: ${why}`, '#/verify');
    }
    this.#removeFile(photo); // photo is deleted once a decision is made (FR-VER-3)
    return { status: decision === 'approve' ? 'APPROVED' : 'REJECTED' };
  }
}
module.exports = VerificationService;
