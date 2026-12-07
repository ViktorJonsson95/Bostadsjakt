import { getHtml, listing, isMalmo, abs, clean } from '../lib.js';

// Förvaltnings AB Stadsbostäder. Server-renderad WordPress-sida; annonserna ligger i
// .vacant-home-section som .home-section (ett per område, rubrik "Eriksfält - Malmö")
// med .home-block per lägenhet. Svarar 406 utan webbläsarlika headers.
// Markupen är verifierad mot en arkiverad version av sidan (Wayback, juli 2026).
const URL = 'https://www.stadsbostader.se/sok-boende/lediga-bostader/';
const HEADERS = { Accept: 'text/html,*/*;q=0.8' };

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const MONTHS_EN = { may: 4, oct: 9 };

/** "01 Sep 2026" / "1 oktober 2026" -> "2026-09-01", annars originaltexten. */
function svDate(s) {
  const t = clean(s);
  if (!t) return null;
  const iso = t.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  const m = t.toLowerCase().match(/(\d{1,2})\s+([a-zåäö]{3})[a-zåäö]*\.?\s+(\d{4})/);
  if (m) {
    let mi = MONTHS.indexOf(m[2]);
    if (mi < 0) mi = MONTHS_EN[m[2]] ?? -1;
    if (mi >= 0) return `${m[3]}-${String(mi + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  }
  return t;
}

export default {
  id: 'stadsbostader',
  name: 'Stadsbostäder',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL, { headers: HEADERS });
    const root = $('.vacant-home-section');
    if (!root.length) throw new Error('stadsbostader: hittar inte .vacant-home-section – sidans struktur har ändrats');

    const out = [];
    root.find('.home-section').each((_, sec) => {
      const s = $(sec);
      // "Eriksfält - Malmö", "Limhamn - Limhamn", "Centrum - Lund" ...
      const heading = clean(s.children('h2').first().text());
      const [areaRaw, townRaw] = heading.split(/\s+-\s+/);
      const area = clean(areaRaw);
      const town = clean(townRaw) || area;
      s.find('.home-block').each((_, el) => {
        const c = $(el);
        const det = c.find('.block-detail');
        const h4 = det.find('h4').first().clone();
        h4.find('.rating').remove();
        const address = clean(h4.text());
        const spans = det.children('span').map((_, x) => clean($(x).text())).get();
        const info = spans.join(' ');
        const pick = (re) => (info.match(re) || [])[1] || null;
        const moveIn = (spans.find((x) => /^Inflyttning/i.test(x)) || '').replace(/^Inflyttning:?\s*/i, '');
        const href = det.find('a[href]').last().attr('href');
        // Sidan länkar med http://, men minsida.stadsbostader.se fungerar med https.
        const url = abs(href, URL)?.replace(/^http:\/\//i, 'https://') || null;
        const idm = (href || '').match(/\/id\/([\w-]+)/);
        const malmo = isMalmo(town) || (/^malm[öo]$/i.test(town));
        out.push(listing('stadsbostader', {
          id: idm ? idm[1] : url || `${address}|${moveIn}`,
          address,
          area: area && area.toLowerCase() !== town.toLowerCase() ? area : malmo && !/^malm[öo]$/i.test(town) ? town : null,
          city: malmo ? 'Malmö' : town,
          rooms: pick(/Antal rum:\s*([\d.,]+)/i),
          rent: pick(/(?:Avgift|Hyra):\s*([\d\s ]+)\s*kr/i),
          size: pick(/Yta:\s*([\d.,]+)/i),
          moveIn: svDate(moveIn),
          title: address,
          url,
          image: c.find('.block-image img[src]').length ? abs(c.find('.block-image img[src]').attr('src'), URL) : null,
        }));
      });
    });
    return out;
  },
};
