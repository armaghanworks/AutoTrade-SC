'use strict';
const { ValidationError } = require('../errors');

// Small server-side validators. Every input is validated here even if the browser validated it too.
const v = {
  string(value, field, { min = 1, max = 255 } = {}) {
    if (typeof value !== 'string' || value.trim().length < min) throw new ValidationError(`${field} is required.`, field);
    const t = value.trim();
    if (t.length > max) throw new ValidationError(`${field} must be at most ${max} characters.`, field);
    return t;
  },
  number(value, field, { min = -Infinity, max = Infinity, integer = false, gt = null } = {}) {
    const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
    if (typeof n !== 'number' || !Number.isFinite(n)) throw new ValidationError(`${field} must be a number.`, field);
    if (integer && !Number.isInteger(n)) throw new ValidationError(`${field} must be a whole number.`, field);
    if (gt !== null && !(n > gt)) throw new ValidationError(`${field} must be greater than ${gt}.`, field);
    if (n < min || n > max) throw new ValidationError(`${field} must be between ${min} and ${max}.`, field);
    return n;
  },
  email(value) {
    const t = v.string(value, 'Email', { max: 150 }).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(t)) throw new ValidationError('Enter a valid email address.', 'email');
    return t;
  },
  phone(value) {
    const t = v.string(value, 'Phone', { max: 20 }).replace(/[\s-]/g, '');
    if (!/^03\d{9}$/.test(t)) throw new ValidationError('Phone must look like 03XXXXXXXXX.', 'phone');
    return t;
  },
  password(value) {
    if (typeof value !== 'string' || value.length < 8 || !/[A-Za-z]/.test(value) || !/\d/.test(value)) {
      throw new ValidationError('Password needs at least 8 characters with a letter and a digit.', 'password');
    }
    return value;
  },
  cnic(value) {
    const t = String(value ?? '').replace(/[\s-]/g, '');
    if (!/^\d{13}$/.test(t)) throw new ValidationError('CNIC must be exactly 13 digits.', 'cnic');
    return t;
  },
  id(value, field = 'id') {
    return v.number(value, field, { integer: true, min: 1 });
  },
  oneOf(value, field, allowed) {
    if (!allowed.includes(value)) throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}.`, field);
    return value;
  },
};
module.exports = v;
