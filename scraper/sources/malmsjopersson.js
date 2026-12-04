import { getHtml, listing, isMalmo, abs, clean, num } from '../lib.js';

const URL = 'https://fabmp.se/lediga-objekt/lediga-lagenheter/';

// Tolka fritext på detaljsidan, t.ex. "3 Rum och kök. 68,3 kvm. 9 056 kr/månaden 4:e våningen ..."
function parseDetail($) {
  const box = $('.head_text').first().nextAll().filter((_, e) => e.tagName === 'p');
  const full = clean(box.text());
  const struck = clean(box.find('del, s, strike').text());
  const t = full;
  const rent = t.match(/(\d{1,2}[\s ]?\d{3})\s*kr\s*(?:\/\s*mån|i månaden|per månad)/i)?.[1];
  const size = t.match(/(\d+(?:[.,]\d+)?)\s*(?:m2|m²|kvm)/i)?.[1];
  const rooms = t.match(/(\d+)\s*(?:rum|r\.?\s*o\.?\s*k)/i)?.[1];
  const floor = t.match(/(?:våning|plan)\s*(\d+)/i)?.[1] || t.match(/(\d+)\s*:?\s*(?:e|a)?\s*våningen/i)?.[1];
  const moveIn = clean(
    t.match(/(?:inflyttning|tillgänglig från|hyras från(?: första)?)\s*:?\s*([^.]*?\d{4}|[^.]*?\d{1,2}\/\d{1,2})/i)?.[1] || '',
  );
  const img = box.find('img').first();
  const src = img.attr('srcset')?.split(',').map((s) => s.trim().split(/\s+/)[0]).pop() || img.attr('src');
  return {
    rent: rent ? num(rent.replace(/[\s ]/g, '')) : null,
    size: size ? num(size) : null,
    rooms, floor: floor || null, moveIn: moveIn || null,
    image: src ? abs(src, URL) : null,
    // Hela annonsen överstruken (<del>) = uthyrd, även om den ligger kvar i listan.
    taken: full.length > 0 && struck.length / full.length > 0.8,
  };
}

export default {
  id: 'malmsjopersson',
  name: 'Fastighets AB Malmsjö & Persson',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    // Listan: <p>2 rum och kök på Rosengård<br><a href=".../widells-vag-15-63/">Widellsväg 15</a></p>
    const items = $('p').filter((_, e) => /\brum\b/i.test($(e).text()) && $(e).find('a[href]').length).map((_, e) => {
      const p = $(e);
      const a = p.find('a[href]').first();
      const lead = clean(p.clone().children('a').remove().end().text()).replace(/:$/, '');
      const url = abs(a.attr('href'), URL);
      return {
        url,
        id: new globalThis.URL(url).pathname.replace(/^\/|\/$/g, '') || lead,
        address: clean(a.text()),
        area: clean(lead.match(/\bpå\s+(.+)$/i)?.[1] || '').replace(/[:.]$/, ''),
        rooms: lead.match(/(\d+)\s*rum/i)?.[1],
        title: `${lead} ${clean(a.text())}`,
      };
    }).get();
    if (!items.length && !/inga lediga|för tillfället inga/i.test($('body').text()) && !$('.head_text').length) {
      throw new Error('Malmsjö & Persson: kunde inte tolka sidan');
    }

    const out = [];
    const seen = new Map();
    for (const it of items) {
      // Unika id:n även om samma länk/adress förekommer två gånger.
      const n = (seen.get(it.id) || 0) + 1;
      seen.set(it.id, n);
      const id = n > 1 ? `${it.id}-${n}` : it.id;

      let d = {};
      try { d = parseDetail(await getHtml(it.url)); } catch { d = {}; } // detaljsidan är bara komplement
      if (d.taken) continue;
      out.push(listing('malmsjopersson', {
        id,
        title: it.title,
        address: it.address,
        area: it.area,
        city: isMalmo(it.area, it.address) || !it.area ? 'Malmö' : it.area,
        rooms: it.rooms ?? d.rooms,
        size: d.size,
        rent: d.rent,
        floor: d.floor,
        moveIn: d.moveIn,
        url: it.url,
        image: d.image,
      }));
    }
    return out;
  },
};
