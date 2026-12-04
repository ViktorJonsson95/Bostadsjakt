import { getHtml, listing, isMalmo, abs, clean } from '../lib.js';

const URL =
  'https://heimstaden.com/se/sok-lagenhet/?text=Malm%C3%B6%2C%20Sverige&google_place_id=ChIJ_5HEdKUFU0YR5YhIvd8FqdM&google_place_type=locality&google_place_name=Malm%C3%B6&search_version=1.5';

const MALMO_CITY = /^(malm[öo]|limhamn|bunkeflostrand|bunkeflo|oxie|hyllie|husie|tygelsjö|klagshamn)$/i;

const MONTHS = {
  januari: 1, februari: 2, mars: 3, april: 4, maj: 5, juni: 6,
  juli: 7, augusti: 8, september: 9, oktober: 10, november: 11, december: 12,
};

/** "Tillgänglig 1 februari, 2027" -> "2027-02-01"; "Tillgänglig Nu / ..." -> "Nu / ...". */
function moveIn(txt) {
  const s = clean(txt).replace(/^Tillgänglig\s*/i, '');
  const m = s.match(/(\d{1,2})\s+([a-zåäö]+),?\s+(\d{4})/i);
  const mon = m && MONTHS[m[2].toLowerCase()];
  if (mon) return `${m[3]}-${String(mon).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return s || null;
}

export default {
  id: 'heimstaden',
  name: 'Heimstaden',
  url: URL,
  async fetch() {
    // Sidan (~4 MB) innehåller alla Heimstadens lediga lägenheter i Sverige som kort;
    // sökningen filtreras på klientsidan, så ingen paginering behövs. Vi filtrerar på ort.
    const $ = await getHtml(URL, { timeout: 60000 });
    const cards = $('.object-card[data-object-id]');
    if (!cards.length) {
      if (!$('[data-hose-total-nr-of-matches-wrapper]').length) throw new Error('Heimstaden: hittade inga objektkort');
      return [];
    }
    const seen = new Set();
    const out = [];
    cards.each((_, el) => {
      const c = $(el);
      const id = c.attr('data-object-id');
      if (!id || seen.has(id)) return;
      seen.add(id);
      // "Malmö - Gamla staden"
      const loc = clean(c.find('.object-card__location').text());
      const [cityTxt, ...rest] = loc.split(' - ');
      const area = clean(rest.join(' - '));
      const address = clean(c.find('.object-card__address').text());
      // Ortsfältet är kommun/ort; jämför exakt (isMalmo matchar delsträngar, t.ex. "ön" i "Jönköping").
      const malmo = MALMO_CITY.test(clean(cityTxt)) || (!cityTxt && isMalmo(address, area));
      const img = c.find('img.object-card__photo').attr('src');
      const lat = Number(c.attr('data-latitude'));
      const lng = Number(c.attr('data-longitude'));
      out.push(listing('heimstaden', {
        id,
        address,
        area,
        city: malmo ? 'Malmö' : clean(cityTxt),
        rooms: c.find('.object-card__data-rooms').text(),
        size: c.find('.object-card__data-size').text(),
        rent: c.find('.object-card__data-prize').text(),
        moveIn: moveIn(c.find('.object-card__availability').text()),
        url: abs(c.find('a.object-card__inner').attr('href'), URL),
        image: img && !/hose-default-images/.test(img) ? img : null,
        lat: Number.isFinite(lat) && lat ? lat : null,
        lng: Number.isFinite(lng) && lng ? lng : null,
      }));
    });
    return out;
  },
};
