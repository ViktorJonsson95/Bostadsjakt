import { getHtml, listing, abs, clean } from '../lib.js';

const URL = 'https://www.mkbfastighet.se/vill-hyra/lediga-lagenheter/';

// Text efter en fetstilt etikett, t.ex. "<span>Hyra per månad</span> 8490 kr/mån".
function labeled($, c, label) {
  let out = null;
  c.find('p').each((_, p) => {
    const t = clean($(p).text());
    if (t.startsWith(label)) { out = clean(t.slice(label.length)); return false; }
  });
  return out;
}

export default {
  id: 'mkb',
  name: 'MKB Fastighet',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    // Varje kort har en heltäckande länk <a class="absolute inset-0" href=".../<slug>/">.
    const cards = $('a.absolute.inset-0[href*="/vill-hyra/lediga-lagenheter/"]').parent();
    if (!cards.length) {
      // Inga kort: tom lista om sidan ändå ser ut som annonssidan, annars fel.
      if (!$('h1').length) throw new Error('MKB: kunde inte tolka sidan');
      return [];
    }
    // Koordinater finns i kartans markers-attribut (URL-kodad JSON).
    const pos = new Map();
    try {
      const markers = JSON.parse(decodeURIComponent($('mkb-map').attr('markers') || '[]'));
      for (const m of markers) if (m.url && m.location) pos.set(m.url, m.location);
    } catch { /* kartdata är valfri */ }
    const seen = new Set();
    const out = [];
    cards.each((_, el) => {
      const c = $(el);
      const href = c.children('a.absolute').attr('href');
      const slug = (href || '').split('/').filter(Boolean).pop();
      if (!slug || seen.has(slug)) return;
      seen.add(slug);

      const address = clean(c.find('h3').first().text()).replace(/\s*\(\d{3}-\d{3}-\d{2}\)\s*$/, '');
      const area = clean(c.find('h3').first().next('p').text());
      const tags = c.find('p').map((_, p) => clean($(p).text())).get();
      const sizeTxt = tags.find((t) => /\bkvm\b|m²/i.test(t));
      const typeTxt = tags.join(' | ').toLowerCase();
      let kind;
      if (/student/.test(typeTxt)) kind = 'student';
      else if (/\bsenior|55\+|65\+/.test(typeTxt)) kind = 'senior';
      else if (/ungdom/.test(typeTxt)) kind = 'ungdom';

      const img = c.find('img').first().attr('src');
      out.push(listing('mkb', {
        id: slug,
        address,
        area,
        city: 'Malmö', // MKB äger bara i Malmö
        rooms: labeled($, c, 'Antal rum'),
        size: sizeTxt,
        rent: labeled($, c, 'Hyra per månad'),
        moveIn: labeled($, c, 'Ledig fr.o.m'),
        kind,
        title: tags.includes('Nyproduktion') ? `${address} (nyproduktion)` : null,
        url: abs(href, URL),
        image: /FallBack/i.test(img || '') ? null : abs(img, URL),
        lat: pos.get(href)?.latitude ?? null,
        lng: pos.get(href)?.longitude ?? null,
      }));
    });
    return out;
  },
};
