// Hides sessions whose date has passed since the last build (§5). Progressive enhancement:
// without JS the build-time list is shown unchanged. "Today" is the Europe/London date, the same
// rule the build uses (site-today.ts).
//
// Markup contract: a `[data-session-list]` container holds `[data-session-date="YYYY-MM-DD"]`
// items inside one list element, plus an optional `[data-session-empty]` message (initially
// `hidden` unless the build already found no sessions).
//
// Count-dependent wording: an element with `data-session-singular` and `data-session-plural`
// inside the container, or anywhere with `data-session-count-for="<container id>"`, gets the
// plural text while more than one session remains and the singular text otherwise.
import { siteToday } from './site-today';

const today = siteToday();

function updateLabels(container: HTMLElement, remaining: number) {
  const labels = [
    ...container.querySelectorAll<HTMLElement>('[data-session-singular][data-session-plural]'),
    ...(container.id
      ? document.querySelectorAll<HTMLElement>(`[data-session-count-for="${CSS.escape(container.id)}"]`)
      : []),
  ];
  for (const label of labels) {
    const text = remaining > 1 ? label.dataset.sessionPlural : label.dataset.sessionSingular;
    if (text !== undefined && label.textContent !== text) label.textContent = text;
  }
}

for (const container of document.querySelectorAll<HTMLElement>('[data-session-list]')) {
  const items = [...container.querySelectorAll<HTMLElement>('[data-session-date]')];
  if (items.length === 0) continue;
  let remaining = 0;
  for (const item of items) {
    if ((item.dataset.sessionDate ?? '') < today) item.hidden = true;
    else remaining += 1;
  }
  updateLabels(container, remaining);
  if (remaining === 0) {
    const list = items[0]?.parentElement;
    if (list) list.hidden = true;
    const empty = container.querySelector<HTMLElement>('[data-session-empty]');
    if (empty) empty.hidden = false;
  }
}
