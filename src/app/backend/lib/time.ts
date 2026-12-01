// Vercel functions run in UTC. Server-generated text (booking messages,
// reminders) and the booking heatmap use the organization's timezone instead.
export const APP_TIMEZONE = process.env.APP_TIMEZONE || 'Asia/Kolkata';

export const fmtTime = (d: Date | string | number) =>
  new Date(d).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: APP_TIMEZONE });

export const fmtDay = (d: Date | string | number) =>
  new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: APP_TIMEZONE });

const partsFmt = new Intl.DateTimeFormat('en-US', {
  timeZone: APP_TIMEZONE, weekday: 'short', hour: 'numeric', minute: 'numeric', hourCycle: 'h23',
});
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Weekday (Mon = 0), hour and minute of a date in APP_TIMEZONE. */
export function zonedParts(d: Date) {
  const p = Object.fromEntries(partsFmt.formatToParts(d).map((x) => [x.type, x.value]));
  return { day: WEEKDAYS.indexOf(p.weekday), hour: Number(p.hour), minute: Number(p.minute) };
}
