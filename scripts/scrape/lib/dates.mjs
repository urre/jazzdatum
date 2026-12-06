// Date helpers. Everything is Europe/Stockholm, as YYYY-MM-DD / HH:MM strings.

const TZ = 'Europe/Stockholm';

const MONTHS = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, mars: 3, march: 3,
  apr: 4, april: 4,
  maj: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  aug: 8, augusti: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oct: 10, oktober: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

const WEEKDAYS = { sön: 0, son: 0, mån: 1, man: 1, tis: 2, ons: 3, tor: 4, fre: 5, lör: 6, lor: 6 };

const pad = (n) => String(n).padStart(2, '0');

/** Today's date in Stockholm. */
export function todayISO(now = new Date()) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(now);
}

/** Epoch ms → { date, time } in Stockholm. */
export function fromEpoch(ms) {
  const d = new Date(Number(ms));
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ }).format(d);
  const time = new Intl.DateTimeFormat('sv-SE', { timeZone: TZ, hour: '2-digit', minute: '2-digit' }).format(d);
  return { date, time };
}

export function monthNumber(name) {
  const k = String(name ?? '').toLowerCase().replace(/\.$/, '');
  return MONTHS[k] ?? MONTHS[k.slice(0, 3)] ?? null;
}

/**
 * Day + month with no year → ISO date. A month earlier than the current one
 * belongs to next year. If a weekday name is given, the year whose calendar
 * matches it wins (guards against stale listings).
 */
export function inferDate(day, month, { weekday, today = todayISO() } = {}) {
  const m = typeof month === 'number' ? month : monthNumber(month);
  const d = Number(day);
  if (!m || !d) return null;
  const [ty, tm] = today.split('-').map(Number);
  const candidates = m < tm ? [ty + 1, ty] : [ty, ty + 1];
  const wd = weekday != null ? WEEKDAYS[String(weekday).toLowerCase().slice(0, 3)] : undefined;
  for (const y of candidates) {
    const iso = `${y}-${pad(m)}-${pad(d)}`;
    if (wd === undefined) return iso;
    if (new Date(`${iso}T12:00:00Z`).getUTCDay() === wd) return iso;
  }
  return wd === undefined ? null : `${candidates[0]}-${pad(m)}-${pad(d)}`;
}

/** "kl 19.30" / "19:30" → "19:30" */
export function parseTime(s) {
  const m = String(s ?? '').match(/(\d{1,2})[:.](\d{2})/);
  if (!m) return undefined;
  const h = Number(m[1]);
  if (h > 23) return undefined;
  return `${pad(h)}:${m[2]}`;
}
