// Jyma Fastigheter. jyma.se bäddar in Vitec Online (AngularJS). Datan gör inget XHR-anrop:
// den ligger inbäddad i sidan som `var objectList = [...];` (JSON), som Angular sedan läser.
// Fältnamnen (GUID, StreetAdress, County, Municipality, Room, Rent, AreaText, Name, Image,
// Xkoordinat/Ykoordinat) är verifierade mot Jymas lokalsida (/jyma/lokaler) som har samma format.
import { getText, listing, isMalmo, clean, num } from '../lib.js';

const SRC = 'jyma';
const HUMAN = 'https://www.jyma.se/lediga-lagenheter/';
const LIST = 'https://webb.viteconline.se/jyma/lagenheter';
const DETAIL = (guid) =>
  `https://webb.viteconline.se/Beskrivning.aspx?&typ=CMBoLgh&skin=jyma&guid=${encodeURIComponent(guid)}`;

function extractObjectList(html) {
  const m = html.match(/var\s+objectList\s*=\s*(\[[\s\S]*?\]);\s*[\r\n]/);
  if (!m) throw new Error('Jyma/Vitec: hittar inte "var objectList" i sidan');
  try {
    return JSON.parse(m[1]);
  } catch (e) {
    throw new Error(`Jyma/Vitec: kunde inte tolka objectList (${e.message})`);
  }
}

const pos = (v) => { const n = num(v); return n && n > 0 ? n : null; };

export default {
  id: SRC,
  name: 'Jyma Fastigheter',
  url: HUMAN,
  async fetch() {
    const html = await getText(LIST);
    const items = extractObjectList(html);
    return items
      .filter((o) => o && o.GUID)
      .map((o) => {
        const address = clean(o.StreetAdress) || null;
        const town = clean(o.County) || clean(o.Municipality);
        const malmo = isMalmo(o.Municipality, o.County, address);
        // Storlek: AreaText ("  65 kvm"), annars Area, annars "xx m²" i Name.
        const sizeFromName = (String(o.Name || '').match(/(\d+(?:[.,]\d+)?)\s*m²/) || [])[1];
        const type = clean(o.Type).toLowerCase();
        return listing(SRC, {
          id: o.GUID,
          address,
          area: null,
          city: malmo ? 'Malmö' : town || 'okänd',
          rooms: pos(o.Room),
          size: pos(o.AreaText) ?? pos(o.Area) ?? pos(sizeFromName),
          rent: pos(o.Rent),
          kind: /student/.test(type) ? 'student' : /senior|55\+/.test(type) ? 'senior' : undefined,
          title: clean(o.Name) || null,
          url: DETAIL(o.GUID),
          image: o.Image || null,
          // Vitec har X = latitud, Y = longitud (t.ex. X 55.60, Y 13.00 i Malmö).
          lat: typeof o.Xkoordinat === 'number' ? o.Xkoordinat : null,
          lng: typeof o.Ykoordinat === 'number' ? o.Ykoordinat : null,
        });
      });
  },
};
