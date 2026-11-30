// Session date rules shared by the training components (docs/implementation-plan.md §5):
// past sessions are filtered out at build, and session-dates.ts hides any that pass before the
// next rebuild. Dates are calendar dates parsed as UTC midnight by the courses schema.
import type { CollectionEntry } from 'astro:content';
import { siteToday } from './site-today';

type CourseData = CollectionEntry<'courses'>['data'];
export type Session = CourseData['sessions'][number];

/** Minimal course shape the session components need; a `courses` collection entry satisfies it. */
export interface CourseSummary {
  id: string;
  data: Pick<CourseData, 'pagePublished' | 'title' | 'shortTitle' | 'sessions' | 'order'>;
}

/** `YYYY-MM-DD` for a schema date. Also the `data-session-date` value read by session-dates.ts. */
export const isoDate = (date: Date): string => date.toISOString().slice(0, 10);

const dateFormat = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

/** e.g. "12 January 2027". */
export const formatSessionDate = (date: Date): string => dateFormat.format(date);

/** e.g. "12 January 2027 and 15 June 2027", for "Next Open Courses" lines. */
export const formatSessionDates = (sessions: readonly Session[]): string =>
  new Intl.ListFormat('en-GB', { type: 'conjunction' }).format(sessions.map((session) => formatSessionDate(session.date)));

/** Sessions on or after today in Europe/London (the same rule as session-dates.ts), earliest first. */
export function upcomingSessions(sessions: readonly Session[], today: Date = new Date()): Session[] {
  const todayIso = siteToday(today);
  return sessions.filter((session) => isoDate(session.date) >= todayIso).sort((a, b) => a.date.getTime() - b.date.getTime());
}

/** Next `limit` sessions across courses, by date and then course `order`. */
export function nextSessionsAcrossCourses(
  courses: readonly CourseSummary[],
  limit = 4,
  today: Date = new Date(),
): { course: CourseSummary; session: Session }[] {
  return courses
    .flatMap((course) => upcomingSessions(course.data.sessions, today).map((session) => ({ course, session })))
    .sort((a, b) => a.session.date.getTime() - b.session.date.getTime() || a.course.data.order - b.course.data.order)
    .slice(0, limit);
}

/** Course page URL (§1). The slug is validated against courseSlugs by the collection loader.
 * Link to it only when the entry has `pagePublished: true`; otherwise the page is not built. */
export const courseHref = (id: string): string => `/services/training/${id}/`;

/** Where "Booking opens soon" sends people until an Eventbrite URL is supplied (§5). */
export const registerInterestHref = '/contact/';

export const noSessionsText = 'New dates will be announced soon.';
