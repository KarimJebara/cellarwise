// Pure helpers: dates, urgency, labels. No DOM, no network, so they are easy to test.

/** Grocy stores "never expires" as this date. */
export const NEVER = '2999-12-31';

const MS_PER_DAY = 86_400_000;

/** Parse "YYYY-MM-DD" as a local calendar day. Returns null for empty or "never". */
export function parseDay(value) {
  if (!value || value === NEVER) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return null;
  const [, y, m, d] = match;
  return new Date(Number(y), Number(m) - 1, Number(d));
}

/** Whole calendar days from `today` until `value`. Negative = in the past. Null = no date. */
export function daysUntil(value, today = new Date()) {
  const target = parseDay(value);
  if (!target) return null;
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - start) / MS_PER_DAY);
}

/**
 * How urgent is this? `dueType` follows Grocy: 1 = best before (soft), 2 = expiration (hard).
 * Past a hard expiry is "expired"; past a best-before date is "overdue".
 */
export function urgency(days, dueType = 1) {
  if (days === null) return 'none';
  if (days < 0) return dueType === 2 ? 'expired' : 'overdue';
  if (days === 0) return 'today';
  if (days <= 3) return 'soon';
  if (days <= 7) return 'week';
  return 'ok';
}

const plural = (n, one, many) => (n === 1 ? one : many);

/** Short text for the big "days left" badge: { big, small }. */
export function dueBadge(days) {
  if (days === null) return { big: '–', small: 'no date' };
  if (days < 0) {
    const n = -days;
    return { big: String(n), small: plural(n, 'day past', 'days past') };
  }
  if (days === 0) return { big: 'Today', small: '' };
  if (days === 1) return { big: 'Tomorrow', small: '' };
  if (days < 14) return { big: String(days), small: 'days left' };
  if (days < 60) {
    const w = Math.round(days / 7);
    return { big: String(w), small: 'weeks left' };
  }
  if (days < 730) {
    const m = Math.round(days / 30);
    return { big: String(m), small: 'months left' };
  }
  const y = Math.round(days / 365);
  return { big: String(y), small: 'years left' };
}

/** One readable sentence, used for screen readers and detail views. */
export function dueSentence(days) {
  if (days === null) return 'No best-before date';
  if (days < 0) return `Best before date passed ${-days} ${plural(-days, 'day', 'days')} ago`;
  if (days === 0) return 'Best before today';
  if (days === 1) return 'Best before tomorrow';
  return `Best before in ${days} days`;
}

/** "Sat 3 Jan" (adds the year when it is not the current one). */
export function formatDay(value, today = new Date(), locale) {
  const date = parseDay(value);
  if (!date) return 'No date';
  const opts = { weekday: 'short', day: 'numeric', month: 'short' };
  if (date.getFullYear() !== today.getFullYear()) opts.year = 'numeric';
  return new Intl.DateTimeFormat(locale, opts).format(date);
}

/** Items with a date first (soonest first), then undated, ties broken by name. Returns a new array. */
export function sortByDue(items, today = new Date()) {
  return [...items].sort((a, b) => {
    const da = daysUntil(a.best_before_date, today);
    const db = daysUntil(b.best_before_date, today);
    if (da === null && db === null) return a.name.localeCompare(b.name);
    if (da === null) return 1;
    if (db === null) return -1;
    return da - db || a.name.localeCompare(b.name);
  });
}

/** Trim trailing zeros: 2 -> "2", 0.5 -> "0.5", 1.2500001 -> "1.25". */
export function formatAmount(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return String(Math.round(n * 100) / 100);
}

const TONES = ['fridge', 'cellar', 'pantry', 'herb'];

/** Pick a colour tone for a place. Freezers are always "freezer"; names help; otherwise rotate. */
export function placeTone(place, index = 0) {
  if (place.is_freezer) return 'freezer';
  const name = place.name.toLowerCase();
  if (/fridge|refrigerat|cooler/.test(name)) return 'fridge';
  if (/cellar|basement|cave|root/.test(name)) return 'cellar';
  if (/pantry|cupboard|larder|shelf/.test(name)) return 'pantry';
  return TONES[index % TONES.length];
}

/** "YYYY-MM-DD" for a local date. (toISOString would shift the day for anyone east or west of UTC.) */
export function isoDay(date) {
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The calendar day `n` days after `from`, as "YYYY-MM-DD". */
export function inDays(n, from = new Date()) {
  return isoDay(new Date(from.getFullYear(), from.getMonth(), from.getDate() + n));
}
