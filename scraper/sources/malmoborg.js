import { getJson, cheerio, listing, isMalmo, clean, num } from '../lib.js';

// OBS: www.malmoborg.se ger WAF-403, använd värden utan www.
const URL = 'https://malmoborg.se/lediga-lagenheter/';
const API = 'https://malmoborg.se/wp-json/wp/v2';
const CATEGORY_SLUG = 'lediga-lagenheter';
const OTHER = /\b(Lund|Lomma|Burlöv|Arlöv|Vellinge|Staffanstorp|Svedala|Trelleborg)\b/i;

const text = (html) => {
  // Inläggen är byggda med Divi: ta bort [et_pb_...]-kortkoder, dela på block/radbrytningar.
  const $ = cheerio.load(String(html || '').replace(/\[\/?et_pb[^\]]*\]/g, ' '));
  $('br').replaceWith('\n');
  $('p, div, li, h1, h2, h3, h4, h5, h6').each((_, e) => { $(e).append('\n'); });
  return $.root().text().split('\n').map(clean).filter(Boolean);
};

export default {
  id: 'malmoborg',
  name: 'Förvaltnings AB Malmöborg',
  url: URL,
  async fetch() {
    const cats = await getJson(`${API}/categories?slug=${CATEGORY_SLUG}`);
    const catId = cats?.[0]?.id;
    if (!catId) throw new Error('Malmöborg: hittade inte kategorin lediga-lagenheter');
    const posts = await getJson(`${API}/posts?categories=${catId}&per_page=50&_embed=wp:featuredmedia`);
    if (!Array.isArray(posts)) throw new Error('Malmöborg: oväntat svar från WP REST');

    return posts.map((p) => {
      const title = clean(cheerio.load(p.title?.rendered || '').text());
      const lines = text(p.content?.rendered);
      const field = (label) => {
        const re = new RegExp(`^${label}\\s*:\\s*(.*)$`, 'i');
        for (const l of lines) { const m = l.match(re); if (m && clean(m[1])) return clean(m[1]); }
        return null;
      };
      // Adress: "Hyllie Stations väg 23" / "Per Wickenbergsgatan 2 i Malmö."
      let address = field('Adress')?.replace(/\s+i\s+Malm[öo]\.?$/i, '').replace(/\.$/, '') || null;
      const lgh = title.match(/lgh\.?\s*(\d{3,4})/i)?.[1];
      if (!address) address = clean(title.replace(/^\d+\s*rum[^,]*,\s*/i, '').replace(/,?\s*(lgh|Malmö).*$/i, ''));
      const rentRaw = field('Hyra');
      // Egen tolkning: "6 287kr" (utan mellanslag före kr) klarar inte lib.num.
      const rentM = rentRaw?.match(/\d{1,3}(?:[\s ]\d{3})+(?:,\d+)?|\d+(?:,\d+)?/);
      const rent = rentM ? num(rentM[0].replace(/[\s ]/g, '')) : null;
      const moveIn = field('Inflytt')?.replace(/\s*\(.*$/, '').replace(/\.$/, '');
      const area = /hyllie/i.test(`${address} ${title}`) ? 'Hyllie' : null;
      const rooms = title.match(/(\d+)\s*rum/i)?.[1] ?? lines.join(' ').match(/(\d+)\s*rum/i)?.[1];
      return listing('malmoborg', {
        id: p.id,
        title,
        address: lgh ? `${address}, lgh ${lgh}` : address,
        area,
        // Malmöborg förvaltar i Malmö; titlarna slutar normalt på "Malmö".
        city: isMalmo(title, address) || !OTHER.test(title) ? 'Malmö' : title.match(OTHER)[0],
        rooms,
        size: field('Area'),
        rent: rent == null ? null : Math.round(rent),
        floor: field('Våning'),
        moveIn,
        url: p.link,
        image: p._embedded?.['wp:featuredmedia']?.[0]?.source_url || null,
      });
    });
  },
};
