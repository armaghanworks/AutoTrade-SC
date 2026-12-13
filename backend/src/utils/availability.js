'use strict';
const { addDays } = require('./dates');

// Turn the stored CONFIRMED / ACTIVE bookings into the public "booked days" picture.
// An ACTIVE booking whose last day has passed is still out with the renter, so it keeps blocking through today.
function blockedRanges(rows, today) {
  return rows
    .filter((b) => b.status === 'ACTIVE' || (b.status === 'CONFIRMED' && b.end_date >= today))
    .map((b) => ({
      startDate: b.start_date,
      endDate: b.status === 'ACTIVE' && b.end_date < today ? today : b.end_date,
      status: b.status,
      overdue: b.status === 'ACTIVE' && b.end_date < today,
    }))
    .sort((a, b) => (a.startDate < b.startDate ? -1 : a.startDate > b.startDate ? 1 : 0));
}

// Only dates and a state go public. Never a name, phone or price.
function summarize(ranges, today) {
  let cursor = ranges.find((r) => r.startDate <= today && r.endDate >= today);
  if (cursor) {
    let freeFrom = addDays(cursor.endDate, 1);
    // back-to-back bookings: the vehicle is not free on the day after the first one ends
    for (let moved = true; moved;) {
      moved = false;
      for (const r of ranges) if (r.startDate <= freeFrom && r.endDate >= freeFrom) { freeFrom = addDays(r.endDate, 1); moved = true; }
    }
    return { state: 'BOOKED_NOW', freeFrom, overdue: ranges.some((r) => r.overdue), ranges: ranges.map(pub) };
  }
  const next = ranges.find((r) => r.startDate > today) || null;
  return { state: 'AVAILABLE', nextBooking: next ? { startDate: next.startDate, endDate: next.endDate } : null, ranges: ranges.map(pub) };
}
const pub = (r) => ({ startDate: r.startDate, endDate: r.endDate });

function isFree(ranges, start, end) { return !ranges.some((r) => r.startDate <= end && r.endDate >= start); }

module.exports = { blockedRanges, summarize, isFree };
