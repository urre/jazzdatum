// iCalendar (.ics) for several concerts at once — the "add all favourites to
// my calendar" download. Times are floating local times (no Z), which calendar
// apps read as the viewer's zone: right for Swedish concerts.

export interface IcsEvent {
  uid: string;
  title: string;
  /** "YYYY-MM-DD" */
  date: string;
  /** "HH:MM"; concerts without a time default to 19:00 like the single-event button. */
  time?: string;
  location: string;
  description?: string;
  url?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

/** Local wall-clock "YYYYMMDDTHHMM00", plus 2 h for the end. */
function times(date: string, time = '19:00') {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d, hh || 19, mm || 0));
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  const f = (t: Date) =>
    `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`;
  return { start: f(start), end: f(end) };
}

export function buildIcs(events: IcsEvent[], calendarName = 'Jazzkonserter.se'): string {
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Jazzkonserter.se//SV', 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${esc(calendarName)}`];
  for (const e of events) {
    const { start, end } = times(e.date, e.time);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.uid}@jazzkonserter.se`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${start}`,
      `DTEND:${end}`,
      `SUMMARY:${esc(e.title)}`,
      `LOCATION:${esc(e.location)}`,
      ...(e.description ? [`DESCRIPTION:${esc(e.description)}`] : []),
      ...(e.url ? [`URL:${e.url}`] : []),
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

/** Hand the file to the browser (Safari/iOS opens it straight in Calendar). */
export function downloadIcs(ics: string, fileName: string) {
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
