// A small month calendar for choosing rental days.
// Booked days (from the public availability) and past / too-far days cannot be clicked. The chosen range is highlighted.
import { addDaysTo, fmtDay } from './ui.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEK = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const pad = (n) => String(n).padStart(2, '0');
const monthKey = (day) => day.slice(0, 7);
const daysIn = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate(); // m is 1-12

export function mountCalendar(host, { today, maxAdvanceDays = 180, ranges = [], onPick }) {
  const last = addDaysTo(today, maxAdvanceDays);
  let view = `${monthKey(today)}-01`;
  let sel = null; // { start, end, bad }

  const isBooked = (d) => ranges.some((r) => d >= r.startDate && d <= r.endDate);

  function draw() {
    const y = Number(view.slice(0, 4)); const m = Number(view.slice(5, 7));
    const lead = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7; // week starts on Monday
    const cells = [];
    for (let i = 0; i < lead; i += 1) cells.push('<span class="cal-cell empty"></span>');
    for (let d = 1; d <= daysIn(y, m); d += 1) {
      const day = `${y}-${pad(m)}-${pad(d)}`;
      const cls = ['cal-cell'];
      const blocked = day < today || day > last || isBooked(day);
      if (day === today) cls.push('today');
      if (isBooked(day)) cls.push('booked');
      else if (day < today || day > last) cls.push('off');
      if (sel && day >= sel.start && day <= sel.end) { cls.push('sel'); if (day === sel.start) cls.push('sel-start'); if (day === sel.end) cls.push('sel-end'); if (sel.bad) cls.push('bad'); }
      const title = isBooked(day) ? `${fmtDay(day)}: already booked` : day < today ? 'In the past' : day > last ? 'Too far ahead' : fmtDay(day);
      cells.push(`<button type="button" class="${cls.join(' ')}" data-day="${day}" title="${title}" ${blocked ? 'disabled' : ''} aria-label="${title}">${d}</button>`);
    }
    host.innerHTML = `<div class="cal" role="group" aria-label="Choose rental days">
      <div class="cal-head">
        <button type="button" class="cal-nav" data-nav="-1" aria-label="Previous month" ${monthKey(view) <= monthKey(today) ? 'disabled' : ''}>&#8249;</button>
        <strong>${MONTHS[m - 1]} ${y}</strong>
        <button type="button" class="cal-nav" data-nav="1" aria-label="Next month" ${monthKey(view) >= monthKey(last) ? 'disabled' : ''}>&#8250;</button>
      </div>
      <div class="cal-grid cal-week">${WEEK.map((w) => `<span>${w}</span>`).join('')}</div>
      <div class="cal-grid">${cells.join('')}</div>
      <div class="cal-legend"><span><i class="lg free"></i>Free</span><span><i class="lg booked"></i>Booked</span><span><i class="lg sel"></i>Your days</span></div>
    </div>`;
  }

  host.addEventListener('click', (e) => {
    const nav = e.target.closest('[data-nav]');
    if (nav) {
      const y = Number(view.slice(0, 4)); const m = Number(view.slice(5, 7)) - 1 + Number(nav.dataset.nav);
      const d = new Date(Date.UTC(y, m, 1));
      view = `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-01`;
      draw(); return;
    }
    const cell = e.target.closest('[data-day]');
    if (cell && !cell.disabled && onPick) onPick(cell.dataset.day);
  });

  draw();
  return {
    // Highlights start..end; also jumps to the month of the start day.
    setSelection(start, end, bad = false) {
      sel = start && end ? { start, end, bad } : null;
      if (start && monthKey(start) !== monthKey(view) && start >= today && start <= last) view = `${monthKey(start)}-01`;
      draw();
    },
    isBooked,
    update(newRanges) { ranges = newRanges; draw(); },
  };
}
