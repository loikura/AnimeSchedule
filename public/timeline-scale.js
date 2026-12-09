// The segmented linear day scale and three-hour divisions adapt Timeline Storyteller.
// Copyright (c) Microsoft Corporation. MIT, see TIMELINE-STORYTELLER-MIT.txt.
// https://github.com/microsoft/timelinestoryteller/blob/da086a02b884230cc86d9fd1702f63b7093237be/src/configurableTL.js

const hour = 3600;
export const day = 24 * hour;

export function chronologicalDay(start, entries) {
  const eventCounts = new Map();
  for (const { airingAt } of entries) {
    if (airingAt >= start && airingAt < start + day) {
      eventCounts.set(airingAt, (eventCounts.get(airingAt) || 0) + 1);
    }
  }
  return {
    ticks: Array.from({ length: 9 }, (_, index) => ({ hour: index * 3, position: index * 12.5 })),
    points: [...eventCounts].sort(([a], [b]) => a - b).map(([airingAt, count]) => ({
      airingAt, count, position: (airingAt - start) * 100 / day,
    })),
  };
}

export function bindTimelineWheel(scroll) {
  let idle;
  function onWheel(event) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || !event.deltaY ||
      Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
    const unit = event.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16
      : event.deltaMode === WheelEvent.DOM_DELTA_PAGE ? scroll.clientWidth : 1;
    const max = scroll.scrollWidth - scroll.clientWidth;
    const next = Math.min(max, Math.max(0, scroll.scrollLeft + event.deltaY * unit * 2.2));
    if (Math.abs(next - scroll.scrollLeft) < 1) return;

    event.preventDefault();
    scroll.dataset.wheeling = '';
    scroll.scrollLeft = next;
    clearTimeout(idle);
    idle = setTimeout(() => { delete scroll.dataset.wheeling; }, 160);
  }
  scroll.addEventListener('wheel', onWheel, { passive: false });
  return () => {
    scroll.removeEventListener('wheel', onWheel);
    clearTimeout(idle);
    delete scroll.dataset.wheeling;
  };
}
