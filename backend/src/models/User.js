'use strict';
// Abstract parent for accounts; RegularUser and Admin override getPermissions() (polymorphism).
class User {
  #id; #name; #email; #passwordHash; #phone; #verificationStatus;
  constructor(row) {
    if (new.target === User) throw new Error('User is abstract');
    this.#id = row.user_id;
    this.#name = row.name;
    this.#email = row.email;
    this.#passwordHash = row.password_hash;
    this.#phone = row.phone;
    this.#verificationStatus = row.verification_status;
  }
  get id() { return this.#id; }
  get name() { return this.#name; }
  get email() { return this.#email; }
  get phone() { return this.#phone; }
  get passwordHash() { return this.#passwordHash; }
  get verificationStatus() { return this.#verificationStatus; }
  isVerified() { return this.#verificationStatus === 'VERIFIED'; }
  get role() { throw new Error('abstract'); }
  getPermissions() { throw new Error('abstract'); }
  can(permission) { return this.getPermissions().includes(permission); }

  // Safe public view: never includes the password hash.
  toPublic() {
    return { id: this.#id, name: this.#name, email: this.#email, phone: this.#phone, role: this.role,
      verificationStatus: this.#verificationStatus, verified: this.isVerified(), permissions: this.getPermissions() };
  }
}

class RegularUser extends User {
  get role() { return 'user'; }
  getPermissions() {
    // The private wishlist is open to everyone who is logged in as a normal user.
    const base = ['browse', 'set_preferences', 'view_recommendations', 'submit_verification', 'read_notifications', 'use_wishlist'];
    // Posting ads, sending offers and booking rentals needs a verified account (BR-10).
    return this.isVerified() ? [...base, 'post_ad', 'manage_own_ads', 'make_offer', 'respond_offer', 'request_booking'] : base;
  }
}

class Admin extends User {
  get role() { return 'admin'; }
  getPermissions() {
    return ['browse', 'read_notifications', 'review_verifications', 'moderate_ads', 'deactivate_any_ad', 'remove_any_ad', 'view_stats'];
  }
}

class UserFactory {
  static fromRow(row) { return row.user_role === 'admin' ? new Admin(row) : new RegularUser(row); }
}
module.exports = { User, RegularUser, Admin, UserFactory };