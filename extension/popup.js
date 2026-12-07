// Popupen: läser aktuell flik, låter dig rätta fälten och sparar i chrome.storage.local.
const $ = (s) => document.querySelector(s);
const f = $('#f');
const NUM = ['rooms', 'size', 'rent'];
const toNum = (v) => { const n = Number(String(v).replace(/\s/g, '').replace(',', '.')); return v !== '' && Number.isFinite(n) ? n : null; };
const msg = (t, err) => { $('#msg').textContent = t; $('#msg').classList.toggle('err', !!err); };
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const load = async () => (await chrome.storage.local.get('items')).items || [];
const store = (items) => chrome.storage.local.set({ items });

async function renderList() {
  const items = await load();
  $('#n').textContent = items.length;
  $('#list').innerHTML = items.map((x, i) => `<li><span>${esc(x.address || x.title)}<small>${esc([x.rent && x.rent + ' kr', x.siteName, x.deadline ? 'sök senast ' + x.deadline : 'sista dag saknas'].filter(Boolean).join(' · '))}</small></span><button data-i="${i}" title="Ta bort">✕</button></li>`).join('');
}

async function readTab() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['extract.js'] });
    const d = res?.result;
    if (!d) throw new Error();
    for (const el of f.elements) if (el.name) el.value = d[el.name] ?? '';
    // Markera viktiga fält som inte hittades.
    for (const k of ['address', 'rent', 'rooms', 'size', 'deadline']) f[k].classList.toggle('miss', !f[k].value);
    const items = await load();
    const dup = items.find((x) => x.url === d.url);
    msg(dup ? 'Den här annonsen finns redan i listan. Sparar du igen skrivs den över.' : 'Kontrollera fälten. Röda fält hittades inte.');
  } catch {
    msg('Kunde inte läsa sidan. Fungerar inte på webbläsarens egna sidor.', true);
    f.querySelector('button').disabled = true;
  }
}

f.addEventListener('input', (e) => e.target.classList.remove('miss'));
f.addEventListener('submit', async (e) => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(f));
  for (const k of NUM) d[k] = toNum(d[k]);
  const item = { ...d, city: d.city || 'Malmö', savedAt: new Date().toISOString() };
  const items = await load();
  const i = items.findIndex((x) => x.url === item.url);
  if (i >= 0) items[i] = { ...item, savedAt: items[i].savedAt }; else items.unshift(item);
  await store(items); await renderList();
  msg('Sparad ✓');
});

$('#list').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-i]'); if (!b) return;
  const items = await load(); items.splice(+b.dataset.i, 1);
  await store(items); renderList();
});

$('#dl').addEventListener('click', async () => {
  const items = await load();
  const d = new Date(); const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const blob = new Blob([JSON.stringify({ app: 'bostadsjakt-egna', v: 1, items }, null, 1)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `bostadsjakt-egna-${day}.json` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
});

$('#clear').addEventListener('click', async (e) => {
  if (!e.target.dataset.sure) { e.target.dataset.sure = 1; e.target.textContent = 'Säker?'; return; }
  await store([]); renderList(); e.target.textContent = 'Töm listan'; delete e.target.dataset.sure;
});

renderList();
readTab();
