'use strict';
// Rentals work in whole days. A day is written 'YYYY-MM-DD' (same text in Oracle and SQLite, and text order = date order).
const { ValidationError } = require('../errors');

const DAY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86400000;

function isValidDay(s) {
  if (typeof s !== 'string') return false;
  const m = DAY_RE.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  // 2026-02-31 would silently roll over to March, so compare back
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

function parseDay(s, field) {
  const v = String(s === undefined || s === null ? '' : s).trim();
  if (!isValidDay(v)) throw new ValidationError('Please choose a valid date.', field);
  return v;
}

function toDate(s) { const m = DAY_RE.exec(s); return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])); }
function fromDate(d) { return d.toISOString().slice(0, 10); }
function addDays(s, n) { return fromDate(new Date(toDate(s).getTime() + n * MS_PER_DAY)); }
function diffDays(a, b) { return Math.round((toDate(b) - toDate(a)) / MS_PER_DAY); }
// last day of a rental that starts on `start` and lasts `days` days (start day counts as day 1)
function lastDay(start, days) { return addDays(start, days - 1); }
function overlaps(aStart, aEnd, bStart, bEnd) { return aStart <= bEnd && aEnd >= bStart; }

// "today" in the marketplace's own time zone, so a person in Rawalpindi and a server in another zone agree.
function todayIn(timeZone, nowMs = Date.now()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(nowMs));
}

module.exports = { isValidDay, parseDay, addDays, diffDays, lastDay, overlaps, todayIn };
