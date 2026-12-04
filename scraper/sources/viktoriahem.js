import { get, cheerio, listing, isMalmo, clean } from '../lib.js';

const URL = 'https://www.victoriahem.se/sok-ledigt/ledigt-just-nu/';
const API = 'https://www.victoriahem.se/umbraco/surface/VitecSurface/FilterObjects/';
const PAGE_SIZE = 50;

export default {
  id: 'viktoriahem',
  name: 'Victoriahem',
  url: URL,
  async fetch() {
    // 1) Sidan ger anti-forgery-token (dolt fält) + cookie som måste skickas tillbaka.
    const res = await get(URL);
    const html = await res.text();
    const token = cheerio.load(html)('input[name="__RequestVerificationToken"]').first().val();
    if (!token) throw new Error('Victoriahem: hittade ingen __RequestVerificationToken');
    const cookie = res.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');

    // 2) POST:a filtret (bostäder i Malmö) och bläddra igenom alla sidor.
    const cards = [];
    let total = Infinity;
    for (let page = 1; cards.length < total && page <= 8; page++) {
      const body = new URLSearchParams({
        __RequestVerificationToken: token,
        pageNo: String(page),
        pageSize: String(PAGE_SIZE),
        orderBy: 'address1 asc',
        DisplayType: 'Image',
        'Filters[SearchType]': '1',
        'Filters[Cities][]': 'MALMOORT',
        'Filters[Elevator]': 'false',
        'Filters[Balcony]': 'false',
        'Filters[Patio]': 'false',
      });
      const r = await get(API, {
        method: 'POST',
        body,
        headers: {
          cookie,
          'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
          'X-Requested-With': 'XMLHttpRequest',
          Accept: 'application/json, text/javascript, */*; q=0.01',
          Referer: URL,
        },
      });
      const text = (await r.text()).trim();
      if (!text) break; // tomt svar = inga träffar
      const j = JSON.parse(text);
      total = Number(j.totalItemCount) || 0;
      if (!total) break;
      const $ = cheerio.load(j.partialView || '');
      const found = $('a.object-card-link').map((_, el) => $(el)).get();
      if (!found.length) break;
      cards.push(...found.map((c) => ({ c, $ })));
    }

    const seen = new Set();
    const out = [];
    for (const { c, $ } of cards) {
      const url = c.attr('href');
      const id = url?.match(/\/id\/([^/?#]+)/)?.[1] || url;
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const field = (label) => {
        const li = c.find('li').filter((_, e) => clean($(e).find('span').first().text()).startsWith(label)).first();
        return clean(li.find('span').eq(1).text());
      };
      const address = clean(c.find('.object-card-title').text());
      const loc = clean(c.find('li.object-card-address').first().text()); // "Malmö - Centrum"
      const [cityPart, ...areaParts] = loc.split(' - ');
      const area = clean(areaParts.join(' - '));
      const title = `${address} ${loc}`;
      out.push(listing('viktoriahem', {
        id,
        address,
        area,
        city: isMalmo(cityPart, area) ? 'Malmö' : clean(cityPart),
        rooms: field('Antal rum'),
        size: field('Storlek'),
        rent: field('Hyra'),
        moveIn: field('Tillgänglig'),
        kind: /student/i.test(title) ? 'student' : /senior|55\+|65\+/i.test(title) ? 'senior' : undefined,
        url,
        image: c.find('.object-card-image img').attr('src') || null,
      }));
    }
    return out;
  },
};
