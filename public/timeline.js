import { api } from './site.js';
import { bindTimelineWheel, chronologicalDay, day } from './timeline-scale.js';

const scroll = document.querySelector('#timeline-scroll');
const days = document.querySelector('#timeline-days');
const back = document.querySelector('#timeline-back');
const forward = document.querySelector('#timeline-forward');
const jump = document.querySelector('#timeline-jump');
const status = document.querySelector('#timeline-status');
const range = document.querySelector('#timeline-range');
const form = document.querySelector('#timeline-search');
const keyword = document.querySelector('#timeline-keyword');
const matches = document.querySelector('#timeline-matches');
const searchStatus = document.querySelector('#timeline-search-status');
const results = document.querySelector('#timeline-results');
const reset = document.querySelector('#timeline-reset');
const more = document.querySelector('#timeline-more');
const zone = { timeZone: 'Asia/Shanghai' };
const date = new Intl.DateTimeFormat('zh-CN', { ...zone, month: 'numeric', day: 'numeric' });
const fullDate = new Intl.DateTimeFormat('zh-CN', { ...zone, year: 'numeric', month: 'numeric', day: 'numeric' });
const weekday = new Intl.DateTimeFormat('zh-CN', { ...zone, weekday: 'long' });
const clock = new Intl.DateTimeFormat('zh-CN', { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const offset = 8 * 3600;
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let week;
let weekLeft = 0;
let weekError = '';
let series;
let searchRequest;
let episodeRequest;

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showRail(start, entries) {
  const rail = element('div', 'timeline-rail');
  rail.setAttribute('role', 'group');
  rail.setAttribute('aria-label', '当天 24 小时的播出刻度');
  const track = element('div', 'timeline-track');
  const { ticks, points } = chronologicalDay(start, entries);
  for (const { hour, position } of ticks) {
    const tick = element('span', 'timeline-tick');
    tick.style.setProperty('--position', position + '%');
    if (hour % 6 === 0) {
      tick.append(element('span', '', String(hour).padStart(2, '0') + ':00'));
    }
    track.append(tick);
  }
  for (const { airingAt, count, position } of points) {
    const point = element('span', 'timeline-point');
    point.style.setProperty('--position', position + '%');
    const label = clock.format(airingAt * 1000) + ' · ' + count + ' 集';
    point.title = label;
    point.setAttribute('aria-label', label);
    point.setAttribute('role', 'img');
    if (count > 1) point.dataset.multiple = '';
    if (airingAt * 1000 <= Date.now()) point.dataset.aired = '';
    track.append(point);
  }
  rail.append(track);
  return rail;
}

function showDay(start, entries, index, weekView) {
  const stamp = start * 1000;
  const column = element('li', 'timeline-day');
  column.dataset.start = String(start);
  const heading = element('h2', 'timeline-date');
  const when = element('time', '', date.format(stamp));
  when.dateTime = new Date((start + offset) * 1000).toISOString().slice(0, 10);
  heading.append(when, element('span', '', weekView && index === 0 ? '今天' : weekday.format(stamp)));
  column.append(heading, showRail(start, entries));
  column.append(entries.length ? showEpisodes(entries, index === 0, weekView) : element('p', 'timeline-empty', '暂无已公布排期'));
  return column;
}

function showEpisodes(entries, firstDay, weekView) {
  const list = element('ol', 'timeline-episodes');
  for (const entry of entries) {
    const row = element('li', 'timeline-episode');
    const time = element('time', 'timeline-airtime', clock.format(entry.airingAt * 1000));
    time.dateTime = new Date(entry.airingAt * 1000).toISOString();
    const link = element('a', 'timeline-title');
    link.href = 'https://anilist.co/anime/' + entry.mediaId;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.draggable = false;
    const cover = element('span', 'timeline-cover');
    if (entry.cover) {
      const image = element('img', '');
      image.src = entry.cover;
      image.alt = '';
      image.loading = firstDay && list.children.length < 4 ? 'eager' : 'lazy';
      image.decoding = 'async';
      image.draggable = false;
      image.width = 220;
      image.height = 310;
      image.addEventListener('error', () => image.remove(), { once: true });
      cover.append(image);
    }
    const copy = element('span', 'timeline-name');
    const episode = `第 ${entry.episode} 集`;
    const timing = entry.airingAt * 1000 > Date.now() ? '待播' : '已播';
    copy.append(element('strong', '', entry.title), element('small', '', weekView ? episode : `${episode} · ${timing}`));
    link.append(cover, copy);
    row.append(time, link);
    list.append(row);
  }
  return list;
}

function updateControls() {
  back.disabled = scroll.scrollLeft < 1;
  forward.disabled = scroll.scrollLeft + scroll.clientWidth >= scroll.scrollWidth - 1;
}

function step(direction) {
  scroll.scrollBy({ left: direction * scroll.clientWidth * .9, behavior: reduced.matches ? 'instant' : 'smooth' });
}

back.addEventListener('click', () => step(-1));
forward.addEventListener('click', () => step(1));
jump.addEventListener('change', () => {
  const column = days.children[Number(jump.value)];
  if (column) scroll.scrollTo({ left: column.offsetLeft, behavior: reduced.matches ? 'instant' : 'smooth' });
  jump.value = '';
});
scroll.addEventListener('scroll', updateControls, { passive: true });
new ResizeObserver(updateControls).observe(scroll);

bindTimelineWheel(scroll);

let drag;
let suppressClick = false;
scroll.addEventListener('pointerdown', event => {
  if (event.pointerType !== 'mouse' || event.button !== 0) return;
  suppressClick = false;
  drag = { id: event.pointerId, start: event.clientX, left: scroll.scrollLeft };
});
scroll.addEventListener('pointermove', event => {
  if (drag?.id !== event.pointerId) return;
  const moved = event.clientX - drag.start;
  if (!suppressClick && Math.abs(moved) < 6) return;
  if (!suppressClick) {
    suppressClick = true;
    scroll.setPointerCapture(event.pointerId);
    scroll.dataset.dragging = '';
  }
  scroll.scrollLeft = drag.left - moved;
});
function endDrag() {
  drag = undefined;
  delete scroll.dataset.dragging;
}
scroll.addEventListener('pointerup', endDrag);
scroll.addEventListener('pointercancel', endDrag);
scroll.addEventListener('lostpointercapture', endDrag);
scroll.addEventListener('pointerleave', () => { if (!suppressClick) endDrag(); });
scroll.addEventListener('click', event => {
  if (!suppressClick || !event.detail) return;
  suppressClick = false;
  event.preventDefault();
  event.stopPropagation();
}, true);

function startOfDay(stamp) {
  return Math.floor((stamp + offset) / day) * day - offset;
}

function renderTimeline(entries, { from, to, append = false } = {}) {
  const weekView = from !== undefined;
  const byDate = new Map();
  if (weekView) {
    for (let start = from; start < to; start += day) byDate.set(start, []);
  }
  for (const entry of entries) {
    const start = startOfDay(entry.airingAt);
    if (!byDate.has(start)) byDate.set(start, []);
    byDate.get(start).push(entry);
  }
  if (!append) jump.length = 1;
  const lastDay = append ? days.lastElementChild : null;
  const columns = [];
  for (const [start, items] of byDate) {
    if (lastDay?.dataset.start === String(start)) {
      const list = lastDay.querySelector('.timeline-episodes');
      const existing = [...list.querySelectorAll('time')].map(time => ({ airingAt: Date.parse(time.dateTime) / 1000 }));
      lastDay.querySelector('.timeline-rail').replaceWith(showRail(start, [...existing, ...items]));
      list.append(...showEpisodes(items, false, false).children);
      continue;
    }
    const index = jump.length - 1;
    const label = weekView ? date.format(start * 1000) : fullDate.format(start * 1000);
    jump.add(new Option(`${label} ${weekday.format(start * 1000)}`, String(index)));
    columns.push(showDay(start, items, index, weekView));
  }
  if (append) days.append(...columns);
  else days.replaceChildren(...columns);
  scroll.hidden = days.childElementCount === 0;
  scroll.setAttribute('aria-label', weekView ? '未来七天播出刻度' : '单部番剧播出刻度');
  if (!append) scroll.scrollTo({ left: weekView ? weekLeft : 0, behavior: 'instant' });
  jump.disabled = scroll.hidden;
  updateControls();
}

function showWeek() {
  range.textContent = '未来七天番剧排期 · 北京时间';
  status.textContent = weekError || '正在读取播出排期…';
  more.hidden = true;
  if (!week || week.status === 'unavailable') {
    renderTimeline([]);
    return;
  }
  const { from, to, entries } = week;
  range.textContent = `${date.format(from * 1000)} – ${date.format((to - 1) * 1000)} · 北京时间`;
  status.textContent = week.status === 'stale' ? '暂时显示上次同步的排期。'
    : entries.length ? `${entries.length} 集待播 · 可滚轮横移或向左滑动` : '这一周暂无已公布的播出时间。';
  renderTimeline(entries, { from, to });
}

function renderMatches(items, message) {
  searchStatus.textContent = message;
  results.replaceChildren(...items.map(item => {
    const row = element('li', '');
    const button = element('button', 'outline', item.title);
    button.type = 'button';
    button.addEventListener('click', () => showSeries(item));
    row.append(button);
    return row;
  }));
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  const query = keyword.value.trim();
  if (!query) return;
  searchRequest?.abort();
  const controller = new AbortController();
  searchRequest = controller;
  const key = query.normalize('NFKC').toLowerCase();
  const local = new Map();
  for (const entry of week?.entries ?? []) {
    if (entry.title.normalize('NFKC').toLowerCase().includes(key)) local.set(entry.mediaId, entry);
  }
  reset.hidden = false;
  matches.hidden = false;
  renderMatches([...local.values()], local.size ? '本周匹配如下，正在搜索更多番剧…' : '正在搜索番剧…');
  try {
    const { results: found } = await api(`airing-timeline/search?q=${encodeURIComponent(query)}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    for (const item of found) local.set(item.mediaId, item);
    renderMatches([...local.values()], local.size ? '选择一部番剧查看单集排期。' : '没有找到匹配的番剧。');
  } catch (error) {
    if (!controller.signal.aborted) searchStatus.textContent = error.message;
  }
});

async function loadEpisodes(selection, page) {
  episodeRequest?.abort();
  const controller = new AbortController();
  episodeRequest = controller;
  status.textContent = '正在读取单集排期…';
  more.disabled = true;
  try {
    const result = await api(`airing-timeline/episodes?id=${selection.mediaId}&page=${page}`, { signal: controller.signal });
    if (controller.signal.aborted) return;
    selection.count += result.entries.length;
    selection.page = page;
    range.textContent = `${result.work.title} · 北京时间`;
    status.textContent = selection.count ? `已载入 ${selection.count} 集 · 可滚轮横移或向左滑动`
      : 'AniList 暂无这部番剧的单集播出时间。';
    renderTimeline(result.entries, { append: page > 1 });
    more.hidden = !result.more;
  } catch (error) {
    if (!controller.signal.aborted) {
      status.textContent = error.message;
      more.hidden = false;
      more.textContent = '重试读取排期';
    }
  } finally {
    if (!controller.signal.aborted) more.disabled = false;
  }
}

function showSeries(item) {
  searchRequest?.abort();
  if (!series) weekLeft = scroll.scrollLeft;
  matches.hidden = true;
  series = { mediaId: item.mediaId, page: 0, count: 0 };
  range.textContent = `${item.title} · 北京时间`;
  more.hidden = true;
  renderTimeline([]);
  reset.focus({ preventScroll: true });
  loadEpisodes(series, 1);
}

more.addEventListener('click', () => {
  more.textContent = '加载后续排期';
  loadEpisodes(series, series.page + 1);
});
reset.addEventListener('click', () => {
  searchRequest?.abort();
  episodeRequest?.abort();
  series = undefined;
  matches.hidden = true;
  reset.hidden = true;
  keyword.value = '';
  keyword.focus({ preventScroll: true });
  showWeek();
});

async function load() {
  try {
    week = await api('airing-timeline');
    if (week.status === 'unavailable') weekError = '暂时无法获取排期，请稍后刷新。';
  } catch (error) {
    weekError = error.message;
  }
  if (!series) showWeek();
}

load();
