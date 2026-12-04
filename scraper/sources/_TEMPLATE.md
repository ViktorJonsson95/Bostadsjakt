# Så skrivs en hämtare

En fil per källa: `scraper/sources/<id>.js`. Filnamnet = `id`.

```js
import { getHtml, getJson, listing, isMalmo, abs, clean } from '../lib.js';

const URL = 'https://exempel.se/lediga-lagenheter/';

export default {
  id: 'exempel',            // samma som filnamnet
  name: 'Exempel Fastigheter',
  url: URL,                 // sidan en människa öppnar för att se annonserna
  async fetch() {
    const $ = await getHtml(URL);
    return $('.card').map((_, el) => {
      const c = $(el);
      const address = clean(c.find('.address').text());
      const area = clean(c.find('.area').text());
      return listing('exempel', {
        id: c.attr('data-id'),            // stabilt id från källan (annars url)
        address, area,
        city: isMalmo(address, area) ? 'Malmö' : clean(c.find('.city').text()),
        rooms: c.find('.rooms').text(),   // num() körs automatiskt
        size: c.find('.size').text(),
        rent: c.find('.rent').text(),
        moveIn: c.find('.move-in').text(),
        url: abs(c.find('a').attr('href'), URL),
      });
    }).get();
  },
};
```

Regler:
- `city` måste bli exakt `'Malmö'` för annonser i Malmö kommun (Limhamn, Hyllie m.fl. räknas). Andra orter: sätt orten, de filtreras bort.
- Returnera `[]` när det inte finns annonser. Kasta fel bara när sidan inte gick att läsa/tolka (t.ex. förväntad struktur saknas helt).
- Max ett tiotal anrop per körning. Hämta detaljsidor bara om listan saknar viktiga fält (hyra, rum, storlek).
- `kind`: `'student'`, `'senior'` eller `'ungdom'` om annonsen tydligt är det, annars utelämna.
- Testa med `node scraper/test.js <id>`. Kör aldrig `run.js` vid utveckling.
