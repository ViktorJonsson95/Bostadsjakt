// Gemensamma hjälpfunktioner för alla hämtare.
import * as cheerio from 'cheerio';

export const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** fetch med webbläsarlika headers, timeout och ett omförsök. */
export async function get(url, { headers = {}, method = 'GET', body, retries = 1, timeout = 30000 } = {}) {
  let lastErr;
  for (let i = 0; i <= retries; i++) {
    try {
      const res = await fetch(url, {
        method,
        body,
        redirect: 'follow',
        signal: AbortSignal.timeout(timeout),
        headers: {
          'User-Agent': UA,
          Accept: 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
          'Accept-Language': 'sv-SE,sv;q=0.9,en;q=0.8',
          ...headers,
        },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status} för ${url}`);
      return res;
    } catch (e) {
      lastErr = e;
      if (i < retries) await sleep(1500 + Math.random() * 1500);
    }
  }
  throw lastErr;
}

export const getText = async (url, opts) => (await get(url, opts)).text();
export const getJson = async (url, opts) => (await get(url, opts)).json();
export const getHtml = async (url, opts) => cheerio.load(await getText(url, opts));
export { cheerio };

/** "12 345 kr/mån" -> 12345. Returnerar null om inget tal finns. */
export function num(v) {
  if (v == null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const m = String(v).replace(/ /g, ' ').replace(/(\d)\s+(?=\d{3}(?!\d))/g, '$1').match(/\d+(?:[.,]\d+)?/);
  return m ? Number(m[0].replace(',', '.')) : null;
}

export const clean = (s) => (s == null ? '' : String(s).replace(/\s+/g, ' ').trim());

/** Gör en relativ länk absolut. */
export const abs = (href, base) => {
  try { return new URL(href, base).href; } catch { return null; }
};

/** Datum till YYYY-MM-DD om det går, annars originaltexten (t.ex. "Omgående"). */
export function date(v) {
  const s = clean(v);
  if (!s) return null;
  const m = s.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  return s;
}

// Orter och stadsdelar inom Malmö kommun.
const MALMO = [
  'malmö', 'malmo', 'limhamn', 'bunkeflo', 'bunkeflostrand', 'oxie', 'tygelsjö', 'klagshamn', 'hyllie',
  'husie', 'fosie', 'kirseberg', 'rosengård', 'västra hamnen', 'möllevången', 'södervärn', 'sofielund',
  'seved', 'hermodsdal', 'lindängen', 'holma', 'kroksbäck', 'bellevue', 'slottsstaden', 'fridhem',
  'rörsjöstaden', 'davidshall', 'lugnet', 'värnhem', 'östra hamnen', 'gamla staden',
  'triangeln', 'nydala', 'augustenborg', 'kulladal', 'hindby', 'jägersro', 'segevång', 'kastanjegården',
  'södra innerstaden', 'västra innerstaden', 'innerstaden', 'nyhamnen', 'sibbarp', 'mellanhedsparken',
  'annelund', 'sorgenfri', 'dammfri', 'ribersborg', 'hyllievång', 'fortuna', 'elinelund', 'gyllebo',
  'videdal', 'toftanäs', 'almhög', 'heleneholm', 'professorsstaden', 'bulltofta', 'lorensborg', 'mellanheden', 'sege park', 'kirsebergsstaden', 'johanneslust', 'kryddgården', 'gamla väster',
];
const NOT_MALMO = ['arlöv', 'burlöv', 'åkarp', 'staffanstorp', 'lomma', 'bjärred', 'vellinge', 'svedala', 'hjärup', 'lund'];

/** Grov kontroll om en text (ort, adress, område) ligger i Malmö kommun. */
export function isMalmo(...parts) {
  const t = parts.filter(Boolean).join(' ').toLowerCase();
  if (!t) return false;
  // Hela ord (\b fungerar inte med å, ä, ö).
  const has = (w) => new RegExp(`(^|[^a-zåäöé])${w}($|[^a-zåäöé])`).test(t);
  if (NOT_MALMO.some(has) && !has('malmö') && !has('malmo')) return false;
  return MALMO.some(has);
}

/**
 * Normalisera en annons till appens gemensamma format.
 * Varje hämtare returnerar en lista av sådana objekt.
 */
export function listing(source, o) {
  const id = clean(o.id || o.url);
  return {
    id: `${source}:${id}`,
    source,
    address: clean(o.address) || null,
    area: clean(o.area) || null, // stadsdel/område
    city: clean(o.city) || 'Malmö',
    rooms: num(o.rooms),
    size: num(o.size), // m²
    rent: num(o.rent), // kr/mån
    floor: o.floor == null ? null : clean(o.floor) || null,
    moveIn: date(o.moveIn),
    deadline: date(o.deadline), // sista ansökningsdag
    kind: o.kind || 'lägenhet', // lägenhet | student | senior | ungdom
    title: clean(o.title) || null,
    url: o.url || null,
    image: o.image || null,
    lat: o.lat ?? null,
    lng: o.lng ?? null,
  };
}
