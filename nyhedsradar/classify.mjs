export const countries = {
  DK: 'Danmark', NO: 'Norge', SE: 'Sverige', FI: 'Finland', GB: 'Storbritannien (bl.a. England)',
  DE: 'Tyskland', IS: 'Island', FO: 'Færøerne', GL: 'Grønland', US: 'USA', CA: 'Canada',
  FR: 'Frankrig', NL: 'Nederlandene', IE: 'Irland', PL: 'Polen', ES: 'Spanien',
  IT: 'Italien', AU: 'Australien', NZ: 'New Zealand', unknown: 'Ukendt udgiverland',
};
export const topics = {
  sport: 'Sport', politics: 'Politik', business: 'Erhverv og økonomi', nature: 'Natur og miljø',
  culture: 'Kultur', travel: 'Rejser og turisme', other: 'Andet',
};
export const tones = { positive: 'Positiv', neutral: 'Neutral eller uklar', negative: 'Negativ' };

const publishers = [
  ['DK', /^(dr(?: nyheder)?|tv\s?2(?: nyhederne)?|politiken|berlingske|jyllands-posten|ritzau|altinget\.dk|lex\.dk|bold\.dk)$/i],
  ['NO', /^(nrk|aftenposten|vg|dagbladet|norsk telegrambyrå|nettavisen|tv\s?2 norge)$/i],
  ['SE', /^(svt nyheter|sveriges radio|aftonbladet|expressen|dagens nyheter|svenska dagbladet|affärsvärlden|fotbollsmagasinet offside)$/i],
  ['FI', /^(yle(?: uutiset)?|helsingin sanomat|iltalehti|il(?:ta)?-sanomat|hufvudstadsbladet)$/i],
  ['GB', /^(bbc(?: news| sport)?|the guardian|sky news|the telegraph|the times|the independent|daily mail|the scotsman|shetland news)$/i],
  ['DE', /^(deutsche welle|der spiegel|tagesschau|die zeit|zdf(?:heute)?|bild|kicker|sportschau)$/i],
  ['IS', /^(rúv|morgunblaðið|visir|vísir|iceland review)$/i],
  ['US', /^(washington examiner|associated press|espn|the new york times|the washington post|cnn)$/i],
  ['IE', /^(the irish times|rté|the fishing daily)$/i],
];
const genericDomains = new Set(['com', 'org', 'net', 'edu', 'io', 'tv', 'me', 'ly', 'co']);

function countryOf(article) {
  const knownPublisher = publishers.find(([, pattern]) => pattern.test(article.source.trim()));
  if (knownPublisher) return knownPublisher[0];
  const host = URL.parse(article.publisherUrl || article.url)?.hostname.toLowerCase();
  if (!host || /(^|\.)(google\.com|bing\.com|msn\.com)$/.test(host)) return 'unknown';
  const suffix = host.split('.').at(-1);
  if (countries[suffix.toUpperCase()] && !genericDomains.has(suffix)) return suffix.toUpperCase();
  return 'unknown';
}

const keywords = [
  ['sport', /fodbold|fotball|fotboll|jalkapallo|fußball|fussball|football|soccer|handball|håndbold|håndball|handboll|käsipallo|landshold|landslag|landskamp|uefa|fifa|champions league|nations league|world cup|vm-kval|em-kval|qualifier|goalkeeper|landskader/iu],
  ['politics', /politik|politic|parlament|parliament|folketin|folketing|storting|riksdag|bundestag|eduskun|government|regering|regierung|regering|minister|oikeusminister|rigsfællesskab|rigsfellesskap|selvstyre|geopolit|diplomat|election|valgkamp|wahlkampf|vaalit|suveræn|sovereignty|nato|fiskeriaftal|fisheries agreement/iu],
  ['business', /erhverv|næringsliv|näringsliv|økonomi|ekonomi|econom|wirtschaft|talous|virksomhed|invest|business|industry|selskab|företag|yritys|export|eksport|handel|trade|fiskeri|fisheries|fish farm|salmon farm|lakseopdræt|laxodling/iu],
  ['nature', /klima|climate|miljø|miljö|environment|umwelt|ympäristö|wildlife|biodivers|naturbeskyt|naturskydd|sea level|storm|whale|hval|valjakt|valas|overfishing|overfisk|überfisch/iu],
  ['culture', /kultur|culture|festival|koncert|konsert|concert|konzert|museu|museum|film|musi[ckk]|musiikki|musik|teater|theatre|kirjallisu|kor synger|koret|kunst|exhibition|udstilling|ausstellung/iu],
  ['travel', /turism|touris|turist|matkail|reise|rejse|travel|reizen|ferien|scenic|destination|cruise|vandretur|hiking|lufthavn|airport|luftfart/iu],
];
const positive = /(?:\bwin(?:s|ning)?\b|\bvandt\b|\bvann\b|\bvinner\b|\bvinder\b|\bsucces\b|\bsuccess\b|\bsuksess\b|sejr|seier|seger|gewinn|erfolg|voitto|praises?|roser|roses for|hyldes|hædres|beröms|gelobt|menestys|onnistui|historisk sejr|record high)/iu;
const negative = /(?:kritik|critici[sz]|kritisiert|kritisoi|kriisi|kris[ei]|crisis|scandal|skandal|anklag|accus|vorwurf|uhka|trussel|hot mot|threat|bedroh|\btaber\b|\btapte\b|\btappade\b|\bförlorar\b|\bhävisi\b|\bverliert\b|\bloses?\b|nederlag|defeat|tappio|controvers|umstritten|boycott|boykot|protest|condemn|fordøm)/iu;
const sportsResult = /sejr|seier|seger|nederlag|voitto|tappio|\bwin(?:s|ning)?\b|\b(?:vandt|vann|vinner|vinder|taber|tapte|förlorar|hävisi|verliert|loses?)\b|defeat/iu;

const faroeSubject = /^(?:the )?(?:faroe islands|færøerne|færøyene|færøyane|färöarna|färsaaret|die färöer|färöer)\s+/iu;
const faroeWin = /^(?:wins?|beat(?:s)?|defeats?|vinder|vandt|vinner|vant|vann|besejrer|besegrar|voittaa|voitti|gewinnt|gewinnen|sieg(?:t|en))\b/iu;
const faroeLoss = /^(?:loses?|lost|taber|tabte|taper|tapte|förlorar|förlorade|häviää|hävisi|verliert|verlieren|unterliegt)\b/iu;

export function classify(article) {
  const topic = keywords.find(([, pattern]) => pattern.test(article.title))?.[0] ??
    keywords.find(([, pattern]) => pattern.test(article.description ?? ''))?.[0] ?? 'other';
  // Ordered sports headlines can describe a win for the other side.
  const subject = faroeSubject.exec(article.title.trim());
  const verb = subject ? article.title.trim().slice(subject[0].length) : '';
  const resultTone = faroeWin.test(verb) ? 'positive' : faroeLoss.test(verb) ? 'negative' : null;
  const headline = article.title.replace(new RegExp(sportsResult.source, 'giu'), '');
  const hasPositive = positive.test(headline);
  const hasNegative = negative.test(headline);
  const tone = resultTone ?? (hasPositive === hasNegative ? 'neutral' : hasPositive ? 'positive' : 'negative');
  return { ...article, country: countryOf(article), topic, tone };
}

const monthKey = new Intl.DateTimeFormat('sv-SE', { year: 'numeric', month: '2-digit', timeZone: 'Europe/Copenhagen' });
export const months = [
  'Januar', 'Februar', 'Marts', 'April', 'Maj', 'Juni',
  'Juli', 'August', 'September', 'Oktober', 'November', 'December',
].map((label, index) => [String(index + 1).padStart(2, '0'), label]);

export function publicationYears(articles, now = Date.now(), selectedYear = '') {
  const thisYear = Number(monthKey.format(now).slice(0, 4));
  const years = new Set(Array.from({ length: 5 }, (_, offset) => String(thisYear - offset)));
  for (const article of articles) years.add(monthKey.format(article.published).slice(0, 4));
  if (selectedYear) years.add(selectedYear);
  return [...years].sort((a, b) => Number(b) - Number(a));
}

export function filterArticles(articles, filters) {
  const term = filters.query.trim().toLocaleLowerCase('da');
  return articles.filter(article => {
    if (filters.year || filters.month) {
      const [year, month] = monthKey.format(article.published).split('-');
      if ((filters.year && year !== filters.year) || (filters.month && month !== filters.month)) return false;
    }
    return (

    (!filters.country || article.country === filters.country) &&
    (!filters.topic || article.topic === filters.topic) &&
    (!filters.tone || article.tone === filters.tone) &&
    (article.title + ' ' + article.source).toLocaleLowerCase('da').includes(term));
  });
}
