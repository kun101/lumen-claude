// Date formatting for the storefront: the three formats it used from moment.js (English locale),
// reimplemented with moment's exact rules so the output is identical, without shipping moment.

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Like moment(value): ISO dates and local date-times are local time; anything else via Date.
export function parseDate(value) {
  if (value instanceof Date) return new Date(value.getTime());
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:[.,](\d{1,3})\d*)?)?)?$/.exec(String(value));
  if (m) {
    const [, y, mo, d, h = 0, mi = 0, s = 0, ms = '0'] = m;
    const date = new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s), Number(ms.padEnd(3, '0')));
    if (Number(y) < 100) date.setFullYear(Number(y));
    // Like moment, an out-of-range part (e.g. February 30) makes the date invalid.
    const month = Number(mo) - 1;
    const hour = Number(h);
    if (month < 0 || month > 11 || Number(d) < 1 || Number(d) > daysInMonth(Number(y), month) || (hour > 23 && !(hour === 24 && Number(mi) === 0 && Number(s) === 0 && Number(ms) === 0)) || Number(mi) > 59 || Number(s) > 59) {
      return new Date(NaN);
    }
    return date;
  }
  return new Date(value);
}

// moment's daysInMonth (month may be outside 0..11).
function daysInMonth(year, month) {
  const modMonth = ((month % 12) + 12) % 12;
  year += (month - modMonth) / 12;
  if (modMonth === 1) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
  return 31 - ((modMonth % 7) % 2);
}

// moment's add(n, 'M'): same day of month, clamped to the target month's length.
function addMonths(date, months) {
  const d = new Date(date.getTime());
  if (!months) return d; // moment doesn't touch the date then (matters for ambiguous DST times)
  const target = d.getMonth() + months;
  d.setMonth(target, Math.min(d.getDate(), daysInMonth(d.getFullYear(), target)));
  return d;
}

// moment's positiveMomentsDifference.
function positiveDifference(base, other) {
  let months = other.getMonth() - base.getMonth() + (other.getFullYear() - base.getFullYear()) * 12;
  if (addMonths(base, months).getTime() > other.getTime()) months--;
  return { months, milliseconds: other.getTime() - addMonths(base, months).getTime() };
}

const daysToMonths = (days) => (days * 4800) / 146097;
const monthsToDays = (months) => (months * 146097) / 4800;

// Same as moment(value).fromNow() with moment's default thresholds and English strings.
export function fromNow(value, now = new Date()) {
  const date = parseDate(value);
  if (Number.isNaN(date.getTime())) return 'Invalid date';
  // moment: duration from `now` to `date`
  let diff;
  if (now.getTime() < date.getTime()) diff = positiveDifference(now, date);
  else {
    const res = positiveDifference(date, now);
    diff = { months: -res.months, milliseconds: -res.milliseconds };
  }
  const value$ = diff.milliseconds + (diff.months % 12) * 2592e6 + Math.trunc(diff.months / 12) * 31536e6;

  const ms = Math.abs(diff.milliseconds);
  const mo = Math.abs(diff.months);
  const days = Math.round(monthsToDays(mo));
  const round = Math.round;
  const seconds = round(days * 86400 + ms / 1000);
  const minutes = round(days * 1440 + ms / 6e4);
  const hours = round(days * 24 + ms / 36e5);
  const dayCount = round(days + ms / 864e5);
  const monthCount = round(mo + daysToMonths(ms / 864e5));
  const years = round((mo + daysToMonths(ms / 864e5)) / 12);

  let text;
  if (seconds <= 44) text = 'a few seconds';
  else if (seconds < 45) text = `${seconds} seconds`;
  else if (minutes <= 1) text = 'a minute';
  else if (minutes < 45) text = `${minutes} minutes`;
  else if (hours <= 1) text = 'an hour';
  else if (hours < 22) text = `${hours} hours`;
  else if (dayCount <= 1) text = 'a day';
  else if (dayCount < 26) text = `${dayCount} days`;
  else if (monthCount <= 1) text = 'a month';
  else if (monthCount < 11) text = `${monthCount} months`;
  else if (years <= 1) text = 'a year';
  else text = `${years} years`;

  return value$ > 0 ? `in ${text}` : `${text} ago`;
}

// moment(value).format('LL') in English: "October 24, 2026".
export function formatLong(value) {
  const d = parseDate(value);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${formatYear(d.getFullYear())}`;
}

// moment(value).format('MMM D'): "Oct 24".
export function formatMonthDay(value) {
  const d = parseDate(value);
  if (Number.isNaN(d.getTime())) return 'Invalid date';
  return `${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
}

// moment's YYYY token: at least four digits, sign for negative years.
function formatYear(y) {
  return y <= 9999 ? String(Math.abs(y)).padStart(4, '0').replace(/^/, y < 0 ? '-' : '') : `+${y}`;
}
