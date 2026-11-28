const google = [
  ['da', 'DK', 'Færøerne OR færøsk'],
  ['no', 'NO', 'Færøyene OR Færøyane OR færøysk'],
  ['sv', 'SE', 'Färöarna OR färöisk'],
  ['en', 'GB', '"Faroe Islands" OR Faroese'],
  ['fi', 'FI', 'Färsaaret OR Färsaarten OR Färsaarilla'],
  ['de', 'DE', 'Färöer OR Färöer-Inseln'],
  ['is', 'IS', 'Færeyjar OR Færeyjum OR Føroyar'],
].map(([language, country, query]) => ({
  name: 'Google News ' + country,
  url: 'https://news.google.com/rss/search?' + new URLSearchParams({
    q: '(' + query + ') when:30d', hl: language + '-' + country, gl: country, ceid: country + ':' + language,
  }),
  group: language === 'en' ? 'international' : 'nordic',
  type: 'google',
}));

const independent = [
  ...[
    ['Færøyene OR Færøyane', 'nb-NO'],
    ['Färöarna', 'sv-SE'],
    ['Färsaaret OR Färsaarten', 'fi-FI'],
    ['Färöer OR Färöer-Inseln', 'de-DE'],
  ].map(([q, setmkt]) => ({
    name: 'Bing News ' + setmkt.slice(-2),
    url: 'https://www.bing.com/news/search?' + new URLSearchParams({q, setmkt, format: 'rss'}),
    group: 'nordic',
    type: 'bing',
  })),
  { name: 'Bing News DK', url: 'https://www.bing.com/news/search?q=F%C3%A6r%C3%B8erne&format=rss&setmkt=da-DK', group: 'nordic', type: 'bing' },
  { name: 'Bing News UK', url: 'https://www.bing.com/news/search?q=%22Faroe+Islands%22&format=rss&setmkt=en-GB', group: 'international', type: 'bing' },
  { name: 'The Guardian', url: 'https://www.theguardian.com/world/faroe-islands/rss', group: 'international' },
  { name: 'BBC News', url: 'https://www.bbc.co.uk/news/world/europe/rss.xml', group: 'international', match: true },
  { name: 'SVT Nyheter', url: 'https://www.svt.se/nyheter/rss.xml', group: 'nordic', match: true },
];
const sources = [...independent, ...google];
const faroes = /færøerne|færøsk|færøy|färö|färsaar|faroe|færey|føroy/i;
const localOutlet = /^(kvf(?:\.fo)?|kringvarp føroya|portal\.fo|in\.fo|in\.fo - sosialurin|dimma\.fo|vp\.fo|roysni\.fo|nordlysid\.fo|norðlýsið|jn\.fo)$/i;
const entities = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };
const decode = value => value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
  .replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (match, key) => {
    if (!key.startsWith('#')) return entities[key] ?? match;
    const point = key[1].toLowerCase() === 'x' ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return point <= 0x10ffff ? String.fromCodePoint(point) : match;
  });
const field = (xml, tag) => decode(xml.match(new RegExp('<' + tag + '(?:\\s[^>]*)?>([\\s\\S]*?)</' + tag + '>', 'i'))?.[1]?.trim() ?? '');
const interval = 300_000;
let latest;
let lastAttempt = 0;
let inFlight;

async function readFeed(feed) {
  const response = await fetch(feed.url, { signal: AbortSignal.timeout(4500) });
  if (!response.ok) throw new Error('RSS ' + response.status);
  const xml = await response.text();
  if (!/<rss\b/i.test(xml)) throw new Error('Ugyldigt RSS-svar');
  return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].flatMap(([, item]) => {
    const rawTitle = field(item, 'title');
    const source = feed.type === 'google' ? field(item, 'source') :
      feed.type === 'bing' ? field(item, 'News:Source').replace(/ on MSN$/i, '') : feed.name;
    if (!rawTitle || !source || localOutlet.test(source)) return [];
    const suffix = ' - ' + source;
    const title = rawTitle.endsWith(suffix) ? rawTitle.slice(0, -suffix.length) : rawTitle;
    const description = feed.type === 'google' ? '' :
      field(item, 'description').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 400);
    if ((feed.match || feed.type === 'bing') && !faroes.test(title + ' ' + description)) return [];
    const publisherUrl = feed.type === 'google'
      ? decode(item.match(/<source\b[^>]*\burl=["']([^"']+)["']/i)?.[1] ?? '')
      : '';
    let url = URL.parse(field(item, 'link'));
    if (feed.type === 'bing' && url?.hostname === 'www.bing.com') url = URL.parse(url.searchParams.get('url') ?? '');
    const published = Date.parse(field(item, 'pubDate'));
    if (!url || url.protocol !== 'https:' || url.username || url.password || !Number.isFinite(published)) return [];
    if (feed.type === 'bing' && published < Date.now() - 60 * 86_400_000) return [];
    return [{ title, source, url: url.href, published, group: feed.group, description, publisherUrl }];
  });
}

async function collect(feeds) {
  const results = await Promise.allSettled(feeds.map(readFeed));
  return results.flatMap((result, index) => {
    if (result.status === 'fulfilled') return [{ articles: result.value, feed: feeds[index].name }];
    console.warn('RSS feed failed', feeds[index].name, result.reason?.name, result.reason?.message);
    return [];
  });
}

function merge(articles) {
  const seen = new Set();
  return articles.sort((a, b) => b.published - a.published).filter(article => {
    const key = (article.title + '|' + article.source).normalize('NFKC').toLowerCase().replace(/[\p{P}\s]/gu, '');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 250);
}

async function readSnapshot(db) {
  if (!db) return;
  try {
    const row = await db.prepare('SELECT payload FROM news_snapshot WHERE id = 1').first();
    return row ? JSON.parse(row.payload) : undefined;
  } catch (error) {
    console.error('Could not read news snapshot', error.message);
  }
}

async function writeSnapshot(db, data) {
  if (!db) return;
  try {
    await db.prepare(`INSERT INTO news_snapshot (id, checked_at, payload) VALUES (1, ?, ?)
      ON CONFLICT(id) DO UPDATE SET checked_at = excluded.checked_at, payload = excluded.payload
      WHERE excluded.checked_at >= news_snapshot.checked_at`)
      .bind(data.checkedAt, JSON.stringify(data)).run();
  } catch (error) {
    console.error('Could not save news snapshot', error.message);
  }
}

async function refresh(db) {
  latest ??= await readSnapshot(db);
  if (latest?.totalFeeds === sources.length && Date.now() - latest.checkedAt < interval) return { ...latest, stale: false };
  lastAttempt = Date.now();
  // Each group stays under the Worker limit for simultaneous outgoing requests.
  const feeds = [];
  for (let index = 0; index < sources.length; index += 5) {
    feeds.push(...await collect(sources.slice(index, index + 5)));
  }
  const articles = feeds.flatMap(result => result.articles);
  if (!articles.length) return latest ? { ...latest, stale: true } : null;
  const data = {
    articles: merge([...articles, ...(latest?.articles ?? [])]),
    checkedAt: Date.now(),
    feeds: feeds.length,
    totalFeeds: sources.length,
    activeFeeds: feeds.filter(result => result.articles.length).map(result => result.feed),
  };
  await writeSnapshot(db, data);
  latest = data;
  return { ...data, stale: false };
}

export async function news(db) {
  let data = latest;
  if (data?.totalFeeds !== sources.length || Date.now() - data.checkedAt >= interval) {
    if (inFlight || Date.now() - lastAttempt >= 60_000) {
      inFlight ??= refresh(db).finally(() => { inFlight = undefined; });
      data = await inFlight;
    } else if (data) {
      data = { ...data, stale: true };
    }
  } else {
    data = { ...data, stale: false };
  }
  return Response.json(data ?? { error: 'Nyhedsfeeds er midlertidigt utilgængelige.' }, {
    status: data ? 200 : 503,
    headers: { 'cache-control': 'no-store' },
  });
}
