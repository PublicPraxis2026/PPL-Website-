// "Today" for session dates, as a calendar date in the site's time zone. Shared by the build
// (sessions.ts) and the browser (session-dates.ts) so both agree on which dates have passed,
// whatever the time zone of the build machine or the visitor.
export const siteTimeZone = 'Europe/London';

const londonDate = new Intl.DateTimeFormat('en-CA', { timeZone: siteTimeZone, year: 'numeric', month: '2-digit', day: '2-digit' });

/** `YYYY-MM-DD` of `now` in Europe/London. */
export function siteToday(now: Date = new Date()): string {
  const parts = Object.fromEntries(londonDate.formatToParts(now).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}
