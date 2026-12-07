import { imagePath, queryAniList } from './ratings.mjs';
import { airingTitleIds, ratingTitle } from './rating-titles.mjs';

const day = 86_400;
const offset = 8 * 3600;
const cacheKey = 'airing:week';
const mediaFields = 'id idMal isAdult countryOfOrigin title { native english romaji } coverImage { extraLarge large }';
const query = `query ($page: Int!, $from: Int!, $to: Int!) {
  Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(airingAt_greater: $from, airingAt_lesser: $to, sort: [TIME, ID]) {
      id episode airingAt
      media { ${mediaFields} }
    }
  }
}`;
const searchQuery = `query ($keyword: String!, $ids: [Int], $aliases: Boolean!) {
  Page(perPage: 16) {
    direct: media(type: ANIME, search: $keyword, isAdult: false) { ${mediaFields} }
    translated: media(type: ANIME, id_in: $ids, isAdult: false) @include(if: $aliases) { ${mediaFields} }
  }
}`;
const seriesQuery = `query ($id: Int!, $page: Int!) {
  Page(perPage: 1) { media(type: ANIME, id: $id, isAdult: false) { ${mediaFields} } }
  episodes: Page(page: $page, perPage: 50) {
    pageInfo { hasNextPage }
    airingSchedules(mediaId: $id, sort: [TIME, ID]) { id episode airingAt }
  }
}`;

let cache;
let pending;
let retryAt = 0;

function displayMedia(media) {
  return { mediaId: media.id, title: ratingTitle(media) || '未命名番剧',
    cover: imagePath(media.coverImage?.extraLarge) ?? imagePath(media.coverImage?.large) };
}

export async function searchAiringTitles(keyword) {
  const ids = airingTitleIds(keyword, 16);
  const { direct, translated = [] } = await queryAniList(searchQuery, { keyword, ids, aliases: ids.length > 0 });
  const byId = new Map(translated.filter(item => item?.title).map(item => [item.id, item]));
  const matches = new Map();
  for (const media of [...ids.map(id => byId.get(id)), ...direct]) {
    if (media?.title) matches.set(media.id, displayMedia(media));
  }
  return [...matches.values()].slice(0, 16);
}

export async function animeEpisodeTimeline(mediaId, page) {
  const { Page: { media: [media] }, episodes: schedule } = await queryAniList(seriesQuery, { id: mediaId, page }, { fullResult: true });
  if (!media?.title) return null;
  const work = displayMedia(media);
  return { work, more: schedule.pageInfo.hasNextPage,
    entries: schedule.airingSchedules.map(entry => ({ ...entry, ...work })) };
}

async function refresh(db, from, to) {
  const entries = [];
  let more = true;
  for (let page = 1; more; page++) {
    const data = await queryAniList(query, { page, from: from - 1, to });
    for (const { id, episode, airingAt, media } of data.airingSchedules) {
      if (!media || media.isAdult || !media.title) continue;
      entries.push({ id, episode, airingAt, ...displayMedia(media) });
    }
    more = data.pageInfo.hasNextPage;
  }
  const snapshot = { from, to, checkedAt: Date.now(), coverSize: 'extraLarge', entries };
  await db.prepare('INSERT INTO ratings_source_cache (source, payload) VALUES (?, ?) ' +
    'ON CONFLICT(source) DO UPDATE SET payload = excluded.payload').bind(cacheKey, JSON.stringify(snapshot)).run();
  return snapshot;
}

export async function airingTimeline(db, now = Date.now()) {
  const since = Math.floor(now / 1000);
  const from = Math.floor((since + offset) / day) * day - offset;
  const to = from + 7 * day;
  if (cache === undefined) {
    const row = await db.prepare('SELECT payload FROM ratings_source_cache WHERE source = ?').bind(cacheKey).first();
    if (cache === undefined) cache = row ? JSON.parse(row.payload) : null;
  }

  const fresh = cache?.from === from && cache.coverSize === 'extraLarge' && now - cache.checkedAt < 15 * 60_000;
  if (!fresh && Date.now() >= retryAt && !pending) {
    pending = refresh(db, from, to).then(result => { cache = result; }).catch(error => {
      console.warn('Airing timeline sync failed:', error.message);
      retryAt = Date.now() + 60_000;
    }).finally(() => { pending = undefined; });
  }
  // Keep the last usable schedule visible while the refresh is in flight.
  if (!cache || cache.from !== from) await pending;
  const status = cache?.from === from && Date.now() >= retryAt ? 'ready' : cache?.to > since ? 'stale' : 'unavailable';
  return { from, to, checkedAt: cache?.checkedAt ?? null, status,
    entries: cache?.entries.filter(entry => entry.airingAt >= since && entry.airingAt < to) ?? [] };
}
