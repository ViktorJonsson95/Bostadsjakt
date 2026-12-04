import { getHtml, listing, abs, clean, num, date } from '../lib.js';

// Bengt Nevstens fastigheter: WordPress/Divi. Lediga lägenheter publiceras som inlägg i en
// Divi-bloggmodul (.et_pb_blog_grid > article.et_pb_post, samma markup som deras
// /lediga-lokaler/). När inget finns visar modulen texten
// "För tillfället är inga lediga lägenheter ... publicerade här."
// Alla Nevstens fastigheter ligger i Malmö (enligt /fastigheter/).
const URL = 'https://nevsten.com/lediga-lagenheter/';

/** Plocka "Etikett: värde" ur fritext. */
const field = (text, re) => {
  const m = text.match(re);
  return m ? clean(m[1]) : null;
};

const RE = {
  rooms: /(\d+(?:[.,]5)?)\s*(?:rum|rok|r\.?o\.?k)\b/i,
  size: /(\d+(?:[.,]\d+)?)\s*(?:kvm|m2|m²)/i,
  rent: /(\d[\d\s ]*\d)\s*(?:kr|:-)/i,
  moveIn: /(?:tillträde|inflyttning|ledig från)[:\s]+([^.,;]+?\d{4}(?:-\d{2}-\d{2})?|omgående|enligt överenskommelse)/i,
};

export default {
  id: 'nevsten',
  name: 'Bengt Nevstens fastigheter',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    const grid = $('.et_pb_blog_grid');
    const posts = grid.find('article.et_pb_post').filter((_, el) => !/category-lediga-lokaler/.test($(el).attr('class') || ''));

    if (!posts.length) {
      const body = clean($('#main-content, body').first().text());
      if (/inga lediga lägenheter/i.test(body)) return [];
      if (!grid.length) throw new Error('nevsten: varken annonser, bloggmodul eller "inga lediga"-text hittades – sidans struktur har ändrats');
      return [];
    }

    const items = posts.map((_, el) => {
      const c = $(el);
      const a = c.find('.entry-title a').first();
      const url = abs(a.attr('href'), URL);
      const title = clean(a.text());
      const text = clean(c.find('.post-content, .post-meta').text());
      const all = `${title} ${text}`;
      const rooms =
        field(all, RE.rooms) ||
        (/\b(?:etta|enrummare)\b/i.test(all) ? 1 : /\btvåa\b/i.test(all) ? 2 : /\btrea\b/i.test(all) ? 3 : /\bfyra\b/i.test(all) ? 4 : null);
      const id = (c.attr('id') || '').replace(/^post-/, '') || url;
      // Rubriken är oftast adressen (t.ex. "Östra Varvsgatan 42"); annars leta "Adress:".
      const address = field(text, /Adress:?\s*([^,.;]+?\d+\s*[A-Za-z]?)\b/i) || title;
      return listing('nevsten', {
        id,
        address,
        city: 'Malmö',
        rooms,
        size: field(all, RE.size),
        rent: field(all, RE.rent),
        moveIn: field(all, RE.moveIn),
        title,
        url,
        image: c.find('img').first().attr('src') || null,
      });
    }).get();

    // Utdraget i listan saknar ofta hyra/rum/storlek – komplettera från inläggssidan (max 8 anrop).
    for (const it of items.slice(0, 8)) {
      if (it.rent != null && it.rooms != null && it.size != null) continue;
      if (!it.url) continue;
      try {
        const d = await getHtml(it.url);
        d('script, style, noscript, header, footer, nav').remove();
        const text = clean(d('#main-content').first().text() || d('body').text());
        it.rent ??= num(field(text, RE.rent));
        it.rooms ??= num(field(text, RE.rooms));
        it.size ??= num(field(text, RE.size));
        it.moveIn ??= date(field(text, RE.moveIn));
      } catch {
        // Detaljsidan är bara komplement; behåll det vi har från listan.
      }
    }
    return items;
  },
};
