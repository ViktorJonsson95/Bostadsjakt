import { MANUAL, INTEREST } from './links.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
// Bara riktiga webblänkar (aldrig javascript: m.m.). http tillåts som reserv om en källa saknar https.
const safe = (u) => (/^https?:\/\//i.test(u || '') ? esc(u) : '');
const nf = new Intl.NumberFormat('sv-SE');
const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const pd = (s) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || ''); return m ? new Date(+m[1], m[2] - 1, +m[3]) : null; };
const daysTo = (s) => { const d = pd(s); return d ? Math.round((d - pd(today())) / 864e5) : null; };
const fmtD = (s, year) => { const d = pd(s); return d ? d.toLocaleDateString('sv-SE', { day: 'numeric', month: 'short', ...(year || d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) }) : esc(s || ''); };
const ago = (iso) => { const h = (Date.now() - new Date(iso)) / 36e5; return h < 1 ? 'nyss' : h < 24 ? `${Math.floor(h)} h sedan` : `${Math.floor(h / 24)} d sedan`; };

/* ---------- lokal lagring (bara i den här webbläsaren) ---------- */
const KEY = 'bostadsjakt.v1';
const store = (() => { try { return { ...{ queues: [], fav: {}, hidden: {}, filters: {}, sort: 'new', view: 'list' }, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { queues: [], fav: {}, hidden: {}, filters: {}, sort: 'new', view: 'list' }; } })();
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(store)); } catch {} };

let DATA = { listings: [], sources: [] };
const srcName = (id) => DATA.sources.find((s) => s.id === id)?.name || id;
// Egna annonser (kopierade med webbläsartillägget) ligger bara i localStorage.
store.own ||= [];
const all = () => [...DATA.listings, ...store.own];
const isOwn = (l) => l.source === 'egen';
const srcOf = (l) => (isOwn(l) ? l.siteName || 'Egen' : srcName(l.source));

/* ---------- vyer ---------- */
const VIEWS = ['annonser', 'koer', 'fler'];
function route() {
  const v = VIEWS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'annonser';
  VIEWS.forEach((x) => $('#v-' + x).classList.toggle('hide', x !== v));
  document.querySelectorAll('#nav a').forEach((a) => (a.getAttribute('href') === '#' + v ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  if (v === 'annonser' && store.view === 'map') showMap();
}
addEventListener('hashchange', route);

/* ---------- annonser ---------- */
const form = $('#filters');
function filters() {
  const f = Object.fromEntries(new FormData(form));
  f.fav = form.fav.checked; f.hidden = form.hidden.checked;
  return f;
}
function filtered() {
  const f = filters();
  const q = (f.q || '').toLowerCase().trim();
  const now = Date.now();
  let ls = all().filter((l) =>
    (!f.maxRent || (l.rent != null && l.rent <= +f.maxRent)) &&
    (!f.minRooms || (l.rooms != null && l.rooms >= +f.minRooms)) &&
    (!f.minSize || (l.size != null && l.size >= +f.minSize)) &&
    (!f.source || l.source === f.source) &&
    (!f.kind || l.kind === f.kind) &&
    (!f.age || now - new Date(l.firstSeen) <= f.age * 864e5) &&
    !store.offAreas[areaOf(l)] &&
    (!f.fav || store.fav[l.id]) &&
    (f.hidden || !store.hidden[l.id]) &&
    (!q || [l.address, l.area, l.title].join(' ').toLowerCase().includes(q)));
  const by = {
    new: (a, b) => b.firstSeen.localeCompare(a.firstSeen),
    rent: (a, b) => (a.rent ?? 1e9) - (b.rent ?? 1e9),
    rentd: (a, b) => (b.rent ?? -1) - (a.rent ?? -1),
    size: (a, b) => (b.size ?? -1) - (a.size ?? -1),
    sizea: (a, b) => (a.size ?? 1e9) - (b.size ?? 1e9), // utan storlek hamnar sist
    sqm: (a, b) => (a.rent && a.size ? a.rent / a.size : 1e9) - (b.rent && b.size ? b.rent / b.size : 1e9),
    move: (a, b) => (pd(a.moveIn) || new Date(0)) - (pd(b.moveIn) || new Date(0)),
  };
  return ls.sort(by[store.sort] || by.new);
}
const isNew = (l) => Date.now() - new Date(l.firstSeen) < 2 * 864e5;
// Egna annonser: märk dem och visa sista ansökningsdag (eller att den saknas/passerat).
function ownTag(l) {
  if (!isOwn(l)) return '';
  const d = daysTo(l.deadline);
  const dl = d == null ? '<span class="tag late">Sista dag saknas</span>'
    : d < 0 ? '<span class="tag late">Sista dag passerad</span>'
    : `<span class="tag">Sök senast ${fmtD(l.deadline)}${d <= 2 ? ` (${d ? d + ' d kvar' : 'idag'})` : ''}</span>`;
  return ` <span class="tag own">Egen</span> ${dl}`;
}
const kindTag = (k) => (k && k !== 'lägenhet' ? `<span class="tag k">${esc(k[0].toUpperCase() + k.slice(1))}</span>` : '');

function renderList() {
  const ls = filtered();
  const total = all().filter((l) => !store.hidden[l.id]).length;
  $('#count').textContent = `${ls.length} lediga lägenheter` + (ls.length !== total ? ` av ${total}` : '');
  $('#list tbody').innerHTML = ls.map((l) => {
    const u = safe(l.url);
    const addr = esc(l.address || l.title || 'Adress saknas');
    const facts = [l.rooms != null && `${nf.format(l.rooms)} rok`, l.size != null && `${nf.format(l.size)} m²`, l.rent != null && `${nf.format(l.rent)} kr`, esc(l.area), esc(srcOf(l))].filter(Boolean).join(' · ');
    return `<tr data-id="${esc(l.id)}" class="${store.hidden[l.id] ? 'hid' : ''}">
      <td class="fav"><button class="ico${store.fav[l.id] ? ' on' : ''}" data-a="fav" aria-label="Spara" title="Spara">${store.fav[l.id] ? '★' : '☆'}</button></td>
      <td class="ad">${u ? `<a class="addr" href="${u}" target="_blank" rel="noopener">${addr}</a>` : addr}${kindTag(l.kind)}${ownTag(l)}${isNew(l) ? ' <span class="tag new mobnew">Ny</span>' : ''}</td>
      <td class="d">${esc(l.area)}</td>
      <td class="d n">${l.rooms != null ? nf.format(l.rooms) : ''}</td>
      <td class="d n">${l.size != null ? nf.format(l.size) : ''}</td>
      <td class="d n">${l.rent != null ? nf.format(l.rent) + ' kr' : ''}</td>
      <td class="d">${l.moveIn ? fmtD(l.moveIn) : ''}</td>
      <td class="d">${esc(srcOf(l))}</td>
      <td class="d">${isNew(l) ? '<span class="tag new">Ny</span>' : `<span class="note">${fmtD(l.firstSeen.slice(0, 10))}</span>`}</td>
      <td class="mob">${facts}</td>
      <td class="act">${l.lat != null ? `<button class="ico pin${openId === l.id ? ' on' : ''}" data-a="map" aria-expanded="${openId === l.id}" aria-label="Visa på karta" title="Visa på karta">${PIN}</button>` : '<span class="ico pin" aria-hidden="true" style="visibility:hidden">' + PIN + '</span>'}${isOwn(l) ? '<button class="ico" data-a="del" title="Ta bort egen annons" aria-label="Ta bort egen annons">🗑</button>' : `<button class="ico" data-a="hide" title="${store.hidden[l.id] ? 'Visa igen' : 'Dölj'}" aria-label="${store.hidden[l.id] ? 'Visa igen' : 'Dölj'}">${store.hidden[l.id] ? '↺' : '✕'}</button>`}</td></tr>`;
  }).join('');
  const empty = $('#empty');
  empty.classList.toggle('hide', ls.length > 0);
  empty.textContent = all().length ? 'Inga lägenheter matchar filtren.' : 'Inga annonser hämtade än.';
  if (map) drawMap(ls);
  if (openId) openMini(openId);
}

/* ---------- minikarta under raden ---------- */
const PIN = '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"/></svg>';
let openId = null, mini = null;
function closeMini() {
  if (mini) { mini.remove(); mini = null; }
  document.querySelector('#list tr.exp')?.remove();
  document.querySelectorAll('#list .pin.on').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-expanded', 'false'); });
}
function openMini(id) {
  closeMini();
  const row = [...document.querySelectorAll('#list tbody tr')].find((r) => r.dataset.id === id);
  const l = all().find((x) => x.id === id);
  if (!row || !l || l.lat == null || !window.L) { openId = null; return; }
  openId = id;
  const btn = row.querySelector('.pin'); btn.classList.add('on'); btn.setAttribute('aria-expanded', 'true');
  row.insertAdjacentHTML('afterend', `<tr class="exp"><td colspan="11"><div class="mini" id="mini"></div>
    <div class="minibar"><span class="note">${esc(l.address || '')}${l.area ? ' · ' + esc(l.area) : ''}</span><button type="button" class="ghost" data-a="big">Visa i kartvyn</button></div></td></tr>`);
  mini = L.map('mini', { scrollWheelZoom: false, attributionControl: false }).setView([l.lat, l.lng], 13);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(mini);
  L.circleMarker([l.lat, l.lng], { radius: 9, weight: 3, color: '#fff', fillColor: '#b8432f', fillOpacity: 1 }).addTo(mini);
  L.control.attribution({ prefix: false }).addAttribution('© OpenStreetMap').addTo(mini);
}

$('#list').addEventListener('click', (e) => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  if (b.dataset.a === 'big') {
    const l = all().find((x) => x.id === openId);
    setView('map');
    setTimeout(() => { map.setView([l.lat, l.lng], 16); markers.get(l.id)?.openPopup(); }, 50);
    return;
  }
  const id = b.closest('tr').dataset.id;
  if (b.dataset.a === 'map') { if (openId === id) { closeMini(); openId = null; } else openMini(id); return; }
  if (b.dataset.a === 'del') {
    if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Säker?'; return; }
    store.own = store.own.filter((x) => x.id !== id); ownChanged(); return;
  }
  const bag = b.dataset.a === 'fav' ? store.fav : store.hidden;
  if (bag[id]) delete bag[id]; else bag[id] = 1;
  save(); renderList();
});
form.addEventListener('input', () => { store.filters = filters(); save(); renderList(); });
form.addEventListener('submit', (e) => e.preventDefault());
function activeFilters() {
  const f = filters();
  return ['maxRent', 'minRooms', 'minSize', 'q', 'source', 'kind', 'age', 'fav', 'hidden'].filter((k) => f[k]).length + (Object.keys(store.offAreas).length ? 1 : 0);
}

/* ---------- områdesfilter ---------- */
// Sparar bortvalda områden, så att nya områden som dyker upp syns automatiskt.
const UNKNOWN = 'Okänt område';
const areaOf = (l) => l.area || UNKNOWN;
store.offAreas ||= {};
function allAreas() {
  const c = new Map();
  for (const l of all()) c.set(areaOf(l), (c.get(areaOf(l)) || 0) + 1);
  return [...c].sort((a, b) => (a[0] === UNKNOWN) - (b[0] === UNKNOWN) || a[0].localeCompare(b[0], 'sv'));
}
function renderAreas() {
  const q = $('#areaSearch').value.toLowerCase().trim();
  const areas = allAreas();
  $('#areaList').innerHTML = areas.filter(([a]) => !q || a.toLowerCase().includes(q)).map(([a, n]) =>
    `<label><input type="checkbox" data-area="${esc(a)}"${store.offAreas[a] ? '' : ' checked'}> ${esc(a)} <span class="c">${n}</span></label>`).join('') || '<p class="note">Inget område matchar.</p>';
  const on = areas.filter(([a]) => !store.offAreas[a]).length;
  $('#areaToggle').textContent = on === areas.length ? 'Alla' : on === 0 ? 'Inga' : `${on} av ${areas.length}`;
}
function areasChanged() { save(); renderAreas(); renderList(); syncToggle(); }
$('#areaToggle').addEventListener('click', () => {
  const p = $('#areaPanel'); const open = p.classList.toggle('hide') === false;
  $('#areaToggle').setAttribute('aria-expanded', open);
  if (open) $('#areaSearch').focus();
});
$('#areaList').addEventListener('change', (e) => {
  const a = e.target.dataset.area; if (a == null) return;
  if (e.target.checked) delete store.offAreas[a]; else store.offAreas[a] = 1;
  areasChanged();
});
$('#areaSearch').addEventListener('input', (e) => { e.stopPropagation(); renderAreas(); });
// "Alla"/"Inga" gäller de områden som syns i sökningen.
const visibleAreas = () => [...$('#areaList').querySelectorAll('[data-area]')].map((i) => i.dataset.area);
$('#areaAll').addEventListener('click', () => { visibleAreas().forEach((a) => delete store.offAreas[a]); areasChanged(); });
$('#areaNone').addEventListener('click', () => { visibleAreas().forEach((a) => (store.offAreas[a] = 1)); areasChanged(); });
const ftoggle = $('#ftoggle');
const syncToggle = () => { const n = activeFilters(); ftoggle.textContent = `Filter${n ? ` (${n})` : ''} ${form.classList.contains('open') ? '▴' : '▾'}`; };
ftoggle.addEventListener('click', () => { form.classList.toggle('open'); ftoggle.setAttribute('aria-expanded', form.classList.contains('open')); syncToggle(); });
form.addEventListener('input', syncToggle);
$('#sort').addEventListener('change', (e) => { store.sort = e.target.value; save(); renderList(); });
$('#reset').addEventListener('click', () => { form.reset(); store.filters = {}; store.offAreas = {}; save(); renderAreas(); renderList(); syncToggle(); });

/* ---------- karta ---------- */
let map = null, layer = null;
const markers = new Map();
function setView(v) {
  store.view = v; save();
  $('#vList').setAttribute('aria-pressed', v === 'list');
  $('#vMap').setAttribute('aria-pressed', v === 'map');
  $('#listWrap').classList.toggle('hide', v !== 'list');
  $('#mapWrap').classList.toggle('hide', v !== 'map');
  if (v === 'map') showMap();
}
function showMap() {
  if (!window.L) { $('#mapNote').textContent = 'Kartan kunde inte laddas.'; return; }
  if (!map) {
    map = L.map('map', { scrollWheelZoom: true }).setView([55.595, 13.0], 12);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap' }).addTo(map);
    layer = L.layerGroup().addTo(map);
  }
  setTimeout(() => { map.invalidateSize(); drawMap(filtered()); }, 0);
}
function drawMap(ls) {
  if (!layer) return;
  layer.clearLayers(); markers.clear();
  const placed = ls.filter((l) => l.lat != null);
  for (const l of placed) {
    const u = safe(l.url);
    const html = `<b>${esc(l.address || '')}</b><br>${[l.rooms != null && nf.format(l.rooms) + ' rok', l.size != null && nf.format(l.size) + ' m²', l.rent != null && nf.format(l.rent) + ' kr/mån'].filter(Boolean).join(' · ')}<br><span style="color:#5b6770">${esc(l.area || '')} · ${esc(srcOf(l))}</span>${u ? `<br><a href="${u}" target="_blank" rel="noopener">Till annonsen ↗</a>` : ''}`;
    markers.set(l.id, L.circleMarker([l.lat, l.lng], { radius: 8, weight: 2, color: '#fff', fillColor: isNew(l) ? '#b8432f' : '#0b4f6c', fillOpacity: 0.9 }).bindPopup(html).addTo(layer));
  }
  $('#mapNote').textContent = `${placed.length} av ${ls.length} lägenheter kunde placeras på kartan. Röda = nya senaste två dygnen.`;
}
$('#vList').addEventListener('click', () => setView('list'));
$('#vMap').addEventListener('click', () => setView('map'));

/* ---------- källstatus ---------- */
function renderSources() {
  $('#srcTable tbody').innerHTML = DATA.sources.map((s) => `<tr>
    <td>${safe(s.url) ? `<a href="${safe(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a>` : esc(s.name)}</td>
    <td>${s.ok ? '<span class="ok">✓ OK</span>' : `<span class="bad" title="${esc(s.error)}">✗ Fel vid hämtning</span>`}</td>
    <td class="n">${s.count}</td><td class="note">${s.checkedAt ? ago(s.checkedAt) : ''}</td></tr>`).join('');
  const sel = form.source;
  sel.innerHTML = '<option value="">Alla</option>' + DATA.sources.filter((s) => s.count).map((s) => `<option value="${esc(s.id)}">${esc(s.name)} (${s.count})</option>`).join('') +
    (store.own.length ? `<option value="egen">Egna annonser (${store.own.length})</option>` : '');
  sel.value = store.filters?.source || '';
  $('#nsrc').textContent = DATA.sources.length;
}

/* ---------- mina köer ---------- */
const qform = $('#qform');
function renderQueues() {
  const qs = [...store.queues].sort((a, b) => (a.renew || '9').localeCompare(b.renew || '9'));
  $('#qlist').innerHTML = qs.length ? qs.map((q) => {
    const d = daysTo(q.renew); const u = safe(q.url);
    const warn = d != null && d <= 30;
    return `<div class="q" data-id="${esc(q.id)}">
      <div class="nm"><b>${u ? `<a href="${u}" target="_blank" rel="noopener">${esc(q.name)}</a>` : esc(q.name)}</b>
        <div class="meta">${[q.since && `I kön sedan ${fmtD(q.since)}${pd(q.since) ? ` (${Math.floor(-daysTo(q.since) / 365.25 * 10) / 10} år)` : ''}`, q.ref && `Nr/poäng: ${esc(q.ref)}`, q.note && esc(q.note)].filter(Boolean).join(' · ')}</div></div>
      <div class="${warn ? 'warn' : 'meta'}">${q.renew ? (d < 0 ? `Förnyelsen gick ut ${fmtD(q.renew)}!` : `Förnya senast ${fmtD(q.renew)}${warn ? ` — ${d} dagar kvar` : ''}`) : ''}</div>
      <div class="acts">${q.renew ? '<button data-q="renewed" title="Flytta fram förnyelsedatumet ett år">Förnyad ✓</button>' : ''}<button data-q="edit">Ändra</button><button class="ghost" data-q="del">Ta bort</button></div></div>`;
  }).join('') : '<p class="empty">Du har inte lagt till några köer än. Börja med Boplats Syd om du står där.</p>';
  $('#qnames').innerHTML = [...new Set([...MANUAL, ...DATA.sources].map((s) => s.name))].map((n) => `<option value="${esc(n)}">`).join('');
}
function qedit(q) {
  qform.reset();
  for (const el of qform.elements) if (el.name) el.value = q?.[el.name] ?? '';
  $('#qformTitle').textContent = q ? 'Ändra kö' : 'Lägg till kö';
  $('#qcancel').classList.toggle('hide', !q);
  if (q) qform.scrollIntoView({ behavior: 'smooth', block: 'center' });
}
qform.name.addEventListener('change', () => {
  if (qform.url.value) return;
  const hit = [...MANUAL, ...DATA.sources].find((s) => s.name === qform.name.value);
  if (hit) qform.url.value = hit.url;
});
qform.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = Object.fromEntries(new FormData(qform));
  const q = store.queues.find((x) => x.id === f.id);
  if (q) Object.assign(q, f); else store.queues.push({ ...f, id: Math.random().toString(36).slice(2, 9) });
  save(); qedit(null); renderQueues();
});
$('#qcancel').addEventListener('click', () => qedit(null));
$('#qlist').addEventListener('click', (e) => {
  const b = e.target.closest('[data-q]'); if (!b) return;
  const row = b.closest('.q'); const q = store.queues.find((x) => x.id === row.dataset.id);
  if (b.dataset.q === 'edit') qedit(q);
  if (b.dataset.q === 'renewed') { const d = pd(q.renew) || new Date(); const base = d < new Date() ? new Date() : d; q.renew = `${base.getFullYear() + 1}-${pad(base.getMonth() + 1)}-${pad(base.getDate())}`; save(); renderQueues(); }
  if (b.dataset.q === 'del') {
    if (b.dataset.sure) { store.queues = store.queues.filter((x) => x !== q); save(); renderQueues(); }
    else { b.dataset.sure = 1; b.textContent = 'Säker?'; }
  }
});
$('#exp').addEventListener('click', () => {
  const blob = new Blob([JSON.stringify({ app: 'bostadsjakt', v: 1, queues: store.queues, fav: store.fav, hidden: store.hidden, own: store.own }, null, 1)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `bostadsjakt-${today()}.json` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});
$('#imp').addEventListener('change', async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'bostadsjakt' || !Array.isArray(d.queues)) throw 0;
    Object.assign(store, { queues: d.queues, fav: d.fav || {}, hidden: d.hidden || {}, own: Array.isArray(d.own) ? d.own : store.own });
    save(); renderQueues(); ownChanged(); $('#bkmsg').textContent = 'Kopian är inläst.';
  } catch { $('#bkmsg').textContent = 'Filen ser inte ut som en kopia från Bostadsjakt.'; }
  e.target.value = '';
});

/* ---------- egna annonser (från webbläsartillägget) ---------- */
function renderOwn() { $('#ownN').textContent = store.own.length; }
function ownChanged() { save(); renderOwn(); renderSources(); renderAreas(); renderList(); }
const ownNum = (v) => { const n = Number(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return v !== '' && v != null && Number.isFinite(n) ? n : null; };
const str = (v) => (v == null || v === '' ? null : String(v));
function importOwn(items) {
    let added = 0;
    for (const x of items) {
      const id = 'egen:' + (x.url || x.address);
      const old = store.own.find((o) => o.id === id);
      const sameAddr = old && old.address === str(x.address);
      const l = {
        id, source: 'egen', siteName: str(x.siteName), kind: 'lägenhet',
        address: str(x.address), area: str(x.area), city: str(x.city) || 'Malmö',
        rooms: ownNum(x.rooms), size: ownNum(x.size), rent: ownNum(x.rent), floor: str(x.floor),
        moveIn: str(x.moveIn), deadline: str(x.deadline), title: str(x.title), url: str(x.url),
        firstSeen: old?.firstSeen || x.savedAt || new Date().toISOString(),
        lat: sameAddr ? old.lat : null, lng: sameAddr ? old.lng : null, geo: sameAddr ? old.geo : 0,
      };
      if (old) Object.assign(old, l); else { store.own.push(l); added++; }
    }
    ownChanged();
    return added;
}
$('#ownImp').addEventListener('change', async (e) => {
  const file = e.target.files[0]; if (!file) return;
  try {
    const d = JSON.parse(await file.text());
    if (d.app !== 'bostadsjakt-egna' || !Array.isArray(d.items)) throw 0;
    const added = importOwn(d.items);
    $('#ownMsg').textContent = `Inläst: ${d.items.length} annonser (${added} nya).`;
    geocodeOwn();
  } catch { $('#ownMsg').textContent = 'Filen ser inte ut som en export från Bostadsjakt-tillägget.'; }
  e.target.value = '';
});
$('#ownClear').addEventListener('click', (e) => {
  const b = e.currentTarget;
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = 'Säker?'; return; }
  store.own = []; ownChanged();
  b.textContent = 'Ta bort alla'; delete b.dataset.sure; $('#ownMsg').textContent = '';
});
// Placera egna annonser på kartan via OpenStreetMaps Nominatim: max 1 anrop/s, en gång per adress.
let geoBusy = false;
async function geocodeOwn() {
  if (geoBusy) return; geoBusy = true;
  for (const l of store.own.filter((x) => x.lat == null && !x.geo && x.address)) {
    try {
      const q = encodeURIComponent(`${l.address}, ${l.city || 'Malmö'}`);
      const r = await (await fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=se&q=${q}`)).json();
      if (r[0]) { l.lat = +r[0].lat; l.lng = +r[0].lon; }
    } catch {}
    l.geo = 1; save(); renderList();
    await new Promise((res) => setTimeout(res, 1100));
  }
  geoBusy = false;
}

/* ---------- fler sajter ---------- */
const card = (s) => `<a href="${safe(s.url)}" target="_blank" rel="noopener"><b>${esc(s.name)} ↗</b><span>${esc(s.note)}</span></a>`;
$('#manual').innerHTML = MANUAL.map(card).join('');
$('#interest').innerHTML = INTEREST.map(card).join('');

/* ---------- start ---------- */
for (const [k, v] of Object.entries(store.filters || {})) {
  const el = form.elements[k]; if (!el) continue;
  if (el.type === 'checkbox') el.checked = !!v; else el.value = v;
}
$('#sort').value = store.sort;
renderQueues();
route();
try {
  const res = await fetch(`data/listings.json?t=${Date.now()}`, { cache: 'no-store' });
  DATA = await res.json();
  $('#updated').textContent = `Uppdaterad ${new Date(DATA.updatedAt).toLocaleString('sv-SE', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
} catch {
  $('#updated').textContent = 'Kunde inte läsa annonserna.';
}
renderSources();
renderOwn();
renderAreas();
renderList();
renderQueues();
syncToggle();
setView(store.view);
geocodeOwn();

const mailKey = 'bostadsjakt.homeq.connection';
let mailRequest;
async function syncMail(repo, token) {
  mailRequest?.abort();
  mailRequest = new AbortController();
  const status = $('#mailStatus');
  if (!/^[\w-]+\/[\w.-]+$/.test(repo)) {
    status.textContent = 'Ange repot som ägare/repo.';
    return;
  }
  status.textContent = 'Hämtar HomeQ-annonser…';
  try {
    const res = await fetch('https://api.github.com/repos/' + repo + '/contents/homeq.json', {
      headers: { Authorization: 'Bearer ' + token, Accept: 'application/vnd.github.raw+json' },
      cache: 'no-store', redirect: 'error', signal: mailRequest.signal,
    });
    if (!res.ok) throw new Error('GitHub svarade ' + res.status + '. Kontrollera repo, lästoken och att homeq.json finns.');
    const feed = await res.json();
    if (!feed.items || typeof feed.items !== 'object' || Array.isArray(feed.items)) throw new Error('Ogiltigt mejlflöde.');
    store.homeqSeen ||= {};
    const incoming = [];
    for (const [id, item] of Object.entries(feed.items)) {
      if (!/^\d+$/.test(id) || !item || typeof item.url !== 'string') continue;
      const url = new URL(item.url);
      if (url.origin !== 'https://www.homeq.se' || !new RegExp('^/lagenhet/' + id + '(?:-|/|$)').test(url.pathname)) continue;
      const cleanUrl = url.origin + url.pathname;
      if (store.homeqSeen[id] && !store.own.some(x => x.url === cleanUrl)) continue;
      incoming.push({ ...item, url: cleanUrl, siteName: 'HomeQ' });
      store.homeqSeen[id] = true;
    }
    const added = importOwn(incoming);
    localStorage.setItem(mailKey, JSON.stringify({ repo, token }));
    $('#mailRepo').value = repo;
    $('#mailToken').value = '';
    status.textContent = 'HomeQ synkat. ' + added + ' nya annonser.';
    geocodeOwn();
  } catch (error) {
    if (error.name !== 'AbortError') status.textContent = 'Synkningen misslyckades. ' + error.message;
  }
}
$('#mailForm').addEventListener('submit', event => {
  event.preventDefault();
  syncMail($('#mailRepo').value.trim(), $('#mailToken').value.trim());
});
$('#mailOff').addEventListener('click', () => {
  mailRequest?.abort();
  localStorage.removeItem(mailKey);
  $('#mailForm').reset();
  $('#mailStatus').textContent = 'HomeQ frånkopplat.';
});
function refreshMail() {
  if (document.hidden) return;
  const connection = JSON.parse(localStorage.getItem(mailKey) || 'null');
  if (connection) syncMail(connection.repo, connection.token);
}
refreshMail();
setInterval(refreshMail, 15 * 60 * 1000);
document.addEventListener('visibilitychange', refreshMail);
