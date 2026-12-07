// Läser annonsen på sidan du tittar på. Körs bara när du klickar på tilläggets knapp.
// Filens sista uttryck är resultatet som popupen får tillbaka.
(() => {
  const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
  const num = (s) => {
    if (s == null) return null;
    const t = String(s).replace(/[  ]/g, ' ').replace(/(\d)\s+(?=\d{3}(?!\d))/g, '$1');
    const m = t.match(/\d+(?:[.,]\d+)?/);
    return m ? Number(m[0].replace(',', '.')) : null;
  };
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
  const pad = (n) => String(n).padStart(2, '0');
  /** "12 december 2026", "12 dec", "2026-12-12", "12/12/2026" -> "2026-12-12". "Omgående" behålls som text. */
  const date = (s) => {
    const t = clean(s).toLowerCase();
    if (!t) return null;
    let m = t.match(/(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
    m = t.match(/(\d{1,2})\s+([a-zåäö]{3})[a-zåäö]*\.?(?:\s+(\d{4}))?/);
    if (m && MONTHS.includes(m[2])) {
      const now = new Date();
      let y = m[3] ? +m[3] : now.getFullYear();
      const mi = MONTHS.indexOf(m[2]);
      // Utan år: ett datum som redan passerat för mer än ett halvår sedan gäller nästa år.
      if (!m[3] && new Date(y, mi, +m[1]) < new Date(now - 180 * 864e5)) y++;
      return `${y}-${pad(mi + 1)}-${pad(m[1])}`;
    }
    m = t.match(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/);
    if (m) { const y = m[3] ? (m[3].length === 2 ? '20' + m[3] : m[3]) : new Date().getFullYear(); return `${y}-${pad(m[2])}-${pad(m[1])}`; }
    if (/omgående|snarast|enligt överenskommelse/.test(t)) return clean(s);
    return null;
  };

  const out = { url: location.href.split('#')[0], site: location.hostname.replace(/^www\./, ''), title: clean(document.title) };

  // 1) Strukturerad data (schema.org JSON-LD), om sajten har det.
  const walk = (o, f) => { if (o && typeof o === 'object') { f(o); Object.values(o).forEach((v) => walk(v, f)); } };
  for (const s of document.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      walk(JSON.parse(s.textContent), (o) => {
        if (o.streetAddress && !out.address) out.address = clean(o.streetAddress);
        if (o.addressLocality && !out.city) out.city = clean(o.addressLocality);
        if (o.numberOfRooms != null && out.rooms == null) out.rooms = num(o.numberOfRooms?.value ?? o.numberOfRooms);
        if (o.floorSize && out.size == null) out.size = num(o.floorSize.value ?? o.floorSize);
      });
    } catch {}
  }

  // 2) "Etikett: värde" i sidans text, på samma rad eller raden efter.
  // <main> om den har innehåll, annars hela sidan.
  const main = document.querySelector('main');
  const root = main && main.innerText.trim().length > 200 ? main : document.body;
  const lines = root.innerText.split('\n').map(clean).filter(Boolean);
  const label = (re, ok = () => true) => {
    for (let i = 0; i < lines.length; i++) {
      // Etiketten måste följas av kolon, mellanslag eller radslut ("Hyran avser ..." räknas inte).
      const m = lines[i].match(new RegExp(`^(?:${re.source})(?=$|[\\s:])\\s*:?\\s*(.*)$`, 'i'));
      if (!m) continue;
      if (m[1] && ok(m[1])) return m[1];
      if (lines[i + 1] && ok(lines[i + 1])) return lines[i + 1];
    }
    return null;
  };
  const hasNum = (s) => /\d/.test(s);
  out.rent ??= num(label(/(?:månads)?hyra(?:\s*\/\s*mån(?:ad)?)?|hyra per månad/, hasNum));
  out.rooms ??= num(label(/(?:antal\s+)?rum|rok|antal rum/, hasNum));
  out.size ??= num(label(/(?:bo)?yta|boarea|storlek|area/, hasNum));
  const isDate = (s) => date(s) != null;
  out.moveIn = date(label(/inflytt(?:ning)?(?:sdatum)?|tillträde|(?:ledig|tillgänglig) fr(?:ån|\.?\s?o\.?\s?m\.?)/, isDate));
  out.deadline = date(label(/sista (?:ansöknings|anmälnings)dag(?:en)?|anmäl(?:an)? senast|sista dag för (?:intresse)?anmälan|sista dag att (?:söka|ansöka)|ansök(?:an)? senast|sök senast|ansökningstid(?: till)?|ansökan stänger/, isDate));
  // "Malmö - Lindängen" på egen rad, annars etiketten "Område".
  const ort = lines.find((l) => /^malmö\s*[-–,]\s*[a-zåäö]/i.test(l) && l.length < 40);
  out.area = (ort && clean(ort.replace(/^malmö\s*[-–,]\s*/i, ''))) ||
    clean(label(/område|stadsdel|bostadsområde/, (s) => s.length < 40 && !/läs mer|karta|visa/i.test(s))) || null;
  out.floor = clean(label(/våning(?:splan)?/, (s) => s.length < 20)) || null;
  out.address ??= clean(label(/adress|gatuadress/, (s) => s.length < 60 && hasNum(s))) || null;

  // 3) Reserv: leta mönster i hela texten.
  const all = lines.join('\n');
  // Ett eller två ord som slutar på t.ex. -gatan/-vägen, följt av nummer på samma rad ("Södra Förstadsgatan 12 B").
  const STREET = /((?:[A-ZÅÄÖ][a-zåäöé]+[ -])?[A-ZÅÄÖ][a-zåäöé]*(?:gatan|vägen|väg|gata|gränd|allé|allén|plan|platsen|torget|torg|stigen|backe|backen|esplanaden|promenaden|leden|parken|vång|gården|kajen|bulevarden)[ \t]+\d+(?:[ \t]?[A-Za-z]\b)?)/;
  if (!out.address) {
    const h1 = clean(document.querySelector('h1')?.textContent);
    out.address = (h1.match(STREET) || all.match(STREET) || [])[1] || null;
  }
  out.rooms ??= num((all.match(/(\d+(?:[.,]5)?)\s*(?:rum|rok|r\.o\.k\.?|r o k)\b/i) || [])[1]);
  out.size ??= num((all.match(/(\d+(?:[.,]\d+)?)\s*(?:m²|m2|kvm)/i) || [])[1]);
  out.rent ??= num((all.match(/(\d{1,2}[\s ]?\d{3})\s*(?:kr|:-|sek)(?:\s*\/\s*mån|\s*per\s*månad|\/mån)?/i) || [])[1]);

  // 4) Anpassningar per sajt. Fyll på när en sajt tolkas fel.
  const SITES = {
    'homeq.se': { name: 'HomeQ' },
    'qasa.com': { name: 'Qasa' },
    'qasa.se': { name: 'Qasa' },
    'boplatssyd.se': { name: 'Boplats Syd' },
    'sveafastigheter.se': { name: 'Sveafastigheter' },
    'willhem.se': { name: 'Willhem' },
    'byggvesta.se': { name: 'Byggvesta' },
    'stenafastigheter.se': { name: 'Stena Fastigheter' },
    'hsb.se': { name: 'HSB' },
    'rikshem.se': { name: 'Rikshem' },
  };
  const key = Object.keys(SITES).find((k) => out.site === k || out.site.endsWith('.' + k));
  const site = key ? SITES[key] : null;
  out.siteName = site?.name || out.site;
  if (site?.refine) site.refine(out, document, lines);

  if (out.address) out.address = out.address.replace(/,?\s*(\d{3}\s?\d{2})?\s*Malmö$/i, '').trim();
  return out;
})();
