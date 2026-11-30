// Keeps the calendar day of session dates exactly as written in front matter.
//
// The YAML parser turns an unquoted timestamp such as `2027-01-12T00:30:00+01:00` (as a CMS date
// picker may write it) into a UTC instant, here 11 January 23:30, and the offset is lost. This
// loader wrapper sees the raw file next to the parsed front matter, finds each timestamp as written
// and, for every `sessions[].date` the parser produced, substitutes the written day ("2027-01-12")
// before the schema runs. The schema then stores it as UTC midnight of that day.
//
// It hooks the loader context's `entryTypes` (the per-extension front-matter parsers the glob
// loader calls with the file contents). If a future Astro drops that hook, dates are passed
// through unchanged and the schema rejects any timestamp that is not UTC midnight, so a wrong day
// fails the build instead of being shown.
import type { Loader, LoaderContext } from 'astro/loaders';

// The YAML 1.1 timestamp form the front-matter parser (js-yaml) accepts.
const timestampPattern =
  /(\d{4})-(\d{1,2})-(\d{1,2})(?:(?:[Tt]|[ \t]+)(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d*))?(?:[ \t]*(Z|([-+])(\d{1,2})(?::?(\d{2}))?))?)?/g;

const pad = (value: string | number, length = 2) => String(value).padStart(length, '0');

/** Map of parsed instant (ms) to the calendar day written in the source, e.g. "2027-01-12". */
export function writtenDays(source: string): Map<number, string> {
  const days = new Map<number, string>();
  for (const match of source.matchAll(timestampPattern)) {
    const [, year, month, day, hour, minute, second, fraction, , sign, tzHour, tzMinute] = match;
    const ms = fraction ? Number(fraction.slice(0, 3).padEnd(3, '0')) : 0;
    let time = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour ?? 0), Number(minute ?? 0), Number(second ?? 0), ms);
    if (sign) time -= (sign === '-' ? -1 : 1) * (Number(tzHour) * 60 + Number(tzMinute ?? 0)) * 60_000;
    const written = `${year}-${pad(month!)}-${pad(day!)}`;
    const existing = days.get(time);
    // Two different written days for one instant cannot be told apart; leave it to the schema to reject.
    days.set(time, existing === undefined || existing === written ? written : '');
  }
  return days;
}

function restoreSessionDays(data: Record<string, unknown>, source: string): Record<string, unknown> {
  if (!Array.isArray(data.sessions) || !data.sessions.some((s) => s?.date instanceof Date)) return data;
  const days = writtenDays(source);
  return {
    ...data,
    sessions: data.sessions.map((session) => {
      if (!(session?.date instanceof Date)) return session;
      const written = days.get(session.date.getTime());
      return written ? { ...session, date: written } : session;
    }),
  };
}

interface EntryType {
  getEntryInfo(params: { fileUrl: URL; contents: string }): unknown;
}

type EntryInfo = { data: Record<string, unknown> };

const isEntryInfo = (value: unknown): value is EntryInfo =>
  typeof value === 'object' && value !== null && typeof (value as EntryInfo).data === 'object' && (value as EntryInfo).data !== null;

/** Wraps a file loader (e.g. `glob()`) so session dates keep the day written in the file. */
export function preserveWrittenSessionDays(loader: Loader): Loader {
  return {
    ...loader,
    load: (context) => {
      const { entryTypes } = context as LoaderContext & { entryTypes?: Map<string, EntryType> };
      if (!(entryTypes instanceof Map)) return loader.load(context);
      const wrapped = new Map<string, EntryType>();
      for (const [extension, entryType] of entryTypes) {
        wrapped.set(
          extension,
          Object.assign(Object.create(entryType) as EntryType, {
            async getEntryInfo(params: { fileUrl: URL; contents: string }) {
              const info = await entryType.getEntryInfo(params);
              return isEntryInfo(info) ? { ...info, data: restoreSessionDays(info.data, params.contents) } : info;
            },
          }),
        );
      }
      return loader.load({ ...context, entryTypes: wrapped } as LoaderContext);
    },
  };
}
