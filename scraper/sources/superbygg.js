import { getHtml, listing, abs, clean, date } from '../lib.js';

// SuPer Bygg (Hemsida24). Varje ledig lägenhet är en egen undersida till ortens sida,
// t.ex. /lediga-lägenheter/sjöbo-lägenheter/sjöbo-323-2202-2-rok-47147150, och syns som
// länk i sidans meny. Malmö-sidan själv har inget innehåll – annonserna hittas alltså via
// menylänkar under /lediga-lägenheter/malmö-lägenheter/. Detaljsidan har rader som
// "Adress: ...", "Hyra: 9 383 kr/mån", "Boyta: ca 54 kvm", "Kontraktstart: 2026-12-01".
// robots.txt förbjuder /Page/ och /Block/ – de används inte.
const URL = 'https://www.superbygg.se/lediga-lägenheter/malmö-lägenheter-46707954';
const ORIGIN = 'https://www.superbygg.se';
const PREFIX = '/lediga-lägenheter/malmö-lägenheter/';
const MAX_DETAILS = 8;

const decode = (s) => { try { return decodeURI(s); } catch { return s; } };

/** Värdet efter "Etikett:" på en egen rad. */
const field = (lines, re) => {
  for (const l of lines) {
    const m = l.match(re);
    if (m) return clean(m[1]);
  }
  return null;
};

async function detail(url, title) {
  const $ = await getHtml(url);
  const box = $('#h24_content_container').first();
  if (!box.length) throw new Error(`superbygg: detaljsidan saknar #h24_content_container (${url})`);
  box.find('form, script, style').remove();
  box.find('br').replaceWith('\n');
  box.find('p, div, li, h1, h2, h3, h4').each((_, el) => { $(el).append('\n'); });
  const text = box.text();
  const lines = text.split('\n').map(clean).filter(Boolean);
  const all = clean(text);

  const addrRaw = field(lines, /^Adress:\s*(.+)$/i);
  const address = addrRaw
    ? clean(addrRaw.replace(/\(.*?\)/g, '')).replace(/,?\s+(Malmö|Limhamn|Bunkeflostrand|Oxie)$/i, '')
    : null;
  // "Antal rum: rum o kök" saknar ibland siffran – använd då rubriken ("2 rok").
  const roomsLine = field(lines, /^Antal rum:\s*(.+)$/i);
  const rooms = (roomsLine && /\d/.test(roomsLine) ? roomsLine : null) ||
    (title.match(/(\d+(?:[.,]5)?)\s*(?:rok|rum)/i) || [])[1] || null;
  const moveIn = field(lines, /^(?:Kontraktstart|Tillträde|Inflyttning|Ledig från):\s*(.+)$/i);
  return {
    address,
    rooms,
    size: field(lines, /^(?:Boyta|Yta|Storlek):\s*(.+)$/i),
    rent: field(lines, /^Hyra:\s*(.+)$/i),
    floor: field(lines, /^Våning(?:splan)?:\s*(.+)$/i),
    moveIn: moveIn ? date(moveIn.replace(/\s*\(.*\)\s*$/, '')) : null,
    kind: /55 år|seniorboende|\bsenior/i.test(all) ? 'senior' : /student/i.test(all) ? 'student' : undefined,
    image: box.find('img[src]').length ? abs(box.find('img[src]').first().attr('src'), url) : null,
  };
}

export default {
  id: 'superbygg',
  name: 'SuPer Bygg',
  url: URL,
  async fetch() {
    const $ = await getHtml(URL);
    // Strukturkontroll: menyn med ortsidorna måste finnas, annars känner vi inte igen sidan.
    const links = $('a[href]').map((_, a) => ({ href: decode($(a).attr('href')), text: clean($(a).text()) })).get();
    const path = (h) => decode(new globalThis.URL(h, ORIGIN).pathname);
    if (!links.some((l) => /^\/lediga-lägenheter\/malmö-lägenheter-\d+$/.test(path(l.href)))) {
      throw new Error('superbygg: hittar inte menylänken till Malmö-sidan – sidans struktur har ändrats');
    }

    const seen = new Map();
    for (const l of links) {
      const p = path(l.href);
      if (!p.startsWith(PREFIX)) continue;
      if (/\/(Page|Block)\//i.test(p)) continue;
      const id = (p.match(/-(\d+)$/) || [])[1] || p;
      if (!seen.has(id)) seen.set(id, { id, url: ORIGIN + encodeURI(p), title: l.text });
    }

    const out = [];
    for (const it of [...seen.values()].slice(0, MAX_DETAILS)) {
      const d = await detail(it.url, it.title);
      out.push(listing('superbygg', {
        id: it.id,
        address: d.address || it.title,
        city: 'Malmö', // bara undersidor till Malmö-sidan tas med
        rooms: d.rooms,
        size: d.size,
        rent: d.rent,
        floor: d.floor,
        moveIn: d.moveIn,
        kind: d.kind,
        title: it.title,
        url: it.url,
        image: d.image,
      }));
    }
    return out;
  },
};
