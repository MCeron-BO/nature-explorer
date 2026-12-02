/* Nature Explorer — prototipo conectado a GBIF e iNaturalist (APIs públicas, sin backend). */
'use strict';

const INAT = 'https://api.inaturalist.org/v1';
const GBIF = 'https://api.gbif.org/v1';
const PLANTAE = 47126;
const RADII = [1, 5, 10, 25, 50];
// v4: el radio se ajusta de 1 en 1 km con los botones − y + de la cabecera.
const KM_MIN = 1, KM_MAX = 50;
// Versión visible en la pantalla de inicio; se actualiza en cada publicación.
const APP_VERSION = '1.0.43';
const DEMO = { lat: -33.4246, lng: -70.6337, label: 'Cerro San Cristóbal, Santiago' };
const MONTHS = ['E', 'F', 'M', 'A', 'M', 'J', 'J', 'A', 'S', 'O', 'N', 'D'];

/* ---------- utilidades ---------- */
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nf = (n) => (n == null ? '—' : Number(n).toLocaleString('es-CL'));
const cap = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '');
const key2 = (name) => String(name || '').toLowerCase().split(/\s+/).slice(0, 2).join(' ');
const ls = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* sin almacenamiento */ } }
};
function dist(a, b) {
  const R = 6371000, t = Math.PI / 180;
  const dLat = (b.lat - a.lat) * t, dLng = (b.lng - a.lng) * t;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}
const fmtDist = (m) => (m == null ? '—' : m < 1000 ? `${Math.round(m)} m` : `${(m / 1000).toLocaleString('es-CL', { maximumFractionDigits: 1 })} km`);
const cache = new Map();
async function getJSON(url, opts) {
  if (!opts && cache.has(url)) return cache.get(url);
  // Corta a los 20 s y reintenta dos veces si iNaturalist responde 429 (límite de solicitudes).
  const p = (async () => {
    for (let i = 0; ; i++) {
      const ctl = new AbortController();
      const tm = setTimeout(() => ctl.abort(), 20000);
      try {
        const r = await fetch(url, Object.assign({}, opts, { signal: ctl.signal }));
        if (r.status === 429 && i < 2) { await new Promise((res) => setTimeout(res, 1500 * (i + 1))); continue; }
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return await r.json();
      } catch (e) {
        throw e.name === 'AbortError' ? new Error('timeout') : e;
      } finally { clearTimeout(tm); }
    }
  })();
  if (!opts) { cache.set(url, p); p.catch(() => cache.delete(url)); }
  return p;
}
let toastT;
/* ---------- sonidos (Web Audio, sin archivos) ---------- */
let audioCtx;
function audio() {
  audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}
// Los navegadores solo permiten sonido después de un toque: se desbloquea con el primero.
document.addEventListener('pointerdown', () => { try { audio(); } catch { /* sin audio */ } }, { once: true });
function vibrate(p) { try { navigator.vibrate?.(p); } catch { /* sin vibración */ } }
const SFX = {
  // [tipo, frecuencia inicial, final (0 = fija), inicio s, duración s, volumen]
  capture: [['sine', 220, 880, 0, 0.22, 0.5], ['triangle', 1046.5, 0, 0.18, 0.25, 0.6], ['triangle', 1318.5, 0, 0.26, 0.25, 0.6], ['triangle', 1568, 0, 0.34, 0.25, 0.6], ['triangle', 2093, 0, 0.42, 0.6, 0.6], ['sine', 4186, 0, 0.5, 0.4, 0.12]],
  tibio: [['sine', 660, 0, 0, 0.12, 0.35], ['sine', 880, 0, 0.14, 0.16, 0.35]],
  caliente: [['square', 740, 0, 0, 0.08, 0.18], ['square', 988, 0, 0.1, 0.08, 0.18], ['square', 1319, 0, 0.2, 0.14, 0.2]],
  ardiendo: [['sawtooth', 300, 1200, 0, 0.25, 0.18], ['square', 1319, 0, 0.26, 0.07, 0.2], ['square', 1568, 0, 0.34, 0.07, 0.2], ['square', 1976, 0, 0.42, 0.18, 0.22]],
  aqui: [['triangle', 1047, 0, 0, 0.1, 0.4], ['triangle', 1319, 0, 0.08, 0.1, 0.4], ['triangle', 1568, 0, 0.16, 0.1, 0.4], ['triangle', 2093, 0, 0.24, 0.1, 0.4], ['triangle', 2637, 0, 0.32, 0.35, 0.4], ['sine', 3136, 0, 0.4, 0.3, 0.15]],
  xp: [['square', 988, 0, 0, 0.07, 0.2], ['square', 1319, 0, 0.07, 0.18, 0.2]],
  levelup: [['triangle', 523, 0, 0, 0.14, 0.5], ['triangle', 659, 0, 0.14, 0.14, 0.5], ['triangle', 784, 0, 0.28, 0.14, 0.5], ['triangle', 1047, 0, 0.42, 0.5, 0.55], ['sine', 1568, 0, 0.42, 0.5, 0.2]],
  badge: [['sine', 1568, 0, 0, 0.12, 0.35], ['sine', 2093, 0, 0.1, 0.12, 0.35], ['sine', 2637, 0, 0.2, 0.4, 0.35]],
  pop: [['sine', 420, 760, 0, 0.09, 0.3]],
  // Animación de captura: lanzar la semilla, absorber la planta y cada sacudida.
  toss: [['sine', 260, 1300, 0, 0.32, 0.22]],
  absorb: [['triangle', 1600, 220, 0, 0.3, 0.3], ['sine', 2400, 0, 0, 0.12, 0.1]],
  wobble: [['sine', 190, 120, 0, 0.12, 0.45]]
};
function sfx(name) {
  if (settings.sound === false || !SFX[name]) return;
  try {
    const ctx = audio();
    const t0 = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.value = 0.35;
    out.connect(ctx.destination);
    for (const [type, f0, f1, start, dur, vol] of SFX[name]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(f0, t0 + start);
      if (f1) o.frequency.exponentialRampToValueAtTime(f1, t0 + start + dur);
      g.gain.setValueAtTime(0.0001, t0 + start);
      g.gain.exponentialRampToValueAtTime(vol, t0 + start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + start + dur);
      o.connect(g).connect(out);
      o.start(t0 + start); o.stop(t0 + start + dur + 0.05);
    }
  } catch { /* sin audio en este navegador */ }
}
function playCaptureSound() { sfx('capture'); if (settings.sound !== false) vibrate([40, 60, 80]); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2600); }
const photoUrl = (p, size = 'medium') => (p ? (p[`${size}_url`] || p.url || '').replace('square', size) : '');
const today = () => new Date().toISOString().slice(0, 10);

const I = {
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>',
  x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
  leaf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 19c0-8 5-14 15-14 0 10-6 15-14 15"/><path d="M5 19 13 11"/></svg>',
  cam: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>',
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>',
  check: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg>',
  globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.5 3 14.5 0 18M12 3c-3 3.5-3 14.5 0 18"/></svg>',
  dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4v11M7 10l5 5 5-5M5 20h14"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/></svg>',
  pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/></svg>',
  ai: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5 18 18M18 6l-2.5 2.5M8.5 15.5 6 18"/></svg>',
  ext: '<svg viewBox="0 0 24 24" aria-hidden="true" style="width:14px;height:14px"><path d="M14 4h6v6M20 4l-9 9M18 14v5H5V6h5"/></svg>',
  lock: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>',
  img: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 16 5-5 4 4 3-3 6 6"/></svg>',
  right: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
  up: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 15 7-7 7 7"/></svg>',
  down: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 9 7 7 7-7"/></svg>',
  flower: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="2.5"/><path d="M12 9.5C10 6 10.5 3.5 12 3c1.5.5 2 3 0 6.5zM12 14.5c2 3.5 1.5 6 0 6.5-1.5-.5-2-3 0-6.5zM9.5 12C6 14 3.5 13.5 3 12c.5-1.5 3-2 6.5 0zM14.5 12c3.5-2 6-1.5 6.5 0-.5 1.5-3 2-6.5 0z"/></svg>',
  shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 5 6v5c0 5 3.5 8.5 7 10 3.5-1.5 7-5 7-10V6z"/><path d="M12 8v5M12 16v.5"/></svg>',
  peaks: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 19 6-10 4 6 2-3 6 7z"/></svg>',
  paw: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="7" cy="9" r="1.8"/><circle cx="11" cy="6" r="1.8"/><circle cx="15" cy="6.5" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M8 16c0-3 2-5 4-5s4 2 4 5c0 2-1.5 3-4 3s-4-1-4-3z"/></svg>',
  mush: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12c0-5 4-8 9-8s9 3 9 8z"/><path d="M10 12v6c0 1.5 1 2 2 2s2-.5 2-2v-6"/></svg>',
  edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16z"/><path d="m13.5 6.5 4 4"/></svg>',
  cal: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5c3-1.5 5.5-1.5 8 0v14c-2.5-1.5-5-1.5-8 0zM12 5c2.5-1.5 5-1.5 8 0v14c-3-1.5-5.5-1.5-8 0z"/></svg>',
  filter: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M7 12h10M10 18h4"/></svg>',
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/></svg>',
  target: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/></svg>'
};
const thumb = (url, cls = '') => `<div class="thumb ${cls}" style="${url ? `background-image:url('${esc(url)}')` : ''}">${url ? '' : I.leaf}</div>`;

/* ---------- estado ---------- */
// La v4 usa claves propias (nx4.*) para no mezclar datos con las otras versiones en el mismo dominio.
const settings = Object.assign({ demo: true, lat: DEMO.lat, lng: DEMO.lng, label: DEMO.label, radius: 5, capture: 50, approach: 250, token: '', avatar: '🧑', sound: true, tabsHidden: false, recentN: 3 }, ls.get('nx4.settings', {}));
// Especies recientes que se muestran en Nuevo registro: entre 3 y 6 (por defecto 3).
const RECENT_MIN = 3, RECENT_MAX = 6;
const recentN = () => Math.min(RECENT_MAX, Math.max(RECENT_MIN, Math.round(Number(settings.recentN)) || RECENT_MIN));
// Qué opciones muestra la barra inferior; «Más» siempre queda, porque desde ahí se vuelven a activar.
settings.tabs = Object.assign({ mapa: true, especies: true, nuevo: true, herbario: true, coleccion: true }, settings.tabs);
// El zorro ya no existe como avatar: quien lo tenía guardado pasa a la persona.
if (settings.avatar === '🦊') settings.avatar = '🧑';
const S = {
  pos: { lat: settings.lat, lng: settings.lng },
  posLabel: settings.label,
  radius: settings.radius,
  loading: false,
  error: null,
  species: [],
  counts: { total: 0, native: 0, endemic: 0, threatened: 0 },
  points: [],
  nearest: null,
  filter: 'todas',
  q: '',
  sheet: ['min', 'mid', 'open'].includes(settings.sheet) ? settings.sheet : 'min',
  selected: null,
  dlFmt: 'csv',
  capture: null,
  nuevo: null,
  colTab: 'coleccion',
  ficha: null,
  collection: ls.get('nx4.collection', []),
  area: { lat: settings.lat, lng: settings.lng },
  band: null
};
const saveSettings = () => ls.set('nx4.settings', Object.assign(settings, { lat: S.pos.lat, lng: S.pos.lng, label: S.posLabel, radius: S.radius }));
// Fotos de los registros: van en IndexedDB (mucho espacio y guardadas como imagen), no dentro de localStorage
// (unos 5 MB y como texto). En memoria cada registro tiene userPhoto como URL lista para mostrar (blob:);
// en localStorage solo queda la referencia «ph». Sin IndexedDB, la foto sigue dentro del registro, como antes.
const PH_DB = 'nx4-photos', PH_STORE = 'photos';
let phDbP = null, phLastOk = true, phPersistAsked = false, phGcT = 0, phFullT = 0;
const phBusy = new Set();
const isData = (u) => typeof u === 'string' && u.startsWith('data:');
function phDb() {
  if (!phDbP) {
    phDbP = new Promise((res, rej) => {
      if (!window.indexedDB) { rej(new Error('sin IndexedDB')); return; }
      const r = indexedDB.open(PH_DB, 1);
      r.onupgradeneeded = () => r.result.createObjectStore(PH_STORE);
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('IndexedDB bloqueado'));
    });
    phDbP.catch(() => { /* queda como antes: fotos dentro del registro */ });
  }
  return phDbP;
}
async function phTx(mode, fn) {
  const db = await phDb();
  return new Promise((res, rej) => {
    const t = db.transaction(PH_STORE, mode, { durability: 'strict' }), req = fn(t.objectStore(PH_STORE));
    t.oncomplete = () => res(req?.result);
    t.onerror = t.onabort = () => rej(t.error || new Error('No se pudo guardar la foto'));
  });
}
function dataToBlob(d) {
  const i = d.indexOf(','), bin = atob(d.slice(i + 1)), u = new Uint8Array(bin.length);
  for (let k = 0; k < bin.length; k++) u[k] = bin.charCodeAt(k);
  return new Blob([u], { type: (d.slice(5, i).split(';')[0]) || 'image/jpeg' });
}
// Escribe los registros sin las fotos ya guardadas en IndexedDB. Devuelve false si no hubo espacio.
function writeCollection() {
  const rows = S.collection.map((o) => {
    const r = { ...o };
    if (r.ph && (r.userPhoto == null || String(r.userPhoto).startsWith('blob:'))) delete r.userPhoto;
    else { delete r.ph; if (String(r.userPhoto || '').startsWith('blob:')) delete r.userPhoto; }
    return r;
  });
  try { localStorage.setItem('nx4.collection', JSON.stringify(rows)); phLastOk = true; } catch { phLastOk = false; }
  return phLastOk;
}
function phFull() {
  if (Date.now() - phFullT < 8000) return;
  phFullT = Date.now();
  toast('Sin espacio en este teléfono: el último cambio no quedó guardado. Libera espacio o exporta y elimina registros antiguos.');
}
// Pasa a IndexedDB las fotos que aún están como texto (registros nuevos y, la primera vez, todas las antiguas).
async function phFlush(list) {
  list.forEach((o) => phBusy.add(o));
  let stored = 0, i = 0;
  try {
    for (; i < list.length; i++) {
      const o = list[i], data = o.userPhoto;
      try {
        const key = `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`, blob = dataToBlob(data);
        await phTx('readwrite', (st) => st.put(blob, key));
        // Si la foto cambió mientras se guardaba, la copia queda huérfana y la limpieza la borra.
        if (o.userPhoto === data) { o.ph = key; o.userPhoto = URL.createObjectURL(blob); stored++; }
      } finally { phBusy.delete(o); }
    }
  } catch { /* sin IndexedDB o sin espacio: esas fotos quedan dentro del registro */ }
  list.slice(i).forEach((o) => phBusy.delete(o));
  if (!writeCollection()) phFull();
  if (stored) { phAskPersist(); phGcSoon(); }
}
function saveCollection() {
  const pending = S.collection.filter((o) => isData(o.userPhoto) && !phBusy.has(o));
  const ok = writeCollection();
  syncCaptured();
  if (pending.length) phFlush(pending);
  else if (!ok && !phBusy.size) phFull();
  phGcSoon();
}
// Pide al navegador no borrar estos datos cuando el teléfono se queda sin espacio.
function phAskPersist() {
  if (phPersistAsked) return;
  phPersistAsked = true;
  navigator.storage?.persist?.().catch(() => {});
}
// Borra de IndexedDB las fotos que ningún registro usa (registros eliminados o fotos cambiadas).
function phGcSoon() { clearTimeout(phGcT); phGcT = setTimeout(phGc, 3000); }
async function phGc() {
  if (phBusy.size) { phGcSoon(); return; }
  if (!phLastOk) return; // lo guardado aún podría usar fotos que en memoria ya no están
  try {
    const used = new Set(S.collection.flatMap((o) => [o.ph, o.phHi]).filter(Boolean));
    const keys = await phTx('readonly', (st) => st.getAllKeys());
    const del = (keys || []).filter((k) => !used.has(k));
    if (del.length && !phBusy.size) await phTx('readwrite', (st) => { del.forEach((k) => st.delete(k)); });
  } catch { /* sin IndexedDB */ }
}
// Al abrir: carga las fotos de IndexedDB y, si quedan fotos como texto (versiones anteriores), las migra.
async function phLoad() {
  const need = S.collection.filter((o) => o.ph && !o.userPhoto);
  if (need.length) {
    try {
      const db = await phDb();
      await new Promise((res, rej) => {
        const t = db.transaction(PH_STORE, 'readonly'), st = t.objectStore(PH_STORE);
        need.forEach((o) => { const r = st.get(o.ph); r.onsuccess = () => { if (r.result instanceof Blob) o.userPhoto = URL.createObjectURL(r.result); }; });
        t.oncomplete = res;
        t.onerror = t.onabort = () => rej(t.error);
      });
      renderPhotoPins();
      if (['inicio', 'coleccion', 'herbario', 'nuevo'].includes(route().name)) show();
    } catch { /* sin IndexedDB: se muestra la foto de iNaturalist */ }
  }
  if (S.collection.some((o) => isData(o.userPhoto))) saveCollection();
  else phGcSoon();
}
// Alias: apodos tuyos por especie (id de iNaturalist o, si no tiene, nombre científico). Solo en este teléfono.
let aliases = ls.get('nx4.aliases', []);
const saveAliases = () => ls.set('nx4.aliases', aliases);

/* ---------- juego: XP, niveles, rareza y logros ---------- */
// Foto de la cara como avatar: se guarda aparte (no en los ajustes, que se escriben a cada paso) y solo en este teléfono.
let avPhoto = ls.get('nx4.avatarPhoto', '');
const avIsPhoto = () => settings.avatar === 'foto' && !!avPhoto;
const avHtml = () => (avIsPhoto() ? `<img class="avi" src="${avPhoto}" alt="">` : settings.avatar === 'foto' ? '🧑' : settings.avatar);
const AVATARS = ['🧑', '👩', '👨', '🐸', '🦉', '🐝', '🦎', '🐢', '🐼', '🐙', '🦋', '🐞'];
const LEVELS = ['Semilla', 'Brote', 'Raíz', 'Tallo', 'Follaje', 'Floración', 'Fruto', 'Bosque maduro'];
const game = Object.assign({ xp: 0, badges: [] }, ls.get('nx4.game', {}));
const saveGame = () => ls.set('nx4.game', game);
function levelInfo(xp = game.xp) {
  // Nivel n empieza en 50·n·(n−1) XP: 0, 100, 300, 600, 1000…
  let lv = 1;
  while (lv < LEVELS.length && xp >= 50 * lv * (lv + 1)) lv++;
  const base = 50 * (lv - 1) * lv, next = 50 * lv * (lv + 1);
  return { lv, title: LEVELS[lv - 1], base, next, max: lv === LEVELS.length, pct: lv === LEVELS.length ? 100 : Math.round(((xp - base) / (next - base)) * 100) };
}
const RARITY = [
  { id: 'comun', name: 'Común', stars: 1, xp: 0, color: '#8BA394' },
  { id: 'poco', name: 'Poco común', stars: 2, xp: 10, color: '#3E9B6A' },
  { id: 'rara', name: 'Rara', stars: 3, xp: 25, color: '#2D7FB8' },
  { id: 'epica', name: 'Muy rara', stars: 4, xp: 50, color: '#7A5BC4' },
  { id: 'leyenda', name: 'Excepcional', stars: 5, xp: 100, color: '#B8860B' }
];
// La rareza se basa en datos reales: cuántos registros hay en tu zona y si es endémica o amenazada.
function rarity(sp) {
  if (!sp) return RARITY[0];
  const n = (sp.inatCount || 0) + (sp.gbifCount || 0);
  if ((sp.threatened && sp.endemic) || (n > 0 && n <= 2)) return RARITY[4];
  if (sp.threatened || (n > 0 && n <= 5)) return RARITY[3];
  if (sp.endemic || (n > 0 && n <= 15)) return RARITY[2];
  if (n > 0 && n <= 40) return RARITY[1];
  return RARITY[0];
}
function rarityWhy(sp) {
  const n = (sp.inatCount || 0) + (sp.gbifCount || 0);
  const bits = [];
  if (sp.endemic) bits.push('es <b>endémica</b>: solo vive naturalmente en esta región del mundo');
  if (sp.threatened) bits.push('está <b>amenazada</b>: podría desaparecer si no la cuidamos');
  if (n) bits.push(`tiene <b>${nf(n)} registro${n === 1 ? '' : 's'}</b> en tu zona`);
  return bits.length ? `¿Por qué es ${rarity(sp).name.toLowerCase()}? Porque ${bits.join(', y ')}.` : '';
}
const stars = (r) => '★'.repeat(r.stars) + '☆'.repeat(5 - r.stars);
const rarBadge = (sp) => { const r = rarity(sp); return `<span class="rar" style="--rc:${r.color}">${stars(r)} ${r.name}</span>`; };
const BADGES = [
  { id: 'primera', icon: '🌱', name: 'Primer hallazgo', desc: 'Tu primera especie capturada' },
  { id: 'cinco', icon: '🍃', name: 'Cinco especies', desc: '5 especies distintas' },
  { id: 'diez', icon: '🌳', name: 'Diez especies', desc: '10 especies distintas' },
  { id: 'endemica', icon: '📍', name: 'Especie endémica', desc: 'Una especie que solo vive aquí' },
  { id: 'amenazada', icon: '🛡️', name: 'Especie amenazada', desc: 'Registraste una especie en riesgo' },
  { id: 'leyenda', icon: '✦', name: 'Hallazgo excepcional', desc: 'Una especie de rareza 5' },
  { id: 'validador', icon: '📷', name: 'Tres validaciones', desc: '3 observaciones con foto' },
  { id: 'pionero', icon: '⭐', name: 'Nuevo registro local', desc: 'Primera de su especie en tu zona' },
  { id: 'mapa', icon: '🌎', name: 'Ampliación de rango', desc: 'Una especie fuera de su rango conocido' }
];
let xpPopT;
function addXP(amount, why) {
  if (!amount) return;
  const before = levelInfo().lv;
  game.xp += amount;
  saveGame();
  const pop = $('#xp-pop');
  pop.textContent = `+${amount} XP`;
  pop.classList.remove('on'); void pop.offsetWidth; pop.classList.add('on');
  clearTimeout(xpPopT); xpPopT = setTimeout(() => pop.classList.remove('on'), 1600);
  const after = levelInfo();
  if (after.lv > before) {
    refreshAvatar();
    setTimeout(() => { sfx('levelup'); vibrate([60, 40, 60, 40, 120]); toast(`Subiste al nivel ${after.lv}: ${after.title}`); }, 700);
  } else if (why) {
    sfx('xp');
  }
  renderHud();
}
function checkBadges(sp) {
  const col = S.collection;
  const distinct = new Set(col.map((c) => c.taxonId)).size;
  const has = (st) => col.filter((c) => c.status === st).length;
  const earn = [];
  const want = (id, cond) => { if (cond && !game.badges.includes(id)) earn.push(id); };
  want('primera', col.length >= 1);
  want('cinco', distinct >= 5);
  want('diez', distinct >= 10);
  want('endemica', sp?.endemic);
  want('amenazada', sp?.threatened);
  want('leyenda', sp && rarity(sp).id === 'leyenda');
  want('validador', has('validada') >= 3);
  want('pionero', has('nuevo_local') >= 1);
  want('mapa', has('ampliacion') >= 1);
  earn.forEach((id, i) => {
    game.badges.push(id);
    const b = BADGES.find((x) => x.id === id);
    setTimeout(() => { sfx('badge'); toast(`Logro desbloqueado: ${b.icon} ${b.name}`); }, 1800 + i * 2200);
  });
  if (earn.length) saveGame();
}
function renderHud() {
  const h = $('#hud');
  if (!h) return;
  const L = levelInfo();
  h.innerHTML = `<span class="av">${avHtml()}</span><span class="meta"><b>Nivel ${L.lv} · ${L.title}</b><span class="xpbar"><i style="width:${L.pct}%"></i></span></span><small>${nf(game.xp)} XP</small>`;
}

/* ---------- datos del entorno ---------- */
async function loadArea() {
  S.area = { lat: S.pos.lat, lng: S.pos.lng };
  const { lat, lng } = S.area;
  const r = S.radius;
  const seq = (loadArea.seq = (loadArea.seq || 0) + 1);
  S.loading = true; S.error = null; renderSheet(); renderEspecies();
  const base = `lat=${lat}&lng=${lng}&radius=${r}&iconic_taxa=Plantae&quality_grade=research&locale=es`;
  const sc = (extra = '') => getJSON(`${INAT}/observations/species_counts?${base}${extra}&per_page=500`);
  try {
    const [all, nat, end, thr, near, wide, gb] = await Promise.all([
      sc(), sc('&native=true'), sc('&endemic=true'), sc('&threatened=true'),
      getJSON(`${INAT}/observations?lat=${lat}&lng=${lng}&radius=${Math.min(r, 1)}&iconic_taxa=Plantae&quality_grade=research&per_page=200&locale=es`),
      r > 1 ? getJSON(`${INAT}/observations?${base}&per_page=200`) : Promise.resolve({ results: [] }),
      getJSON(`${GBIF}/occurrence/search?geoDistance=${lat},${lng},${r}km&kingdomKey=6&hasCoordinate=true&hasGeospatialIssue=false&limit=300&facet=speciesKey&facetLimit=2000`).catch(() => null)
    ]);
    if (seq !== loadArea.seq) return;
    const ids = (res) => new Set(res.results.map((x) => x.taxon.id));
    const natS = ids(nat), endS = ids(end), thrS = ids(thr);
    const byKey = new Map();
    for (const { count, taxon: t } of all.results) {
      byKey.set(key2(t.name), {
        id: String(t.id), inatId: t.id, sci: t.name, common: cap(t.preferred_common_name), rank: t.rank,
        photo: photoUrl(t.default_photo, 'square'), photoM: photoUrl(t.default_photo, 'medium'), attr: t.default_photo?.attribution || '',
        inatCount: count, gbifCount: 0, gbifKey: null, family: '', dist: null, at: null,
        native: natS.has(t.id), endemic: endS.has(t.id), threatened: thrS.has(t.id),
        status: t.conservation_status?.status?.toUpperCase() || '', introduced: false
      });
    }
    const points = [];
    const seen = new Set();
    for (const o of [...near.results, ...wide.results]) {
      if (seen.has(o.id) || !o.geojson || !o.taxon) continue;
      seen.add(o.id);
      const [olng, olat] = o.geojson.coordinates;
      points.push({ src: 'inat', lat: olat, lng: olng, k: key2(o.taxon.name), url: o.uri });
    }
    if (gb) {
      const fc = new Map((gb.facets?.[0]?.counts || []).map((c) => [String(c.name), c.count]));
      for (const o of gb.results) {
        if (!o.species || o.decimalLatitude == null) continue;
        const k = key2(o.species);
        let sp = byKey.get(k);
        if (!sp) {
          sp = { id: `g${o.speciesKey}`, inatId: null, sci: o.species, common: o.vernacularName || '', photo: '', photoM: '', attr: '', inatCount: 0, gbifCount: 0, gbifKey: o.speciesKey, family: o.family || '', dist: null, at: null, native: false, endemic: false, threatened: false, status: '', gbifOnly: true };
          byKey.set(k, sp);
        }
        sp.gbifKey = sp.gbifKey || o.speciesKey;
        sp.family = sp.family || o.family || '';
        sp.gbifCount = fc.get(String(o.speciesKey)) || sp.gbifCount || 1;
        points.push({ src: 'gbif', lat: o.decimalLatitude, lng: o.decimalLongitude, k, url: `https://www.gbif.org/occurrence/${o.key}` });
      }
      S.gbifTotal = gb.count;
      S.gbifSpecies = fc.size;
    }
    S.inatTotal = all.total_results;
    let nearest = null;
    for (const p of points) {
      const sp = byKey.get(p.k);
      if (!sp) continue;
      p.sp = sp;
      const d = dist(S.pos, p);
      if (sp.dist == null || d < sp.dist) { sp.dist = d; sp.at = { lat: p.lat, lng: p.lng }; }
      if (!nearest || d < nearest.d) nearest = { d, sp, lat: p.lat, lng: p.lng };
    }
    S.species = [...byKey.values()].sort((a, b) => (a.dist ?? 1e12) - (b.dist ?? 1e12) || (b.inatCount + b.gbifCount) - (a.inatCount + a.gbifCount));
    S.points = points;
    S.nearest = nearest;
    S.counts = { total: S.species.length, native: nat.total_results, endemic: end.total_results, threatened: thr.total_results };
    S.offline = false;
  } catch (e) {
    if (seq !== loadArea.seq) return;
    if (!restoreFromZone()) S.error = navigator.onLine ? 'No se pudo consultar GBIF / iNaturalist. Revisa tu conexión e inténtalo de nuevo.' : 'Sin conexión y sin zona guardada. Guarda una zona antes de salir a terreno (Más › Mapa sin conexión).';
    console.error(e);
  }
  S.loading = false;
  S.band = null;
  if (S.sim) addSimPoints();
  renderSheet(); renderPoints(); renderNear(); renderEspecies();
  radarCheck(true);
  renderOfflineBadge();
  if (route().name === 'coleccion') renderColeccion();
}
const findSp = (id) => S.species.find((s) => s.id === id) || S.ficha?.sp || S.collection.find((c) => c.id === id);

/* ---------- mapa ---------- */
let map, circle, userMarker, pointsLayer, selRing, selLine, baseLayers;
function toggleLayer() {
  if (!map) return;
  const next = settings.layer === 'topo' ? 'sat' : 'topo';
  map.removeLayer(baseLayers[settings.layer === 'topo' ? 'topo' : 'sat']);
  baseLayers[next].addTo(map);
  baseLayers[next].bringToBack?.();
  settings.layer = next;
  saveSettings();
  sfx('pop');
  toast(next === 'topo' ? 'Mapa topográfico' : 'Mapa satelital');
}
// Menú «Más» de la barra inferior: perfil, ajustes, créditos e inicio.
function openMore() {
  const L = levelInfo();
  openModal(`<div class="top"><h2>Más</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <button class="hud" data-act="profile" style="flex:none" aria-label="Ver tu perfil y logros"><span class="av">${avHtml()}</span><span class="meta"><b>Nivel ${L.lv} · ${L.title}</b><span class="xpbar"><i style="width:${L.pct}%"></i></span></span><small>${nf(game.xp)} XP</small></button>
    <div class="menu">
      <button data-act="profile">${I.star}<span>Perfil, avatar y logros</span>${I.right}</button>
      <button data-act="guide-start">${I.book}<span>Guía de uso (recorrido interactivo)</span>${I.right}</button>
      <button data-act="open-settings">${I.filter}<span>Ajustes: ubicación, sonido e IA</span>${I.right}</button>
      <button data-act="credits">${I.book}<span>Créditos del mapa y los datos</span>${I.right}</button>
      <button data-act="offline">${I.dl}<span>Mapa sin conexión</span>${I.right}</button>
      <button data-act="tabs-config">${I.filter}<span>Personalizar la barra inferior</span>${I.right}</button>
      <a href="#inicio">${I.leaf}<span>Volver a elegir reino</span>${I.right}</a>
    </div>`);
}
function initMap() {
  if (map) return;
  // Sin franja de atribución: los créditos de las imágenes (exigidos por Esri) están en «Más › Créditos del mapa».
  // zoomSnap fino para que el círculo de cada kilómetro encaje ajustado en pantalla.
  map = L.map('map', { zoomControl: false, attributionControl: false, preferCanvas: true, zoomSnap: 0.25, zoomDelta: 0.5 }).setView([S.pos.lat, S.pos.lng], 14);
  baseLayers = {
    sat: L.layerGroup([
      L.tileLayer(TILE_URLS.sat, { maxZoom: 19, crossOrigin: true }),
      L.tileLayer(TILE_URLS.lbl, { maxZoom: 19, opacity: 0.8, crossOrigin: true })
    ]),
    topo: L.tileLayer(TILE_URLS.topo, { maxZoom: 19, crossOrigin: true })
  };
  baseLayers[settings.layer === 'topo' ? 'topo' : 'sat'].addTo(map);
  pointsLayer = L.layerGroup().addTo(map);
  circle = L.circle([S.area.lat, S.area.lng], { radius: S.radius * 1000, color: '#2FA35A', weight: 2, fillColor: '#5BC27C', fillOpacity: 0.22 }).addTo(map);
  userMarker = L.marker([S.pos.lat, S.pos.lng], { icon: avatarIcon(), zIndexOffset: 2000, draggable: settings.demo, autoPan: true }).addTo(map);
  // En modo prueba el avatar se arrastra para "caminar"; con GPS real lo mueve tu posición.
  let dragT = 0;
  userMarker.on('drag', (e) => { const now = Date.now(); if (now - dragT > 120) { dragT = now; movePlayer(e.latlng.lat, e.latlng.lng, false); } });
  userMarker.on('dragend', () => { const ll = userMarker.getLatLng(); movePlayer(ll.lat, ll.lng, true); });
  map.on('movestart', () => $('#crosshair').classList.add('on'));
  map.on('moveend', () => setTimeout(() => $('#crosshair').classList.remove('on'), 900));
  map.on('click', () => { selectPoint(null); hideMapSearch(); });
  map.on('contextmenu', (e) => moveAvatarTo(e.latlng.lat, e.latlng.lng));
  // La leyenda «Capturada» de los pines crece con el zoom (texto nítido, sin escalar imagen); muy lejos se oculta.
  const gotZoom = () => { const z = map.getZoom(), c = map.getContainer(); c.dataset.gz = z < 13 ? '0' : z < 15 ? '1' : z < 17 ? '2' : '3'; };
  map.on('zoomend', gotZoom); gotZoom();
  fitRadius();
  renderPoints();
  renderPhotoPins();
}
function avatarIcon() {
  return L.divIcon({ className: '', html: `<div class="avatar-pin ${settings.demo ? 'drag' : ''}"><i></i><span>${avHtml()}</span><em>${levelInfo().lv}</em>${settings.demo ? '<b>Arrastra para moverte</b>' : ''}</div>`, iconSize: [52, 52], iconAnchor: [26, 26] });
}
function refreshAvatar() {
  if (!userMarker) return;
  userMarker.setIcon(avatarIcon());
  if (userMarker.dragging) settings.demo ? userMarker.dragging.enable() : userMarker.dragging.disable();
}
// Mueve al jugador. Si se aleja mucho del centro de la zona consultada, recarga las especies alrededor.
function movePlayer(lat, lng, final) {
  S.pos = { lat, lng };
  if (userMarker && !final) userMarker.setLatLng([lat, lng]);
  if (userMarker && final) userMarker.setLatLng([lat, lng]);
  radarCheck(false);
  if (S.selected) renderNear();
  if (!final) return;
  if (dist(S.pos, S.area) > S.radius * 1000 * 0.4) {
    S.posLabel = settings.demo ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : S.posLabel;
    if (circle) circle.setLatLng([lat, lng]);
    renderRadii();
    loadArea();
  }
  saveSettings();
}
// Especies ya capturadas (por su id de iNaturalist): en el mapa se marcan y no se pueden volver a capturar
// hasta que se elimine su captura.
const capturedIds = () => new Set(S.collection.filter((c) => c.kind === 'captura' && c.taxonId).map((c) => c.taxonId));
const isCaptured = (sp, ids = capturedIds()) => !!sp?.inatId && ids.has(sp.inatId);
let capKey = null;
// Al guardar la colección: si cambió qué especies están capturadas, se redibujan los íconos del mapa.
function syncCaptured() {
  const k = [...capturedIds()].sort().join(',');
  if (k === capKey) return;
  const first = capKey === null;
  capKey = k;
  if (first) return;
  renderPoints();
  if (S.selected) renderNear();
  radarCheck(true);
}
function nearestPoint() {
  let best = null;
  const got = capturedIds();
  for (const p of S.points) {
    if (!p.sp || isCaptured(p.sp, got)) continue;
    const d = dist(S.pos, p);
    if (!best || d < best.d) best = { p, d };
  }
  return best;
}
/* Aro de proximidad: avisa con luz, sonido y vibración al acercarte a una planta y habilita «Capturar».
   Umbrales (m): «Acercándote» desde settings.approach, «Muy cerca» a un tercio del camino y captura en settings.capture.
   El aro se llena según la distancia real: vacío en el umbral de aviso y completo en el radio de captura. */
S.gps = { state: settings.demo ? 'demo' : 'buscando', acc: null, at: 0 };
const proxT = () => { const C = settings.capture, A = Math.max(settings.approach || 250, C * 2); return { C, A, V: Math.round(C + (A - C) * 0.35) }; };
const PROX = {
  lejos: { label: 'Lejos' },
  cerca: { label: 'Acercándote', sfx: 'tibio', vib: [40] },
  muy: { label: 'Muy cerca', sfx: 'caliente', vib: [60, 40, 60] },
  aqui: { label: '¡Al alcance!', sfx: 'aqui', vib: [80, 50, 80, 50, 160] }
};
const PROX_ORDER = ['lejos', 'cerca', 'muy', 'aqui'];
// Para capturar con GPS real, el error de la lectura no puede superar el radio de captura (ni 30 m si el radio es menor).
const gpsOkFor = () => settings.demo || (S.gps.state === 'ok' && S.gps.acc != null && S.gps.acc <= Math.max(30, settings.capture));
const GPS_WARN = {
  buscando: () => ['Buscando señal GPS…', 'Espera unos segundos'],
  impreciso: () => [`GPS impreciso (±${S.gps.acc} m)`, 'Busca cielo abierto para capturar'],
  perdido: () => ['Sin señal GPS', 'Se usa tu última ubicación'],
  denegado: () => ['GPS bloqueado', 'Permite la ubicación en el navegador']
};
function radarCheck(silent) {
  const el = $('#radar');
  const selOk = S.selected?.sp && !isCaptured(S.selected.sp);
  const n = S.loading ? null : selOk ? { p: S.selected, d: dist(S.pos, S.selected) } : nearestPoint();
  if (!n) { el.hidden = true; S.prox = null; S.band = null; placeFloating(); return; }
  const { C, A, V } = proxT();
  const prev = S.prox?.p === n.p ? S.prox : null;
  if (S.capErr && S.capErr !== n.p) S.capErr = null;
  // Histéresis: una vez al alcance, sigue así hasta alejarse un poco más allá del radio (el GPS oscila unos metros).
  const inside = n.d <= C || (prev?.state === 'aqui' && n.d <= C + Math.max(5, C * 0.2));
  // Con GPS real se piden dos lecturas precisas seguidas dentro del radio antes de habilitar «Capturar».
  const okNow = gpsOkFor(), fixN = S.gps.n || 0;
  const inFix = inside && okNow ? (prev?.inFix ?? fixN) : null;
  const ready = inside && okNow && (settings.demo || fixN - inFix >= 1);
  const state = ready ? 'aqui' : n.d <= V ? 'muy' : n.d <= A ? 'cerca' : 'lejos';
  const pr = ready ? 1 : Math.min(0.96, Math.max(0, (A - n.d) / (A - C)));
  S.prox = { p: n.p, d: n.d, state, inFix, pr };
  const rank = PROX_ORDER.indexOf(state), prevRank = PROX_ORDER.indexOf(S.band);
  if (!silent && S.band && rank > prevRank && PROX[state].sfx) { sfx(PROX[state].sfx); vibrate(PROX[state].vib); }
  const fresh = state === 'aqui' && S.band !== 'aqui';
  S.band = state;
  renderProx(el, fresh);
  document.querySelectorAll('.pm.hot').forEach((x) => x.classList.remove('hot'));
  if (rank >= 2) markerFor(n.p)?.getElement()?.querySelector('.pm')?.classList.add('hot');
  placeFloating();
}
function renderProx(el, fresh) {
  const x = S.prox, sp = x.p.sp;
  if (!el.firstElementChild) {
    el.innerHTML = `<button class="prox-ring" data-act="prox-go"><svg viewBox="0 0 56 56" aria-hidden="true"><defs><mask id="prox-m"><circle class="prox-mk" cx="28" cy="28" r="24" pathLength="100"/></mask></defs><circle class="trk" cx="28" cy="28" r="24" pathLength="120"/><circle class="lit" cx="28" cy="28" r="24" pathLength="120" mask="url(#prox-m)"/></svg><i class="prox-ph"></i></button>
      <div class="prox-txt"><b></b><span></span></div><button class="prox-cap" data-act="prox-capture" hidden>Capturar</button><em class="prox-hint" aria-hidden="true">¡Tócalo para capturarla!</em>`;
  }
  const name = sp.common || sp.sci;
  // Aviso del GPS: «impreciso» solo importa al acercarte; sin señal o bloqueado se avisa siempre.
  const g = settings.demo ? null : S.gps.state;
  const warn = g && GPS_WARN[g] && (g !== 'impreciso' || x.state !== 'lejos') ? GPS_WARN[g]() : null;
  const err = S.capErr && S.capErr === x.p;
  el.hidden = false;
  el.className = `radar prox s-${x.state}${warn ? ' warn' : ''}${err ? ' err' : ''}${S.capBusy ? ' closing' : ''}`;
  el.style.setProperty('--p', x.pr.toFixed(3));
  el.querySelector('.prox-mk').style.strokeDashoffset = (100 * (1 - x.pr)).toFixed(1);
  const ph = el.querySelector('.prox-ph');
  const bg = sp.photo ? `url("${sp.photo}")` : '';
  if (ph.dataset.bg !== bg) { ph.dataset.bg = bg; ph.style.backgroundImage = bg; ph.textContent = sp.photo ? '' : '🌿'; }
  const [t1, t2] = err ? ['No se pudo guardar', 'Libera espacio y reintenta'] : warn || [PROX[x.state].label, `${name} · ${fmtDist(x.d)}`];
  el.querySelector('.prox-txt b').textContent = t1;
  el.querySelector('.prox-txt span').textContent = t2;
  el.querySelector('.prox-ring').setAttribute('aria-label', `${t1}. ${name} a ${fmtDist(x.d)}. Toca para verla en el mapa.`);
  const b = el.querySelector('.prox-cap');
  // Si la ficha de la planta está abierta, su propio botón «Capturar» ya está a la vista.
  const cardSame = S.selected === x.p && $('#near-card').classList.contains('on');
  const retry = !settings.demo && (g === 'perdido' || g === 'denegado');
  b.hidden = !(err || retry || (x.state === 'aqui' && !cardSame));
  b.dataset.act = retry && !err ? 'use-gps' : 'prox-capture';
  if (!S.capBusy) { b.disabled = false; b.textContent = err ? 'Reintentar' : retry ? 'Reintentar GPS' : 'Capturar'; }
  if (fresh && !b.hidden) { el.classList.remove('hint'); void el.offsetWidth; el.classList.add('hint'); clearTimeout(renderProx.t); renderProx.t = setTimeout(() => el.classList.remove('hint'), 2600); }
}
// Captura desde el aro: valida la distancia, cierra el aro con un destello, guarda la captura y muestra la ficha de descubrimiento.
async function mapCapture() {
  const x = S.prox;
  if (!x || S.capBusy) return;
  const p = x.p, sp = p.sp;
  if (isCaptured(sp)) { toast('Ya capturaste esta especie.'); radarCheck(true); return; }
  const d = dist(S.pos, p), C = settings.capture;
  if (d > C + Math.max(5, C * 0.2)) { toast(`Está a ${fmtDist(d)}. Acércate a ${C} m para capturarla.`); radarCheck(true); return; }
  if (!gpsOkFor()) { toast('El GPS aún no es preciso. Espera unos segundos a cielo abierto.'); radarCheck(true); return; }
  S.capBusy = true; S.capErr = null;
  const el = $('#radar'), b = el.querySelector('.prox-cap');
  b.disabled = true; b.textContent = 'Capturando…';
  el.classList.add('closing');
  sfx('absorb'); vibrate(30);
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  await new Promise((r) => setTimeout(r, reduce ? 0 : 360));
  const fl = $('#cap-flash');
  if (!reduce) { fl.classList.remove('on'); void fl.offsetWidth; fl.classList.add('on'); }
  const rr = rarity(sp);
  const isNew = !S.collection.some((o) => o.taxonId === sp.inatId);
  const entry = { uid: `c${Date.now()}`, id: sp.id, taxonId: sp.inatId, sci: sp.sci, common: sp.common, photo: sp.photo, status: 'pendiente', date: today(), lat: S.pos.lat, lng: S.pos.lng, kind: 'captura', rarity: rr.id, endemic: sp.endemic, threatened: sp.threatened };
  let ok = false;
  try { addToCollection(entry); ok = ls.get('nx4.collection', []).some((o) => o.uid === entry.uid); } catch (e) { console.error(e); }
  S.capBusy = false;
  el.classList.remove('closing');
  if (!ok) {
    // No quedó guardada: se deshace en memoria para que la especie siga disponible y se pueda reintentar.
    S.collection = S.collection.filter((o) => o.uid !== entry.uid);
    syncCaptured(); renderPhotoPins();
    S.capErr = p;
    radarCheck(true);
    sfx('wobble');
    return;
  }
  playCaptureSound();
  setTimeout(() => addXP(10 + rr.xp + (isNew ? 25 : 0), 'captura'), 900);
  checkBadges(sp);
  if (S.selected === p) selectPoint(null);
  radarCheck(true);
  openDiscovery(sp, entry, p);
}
// Ficha de descubrimiento: sube desde abajo sobre el mapa, solo después de guardar la captura.
function openDiscovery(sp, entry, p) {
  const el = $('#disc');
  S.disc = { sp, entry, p };
  el.innerHTML = `<div class="disc-card" role="dialog" aria-modal="false" aria-labelledby="disc-name">
    <button class="disc-x" data-act="disc-close" aria-label="Cerrar">${I.x}</button>
    <div class="disc-ph" style="${sp.photoM || sp.photo ? `background-image:url('${esc(sp.photoM || sp.photo)}')` : ''}">${sp.photoM || sp.photo ? '' : '<span>🌿</span>'}<span class="disc-ok">${I.check}¡Especie capturada!</span></div>
    <div class="disc-body">
      <b class="disc-common" id="disc-name">${esc(sp.common || sp.sci)}</b>
      <i class="disc-sci">${esc(sp.sci)}</i>
      <span class="disc-fam">Familia <b id="disc-fam">${esc(sp.family || (sp.inatId ? 'buscando…' : '—'))}</b></span>
      <div class="disc-acts"><button class="btn" data-act="disc-ficha">Ver ficha completa</button><button class="btn light" data-act="disc-validate">${I.cam}Validar con foto</button></div>
    </div></div>`;
  el.hidden = false;
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add('on')));
  if (!sp.family && sp.inatId) {
    getJSON(`${INAT}/taxa/${sp.inatId}?locale=es`).then((r) => {
      const fam = (r.results[0]?.ancestors || []).find((a) => a.rank === 'family')?.name;
      if (fam) sp.family = fam;
    }).catch(() => {}).finally(() => { const f = $('#disc-fam'); if (f && S.disc?.sp === sp) f.textContent = sp.family || (navigator.onLine ? '—' : 'sin conexión'); });
  }
}
function closeDiscovery(now) {
  const el = $('#disc');
  if (el.hidden) return;
  S.disc = null;
  el.classList.remove('on');
  clearTimeout(closeDiscovery.t);
  if (now) { el.hidden = true; el.innerHTML = ''; return; }
  closeDiscovery.t = setTimeout(() => { if (!S.disc) { el.hidden = true; el.innerHTML = ''; } }, 320);
}
function placeFloating() {
  const sh = $('#sheet').offsetHeight;
  const card = $('#near-card');
  const r = $('#radar');
  const cardOn = card.classList.contains('on');
  const above = sh + 12 + (cardOn ? card.offsetHeight + 10 : 0);
  card.style.bottom = `${sh + 12}px`;
  r.style.bottom = `${above}px`;
  const fabs = $('#map-fabs');
  if (fabs) fabs.style.bottom = `${above}px`;}
// Tocar una planta del mapa abre su ficha de captura; tocar el mapa vacío o la X la cierra.
function selectPoint(p) {
  S.selected = p;
  if (selRing) { selRing.remove(); selRing = null; }
  if (p && map) {
    selRing = L.circleMarker([p.lat, p.lng], { radius: 24, weight: 4, color: '#B8F24A', dashArray: '6 5', fill: false, interactive: false }).addTo(map);
    sfx('pop');
    // Al elegir una planta, el panel se recoge para dejar el mapa despejado.
    if (S.sheet !== 'min') { S.sheet = 'min'; renderSheet(); }
  }
  renderNear();
  radarCheck(true);
}
// Encaja el círculo del radio en el espacio libre entre la cabecera y el panel inferior.
function fitRadius(animate) {
  if (!map || !circle) return;
  const top = ($('.map-head')?.offsetHeight || 60) + 10;
  const bottom = ($('#sheet')?.offsetHeight || 60) + 16;
  map.fitBounds(circle.getBounds(), { paddingTopLeft: [12, top], paddingBottomRight: [60, bottom], animate: !!animate });
}
// Cambia el radio 1 km: el círculo y el encuadre se actualizan al instante; los datos, al dejar de tocar.
let radiusT;
function changeRadius(delta) { setRadius(S.radius + delta); }
// Fija el radio en km (con − y + o escribiéndolo); se ajusta a 1–50 y a número entero.
function setRadius(km) {
  const v = Number(km);
  const base = String(km).trim() !== '' && Number.isFinite(v) ? Math.round(v) : S.radius;
  const next = Math.min(KM_MAX, Math.max(KM_MIN, base));
  $('#radii').value = next;
  if (next === S.radius) { renderRadii(); return; }
  S.radius = next;
  saveSettings();
  renderRadii();
  sfx('pop');
  if (circle) { circle.setRadius(S.radius * 1000); fitRadius(true); }
  clearTimeout(radiusT);
  radiusT = setTimeout(loadArea, 650);
}
// keep: mantiene el zoom actual y solo centra el mapa en el punto nuevo (toque largo en el mapa).
function setPos(lat, lng, label, keep) {
  S.pos = { lat, lng }; S.posLabel = label;
  saveSettings();
  if (map) { userMarker.setLatLng([lat, lng]); circle.setLatLng([lat, lng]); if (keep) map.panTo([lat, lng]); else fitRadius(); drawSelLine(); }
  renderRadii();
  loadArea();
}
// Cada especie se dibuja con su propia foto como ícono, en su registro más cercano (las 160 más cercanas).
// Los demás registros quedan como puntitos para no saturar el mapa.
const MAX_ICONS = 160;
const iconMarkers = new Map();
const markerFor = (p) => iconMarkers.get(p);
function renderPoints() {
  if (!pointsLayer) return;
  pointsLayer.clearLayers();
  iconMarkers.clear();
  const best = new Map();
  for (const p of S.points) {
    if (!p.sp) continue;
    const d = dist(S.area, p);
    const cur = best.get(p.sp);
    if (!cur || d < cur.d) best.set(p.sp, { p, d });
  }
  const iconSet = new Set([...best.values()].sort((a, b) => a.d - b.d).slice(0, MAX_ICONS).map((x) => x.p));
  for (const p of S.points) if (p.sim) iconSet.add(p);
  const got = capturedIds();
  capKey = [...got].sort().join(',');
  for (const p of S.points) {
    if (!p.sp || iconSet.has(p)) continue;
    const r = rarity(p.sp), g = isCaptured(p.sp, got);
    const m = L.circleMarker([p.lat, p.lng], { radius: 4, weight: 2, color: g ? '#FFFFFF' : '#0F2A1C', fillColor: g ? '#8A948F' : r.color, fillOpacity: g ? 0.6 : 0.9, bubblingMouseEvents: false });
    m.on('click', () => selectPoint(p));
    pointsLayer.addLayer(m);
  }
  for (const p of iconSet) {
    const r = rarity(p.sp), g = isCaptured(p.sp, got);
    const img = p.sp.photo ? `background-image:url('${esc(p.sp.photo)}')` : '';
    const m = L.marker([p.lat, p.lng], {
      // Pin tipo gota con la foto de la especie, como en el prototipo; la punta marca el registro.
      // Si ya la capturaste, el pin queda atenuado y con un check.
      icon: L.divIcon({ className: '', html: `<div class="pin ${p.sim ? 'sim' : ''} ${g ? 'got' : ''}" style="--rc:${g ? '#8A948F' : r.color}"><div class="pm" style="${img}">${p.sp.photo ? '' : '🌿'}</div>${g ? `<b class="got-tag" aria-hidden="true">${I.check}</b><span class="got-lbl">Capturada</span>` : ''}${p.sim ? '<b class="sim-tag">DEMO</b>' : ''}</div>`, iconSize: [40, 48], iconAnchor: [20, 48] }),
      zIndexOffset: g ? 0 : p.sim ? 1500 : r.stars * 100,
      title: `${p.sp.common || p.sp.sci}${g ? ' (capturada)' : ''}`,
      alt: p.sp.common || p.sp.sci,
      keyboard: true
    });
    m.on('click', () => selectPoint(p));
    iconMarkers.set(p, m);
    pointsLayer.addLayer(m);
  }
  if (S.selected && !S.points.includes(S.selected)) selectPoint(null);
}
function renderRadii() {
  if (document.activeElement !== $('#radii')) $('#radii').value = S.radius;
  $('#km-dec').disabled = S.radius <= KM_MIN;
  $('#km-inc').disabled = S.radius >= KM_MAX;
  const ll = $('#loc-label');
  ll.textContent = `Flora · ${!navigator.onLine ? 'sin conexión' : settings.demo ? 'ubicación de prueba' : 'mi ubicación'}`;
  ll.title = S.posLabel;
}
// Línea desde tu avatar hasta la planta elegida; sigue al avatar mientras caminas y cambia al elegir otra planta.
function drawSelLine() {
  const p = S.selected;
  if (!map || !p) { if (selLine) { selLine.remove(); selLine = null; } return; }
  const ll = [[S.pos.lat, S.pos.lng], [p.lat, p.lng]];
  const d = fmtDist(dist(S.pos, p));
  if (!selLine) {
    selLine = L.layerGroup([
      L.polyline(ll, { color: '#FFFFFF', weight: 8, opacity: 0.85, interactive: false }),
      L.polyline(ll, { color: '#E0201B', weight: 5, dashArray: '10 8', lineCap: 'round', interactive: false, className: 'sel-line' })
    ]).addTo(map);
    selLine.getLayers()[1].bindTooltip(d, { permanent: true, direction: 'center', className: 'sel-dist' });
  } else {
    selLine.eachLayer((l) => l.setLatLngs(ll));
    const t = selLine.getLayers()[1];
    t.setTooltipContent(d);
    t.closeTooltip(); t.openTooltip(L.latLng((ll[0][0] + ll[1][0]) / 2, (ll[0][1] + ll[1][1]) / 2));
  }
}
function renderNear() {
  drawSelLine();
  const el = $('#near-card');
  const p = S.selected;
  if (!p || S.loading) { el.classList.remove('on'); requestAnimationFrame(placeFloating); return; }
  const d = dist(S.pos, p);
  // En la v2 siempre hay que acercarse: con GPS caminando, en modo prueba arrastrando el avatar.
  const can = S.prox?.p === p ? S.prox.state === 'aqui' : d <= settings.capture && gpsOkFor();
  const got = isCaptured(p.sp);
  const hint = settings.demo ? `Arrastra tu avatar hasta ${settings.capture} m` : `Camina hasta ${settings.capture} m`;
  el.classList.add('on');
  el.innerHTML = `<div class="near">
    <button class="near-x" data-act="near-close" aria-label="Cerrar sin capturar">${I.x}</button>
    ${thumb(p.sp.photo)}
    <div class="info">${rarBadge(p.sp)}<b style="font-size:17px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;margin-top:3px">${esc(p.sp.common || p.sp.sci)}</b><span class="sci" style="font-size:14px;color:var(--ink2);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(p.sp.sci)}</span>
      <span style="font-size:12px;display:flex;gap:10px;align-items:center;margin-top:2px"><span style="font-weight:800;display:flex;gap:3px;align-items:center">${I.pin.replace('aria-hidden', 'style="width:13px;height:13px" aria-hidden')}${fmtDist(d)}</span><a href="#ficha/${esc(p.sp.id)}" style="font-weight:800">Ver ficha</a></span></div>
    <div style="display:flex;flex-direction:column;align-items:flex-end;gap:6px;padding-top:20px">${got ? `<span class="cap-got">${I.check}Capturada</span>` : can ? `<button class="cap" data-capture="${esc(p.sp.id)}" data-d="${Math.round(d)}">Capturar</button>` : `<span style="font-size:11px;font-weight:700;max-width:92px;text-align:right" class="muted">${hint} para capturar</span>`}</div>
  </div>`;
  requestAnimationFrame(placeFloating);
}
function setSheet(state) {
  if (S.sheet === state) return;
  S.sheet = state;
  settings.sheet = state;
  saveSettings();
  renderSheet();
  sfx('pop');
}
// Bottom sheet: se desliza hacia arriba para ver más (resumen → lista) y hacia abajo para recogerlo.
(function sheetGestures() {
  const sh = $('#sheet');
  const ORDER = ['min', 'mid', 'open'];
  let y0 = null;
  sh.addEventListener('pointerdown', (e) => {
    // En la lista abierta se puede desplazar normalmente; el gesto se toma solo desde la cabecera.
    if (S.sheet === 'open' && !e.target.closest('.sheet-head,.grab')) return;
    y0 = e.clientY;
  });
  window.addEventListener('pointerup', (e) => {
    if (y0 == null) return;
    const dy = e.clientY - y0;
    y0 = null;
    if (Math.abs(dy) < 28) return;
    const i = ORDER.indexOf(S.sheet);
    S.sheetDragAt = Date.now();
    setSheet(ORDER[dy < 0 ? Math.min(2, i + 1) : Math.max(0, i - 1)]);
  });
  window.addEventListener('pointercancel', () => { y0 = null; });
})();
function renderSheet() {
  const sh = $('#sheet');
  const c = S.counts;
  // Panel inferior del prototipo: título con hoja y flecha; tres estados (mínimo, resumen, lista).
  const open = S.sheet === 'open';
  const min = S.sheet === 'min';
  sh.classList.toggle('min', min);
  const title = S.loading ? 'Buscando especies…' : S.error ? 'No se pudieron cargar las especies' : `${nf(c.total)} especies de plantas`;
  const sub = S.loading ? 'Consultando GBIF e iNaturalist' : S.error ? 'Revisa tu conexión' : S.offline ? `en ${S.radius} km · zona guardada sin conexión` : `Resumen en ${S.radius} km · ${nf(S.species.reduce((a, s) => a + s.inatCount + s.gbifCount, 0))} registros`;
  const head = `<span class="grab" aria-hidden="true"></span><button class="sheet-head${min ? ' compact' : ''}" data-act="${min ? 'sheet-up' : open ? 'sheet' : 'sheet-min'}" aria-label="${min ? 'Mostrar resumen' : open ? 'Contraer lista' : 'Minimizar panel'}">
      <span class="logo-leaf sm" aria-hidden="true"></span><span class="t"><b>${title}</b><span>${sub}</span></span><span class="chev">${min ? I.up : I.down}</span></button>`;
  if (min) { sh.innerHTML = head; renderNear(); return; }
  let body;
  if (S.loading) body = '<div class="state" style="padding:10px"><div class="spinner"></div></div>';
  else if (S.error) body = `<div class="state" style="padding:10px">${esc(S.error)}<button class="btn light" data-act="reload" style="width:auto">Reintentar</button></div>`;
  // Resumen de solo lectura (texto en una línea, sin recuadros) para que no parezcan opciones que se tocan.
  // El enlace «Ir al detalle» va al final de la misma línea y abre el listado completo ordenado por cercanía.
  else body = `<div class="sum-row"><div class="sum-line" role="group" aria-label="Resumen de la zona">
      <span><b>${nf(c.native)}</b> nativas</span><span><b>${nf(c.endemic)}</b> endémicas</span><span class="r"><b>${nf(c.threatened)}</b> amenazadas</span></div>
      <button class="sum-go" data-act="see-nearest" aria-label="Ir al detalle: listado de especies más cercanas">Ir al detalle${I.right}</button></div>`;
  const list = open && !S.loading && !S.error
    ? `<div class="list"><div style="display:flex;justify-content:space-between;align-items:center;padding:4px 0"><span class="over" style="color:var(--muted)">Las más cercanas</span><a href="#especies" style="font-size:13px;font-weight:700">Ver todas</a></div>${S.species.slice(0, 12).map(spRow).join('')}</div>`
    : '';
  sh.innerHTML = `${head}${body}${S.loading || S.error ? '' : list}`;
  renderNear();
}
function spRow(s) {
  const tags = [
    s.endemic ? '<span class="tag" style="color:var(--blue);background:var(--blue50)">END</span>' : '',
    s.threatened ? `<span class="tag" style="color:var(--orange);background:var(--orange50)">${esc(s.status || 'AMEN.')}</span>` : '',
    s.gbifOnly ? '<span class="tag" style="color:var(--muted);background:#EEF2EF">GBIF</span>' : ''
  ].join('');
  const r = rarity(s);
  return `<a class="sp" href="#ficha/${esc(s.id)}"><span class="sp-ph" style="--rc:${r.color}" title="${r.name}">${thumb(s.photo, 'sm')}</span><div class="info"><div class="nm"><span>${esc(s.common || s.sci)}</span>${aliasesOf(s)[0] ? `<span class="al-tag">★ ${esc(aliasesOf(s)[0])}</span>` : ''}${tags}</div><span class="sci">${esc(s.sci)}</span></div><div class="meta"><b>${I.pin.replace('aria-hidden', 'style="width:12px;height:12px" aria-hidden')}${fmtDist(s.dist)}</b><span>${nf(s.inatCount + s.gbifCount)} reg.</span></div><span class="chev-r">${I.right}</span></a>`;
}

/* ---------- inicio ---------- */
async function renderInicio() {
  const el = $('#s-inicio');
  if (!el.dataset.ok) {
    el.dataset.ok = 1;
    // Pantalla 1 del prototipo: logo centrado sobre un paisaje de montañas y tres tarjetas de reino.
    const mountains = `<svg class="scene" viewBox="0 0 400 260" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <path d="M0 150 60 90l40 30 60-70 50 50 40-30 70 70 40-20 40 40v140H0z" fill="#DCE8E2"/>
        <path d="M0 170 50 130l50 30 70-60 60 55 50-35 60 50 60-20v110H0z" fill="#C3D8CC"/>
        <path d="M0 200c40-20 80-25 120-10s80 10 130-5 100-10 150 10v65H0z" fill="#9FC2AE"/>
        <path d="M20 205v-28l8-14 8 14v28zM52 210v-34l9-17 9 17v34zM330 205v-30l8-15 8 15v30zM360 212v-36l10-18 10 18v36z" fill="#5E8E72"/>
      </svg>`;
    const kingdom = (id, href, icon, name, desc, off) => `<${off ? 'div aria-disabled="true"' : `a href="${href}"`} class="kcard${off ? ' off' : ''}">
        <span class="kph" id="${id}"></span>
        <span class="kbody"><i>${icon}</i><b>${name}</b><span>${desc}</span>${off ? '<em>Próximamente</em>' : ''}</span>
        <span class="go">${I.right}</span></${off ? 'div' : 'a'}>`;
    el.innerHTML = `<div class="home">
      ${mountains}
      <span class="app-ver">Versión ${APP_VERSION}</span>
      <header class="home-head">
        <span class="logo-leaf xl" aria-hidden="true"></span>
        <h1>Nature Explorer</h1>
        <div class="slogan">Explora. Conoce. Conserva.</div>
        <h2>¿Qué quieres explorar hoy?</h2>
        <p>Elige un reino para comenzar</p>
      </header>
      <div class="kingdoms">
        <div class="kwrap">${kingdom('ph-flora', '#mapa', I.leaf, 'Flora', 'Plantas, árboles, arbustos, cactus, helechos y más.', false)}<button class="k-guide" id="k-guide" data-act="guide-start">${I.book}<span><b>¿Primera vez? Recorre la app</b><small>Guía interactiva · 2 minutos</small></span><em>Nuevo</em>${I.right}</button></div>
        ${kingdom('ph-fauna', '', I.paw, 'Fauna', 'Mamíferos, aves, reptiles, anfibios, insectos y más.', true)}
        ${kingdom('ph-hongos', '', I.mush, 'Hongos', 'Setas, líquenes, mohos y más.', true)}
      </div>
      <button class="hud" id="home-player" data-act="profile" style="flex:none" aria-label="Ver tu perfil, nivel y logros"></button>
      <footer class="home-foot"><span>Un mundo por descubrir</span><i></i><small>Datos reales de GBIF · iNaturalist</small></footer></div>`;
    try {
      // Fotos de portada: especie más observada de cada reino cerca de la ubicación (o en Chile).
      const q = (t) => getJSON(`${INAT}/observations/species_counts?lat=${S.pos.lat}&lng=${S.pos.lng}&radius=50&taxon_id=${t}&quality_grade=research&photos=true&per_page=1&locale=es`);
      const [f, a, h] = await Promise.all([q(PLANTAE), q(1), q(47170)]);
      [['ph-flora', f], ['ph-fauna', a], ['ph-hongos', h]].forEach(([id, r]) => {
        const t = r.results[0]?.taxon; if (!t?.default_photo) return;
        const e = document.getElementById(id);
        e.style.backgroundImage = `url('${photoUrl(t.default_photo, 'medium')}')`;
        e.title = `${t.preferred_common_name || t.name} · ${t.default_photo.attribution}`;
      });
    } catch { /* las portadas son opcionales */ }
  }
  $('#k-guide')?.classList.toggle('seen', !!settings.guideSeen);
  const L = levelInfo();
  const hp = $('#home-player');
  if (hp) hp.innerHTML = `<span class="av">${avHtml()}</span><span class="meta"><b>Nivel ${L.lv} · ${L.title}</b><span class="xpbar"><i style="width:${L.pct}%"></i></span></span><small>${nf(game.xp)} XP · ${game.badges.length} logros</small>`;
}
function openProfile() {
  const L = levelInfo();
  openModal(`<div class="top"><h2>Tu perfil</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="profile"><span class="big-av">${avHtml()}</span><div style="flex:1;min-width:0;display:flex;flex-direction:column;gap:5px"><b style="font:700 18px var(--display)">Nivel ${L.lv} · ${L.title}</b><span class="xpbar"><i style="width:${L.pct}%"></i></span><span class="muted" style="font-size:12px;font-weight:700">${nf(game.xp)} XP${L.max ? ' · Nivel máximo' : ` · faltan ${nf(L.next - game.xp)} XP para el nivel ${L.lv + 1}`}</span></div></div>
    <div class="field"><span style="font-weight:800">Elige tu avatar</span><div class="avatars">${avPhoto
      ? `<button class="avb-photo ${avIsPhoto() ? 'on' : ''}" data-avatar="foto" aria-label="Tu foto" aria-pressed="${avIsPhoto()}"><img class="avi" src="${avPhoto}" alt=""></button>`
      : `<label class="avb-add" aria-label="Agregar tu foto desde la galería">${I.cam}<input type="file" accept="image/*" class="sr" data-av-input="1"></label>`}${AVATARS.map((a) => `<button class="${a === settings.avatar ? 'on' : ''}" data-avatar="${a}" aria-label="Avatar ${a}" aria-pressed="${a === settings.avatar}">${a}</button>`).join('')}</div>
      <div class="av-photo-row"><label class="btn light">${I.cam}Tomar selfie<input type="file" accept="image/*" capture="user" class="sr" data-av-input="1"></label><label class="btn light">${I.img}${avPhoto ? 'Otra foto' : 'Galería'}<input type="file" accept="image/*" class="sr" data-av-input="1"></label>${avPhoto ? `<button class="btn light danger" data-act="av-photo-del">${I.trash}Quitar</button>` : ''}</div>
      <span class="muted" style="font-size:12px">Tu foto se guarda solo en este teléfono: no se envía a iNaturalist ni se incluye al exportar.</span></div>
    <div class="field"><span style="font-weight:800">Logros · ${game.badges.length} de ${BADGES.length}</span><div class="badges">${BADGES.map((b) => `<div class="badge ${game.badges.includes(b.id) ? '' : 'off'}"><i>${b.icon}</i><b>${b.name}</b><span>${b.desc}</span></div>`).join('')}</div></div>
    <div class="note"><b>¿Cómo gano XP?</b><br>Capturar +10 · Especie nueva para ti +25 · Bonus por rareza hasta +100 · Validar con foto +50 · Posible nuevo registro local +150 · Posible ampliación de distribución +300</div>`);
}

// Recorte circular de la foto del avatar: arrastrar para centrar, deslizador (o rueda) para acercar.
const AVC = 240, AV_OUT = 256;
let avCrop = null;
function openAvatarCrop(file) {
  const url = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => {
    avCrop = { img, url, z: 1, x: 0, y: 0 };
    openModal(`<div class="top"><h2>Ajusta tu foto</h2><button class="x" data-act="av-crop-cancel" aria-label="Cancelar">${I.x}</button></div>
      <div class="avc" id="avc"><img src="${url}" alt="Tu foto" draggable="false"><i></i></div>
      <span class="muted" style="font-size:13px;text-align:center">Arrastra la foto para centrar tu cara en el círculo</span>
      <label class="avc-zoom"><span>Alejar</span><input type="range" id="avc-z" min="1" max="4" step="0.01" value="1" aria-label="Acercar o alejar la foto"><span>Acercar</span></label>
      <div class="two"><button class="btn light" data-act="av-crop-cancel">Cancelar</button><button class="btn" data-act="av-crop-ok">${I.check}Usar foto</button></div>`);
    bindAvatarCrop();
  };
  img.onerror = () => { URL.revokeObjectURL(url); toast('No se pudo abrir esa imagen. Prueba con otra (JPG o PNG).'); };
  img.src = url;
}
// Tamaño y posición de la foto dentro del cuadro; siempre cubre todo el círculo.
function avCropBox() {
  const c = avCrop, w = c.img.naturalWidth, h = c.img.naturalHeight;
  const sc = (AVC / Math.min(w, h)) * c.z, W = w * sc, H = h * sc;
  const mx = (W - AVC) / 2, my = (H - AVC) / 2;
  c.x = Math.max(-mx, Math.min(mx, c.x));
  c.y = Math.max(-my, Math.min(my, c.y));
  return { W, H, left: (AVC - W) / 2 + c.x, top: (AVC - H) / 2 + c.y };
}
function avCropDraw() {
  const b = avCropBox(), im = $('#avc img');
  if (im) Object.assign(im.style, { width: `${b.W}px`, height: `${b.H}px`, left: `${b.left}px`, top: `${b.top}px` });
}
function bindAvatarCrop() {
  const box = $('#avc'), z = $('#avc-z');
  let drag = null;
  box.addEventListener('pointerdown', (e) => { drag = { px: e.clientX, py: e.clientY, x: avCrop.x, y: avCrop.y }; box.setPointerCapture(e.pointerId); box.classList.add('drag'); });
  box.addEventListener('pointermove', (e) => { if (!drag) return; avCrop.x = drag.x + e.clientX - drag.px; avCrop.y = drag.y + e.clientY - drag.py; avCropDraw(); });
  const end = () => { drag = null; box.classList.remove('drag'); };
  box.addEventListener('pointerup', end);
  box.addEventListener('pointercancel', end);
  const setZ = (v) => { avCrop.z = Math.max(1, Math.min(4, v)); z.value = avCrop.z; avCropDraw(); };
  z.addEventListener('input', () => setZ(+z.value));
  box.addEventListener('wheel', (e) => { e.preventDefault(); setZ(avCrop.z * (e.deltaY < 0 ? 1.08 : 1 / 1.08)); }, { passive: false });
  avCropDraw();
}
function avCropClose() {
  if (avCrop) URL.revokeObjectURL(avCrop.url);
  avCrop = null;
}
function avatarChanged() {
  saveSettings(); refreshAvatar(); renderHud(); sfx('pop'); openProfile();
  if (route().name === 'inicio') renderInicio();
  document.querySelectorAll('.btn-av').forEach((b) => (b.innerHTML = avHtml()));
}
function saveAvatarCrop() {
  if (!avCrop) return;
  const b = avCropBox(), k = AV_OUT / AVC;
  const cv = document.createElement('canvas');
  cv.width = cv.height = AV_OUT;
  cv.getContext('2d').drawImage(avCrop.img, b.left * k, b.top * k, b.W * k, b.H * k);
  const data = cv.toDataURL('image/jpeg', 0.85);
  try { localStorage.setItem('nx4.avatarPhoto', JSON.stringify(data)); } catch { toast('No hay espacio para guardar la foto en este teléfono'); return; }
  avPhoto = data;
  settings.avatar = 'foto';
  avCropClose();
  avatarChanged();
  toast('Listo: tu foto es tu avatar');
}
function deleteAvatarPhoto() {
  avPhoto = '';
  try { localStorage.removeItem('nx4.avatarPhoto'); } catch { /* sin almacenamiento */ }
  if (settings.avatar === 'foto') settings.avatar = '🧑';
  avatarChanged();
}

/* ---------- especies ---------- */
// Orden de todas las búsquedas por especie (buscador del mapa y listado): A–Z o por cercanía.
// A–Z por nombre científico (único y estable en todo el mundo, a diferencia del nombre común).
const byName = (a, b) => a.sci.localeCompare(b.sci, 'es', { sensitivity: 'base' });
const byDist = (a, b) => (a.dist ?? Infinity) - (b.dist ?? Infinity) || byName(a, b);
const sortSpecies = (list) => list.sort(settings.sort === 'dist' ? byDist : byName);
const sortToggle = (extra = '') => `<div class="sort-tg ${extra}" role="group" aria-label="Ordenar especies">
    <span>Ordenar</span>
    <button data-act="sort-az" class="${settings.sort !== 'dist' ? 'on' : ''}" aria-pressed="${settings.sort !== 'dist'}">A–Z</button>
    <button data-act="sort-dist" class="${settings.sort === 'dist' ? 'on' : ''}" aria-pressed="${settings.sort === 'dist'}">Cercanía</button>
  </div>`;
function setSort(mode) {
  if (settings.sort === mode) return;
  settings.sort = mode;
  saveSettings();
  sfx('pop');
  if (!$('#mq-res').hidden) mapSearch();
  if ($('#s-especies').dataset.ok) renderEspecies();
}
function filtered() {
  const q = S.q.trim().toLowerCase();
  const list = sortSpecies(S.species.filter((s) =>
    (S.filter === 'todas' || (S.filter === 'nativas' && s.native) || (S.filter === 'endemicas' && s.endemic) || (S.filter === 'amenazadas' && s.threatened)) &&
    (!q || s.sci.toLowerCase().includes(q) || (s.common || '').toLowerCase().includes(q) || aliasHit(s, q) || initialsHit(s.common || '', q))));
  // Las especies que coinciden con un alias tuyo van primero.
  return q ? [...list.filter((s) => aliasHit(s, q)), ...list.filter((s) => !aliasHit(s, q))] : list;
}
function renderEspecies() {
  const el = $('#s-especies');
  if (!el.dataset.ok) {
    el.dataset.ok = 1;
    // Pantalla 3 del prototipo: título con volver, buscador con botón de filtros, orden y descarga arriba (abajo va la publicidad).
    el.innerHTML = `<div class="head">
      <div class="title-row"><a href="#mapa" class="icon-btn" aria-label="Volver al mapa">${I.back}</a><div style="flex:1;min-width:0"><h1>Flora del entorno</h1><span class="muted" style="font-size:13px" id="esp-sub"></span></div><button class="icon-btn" data-act="focus-q" aria-label="Buscar">${I.search}</button></div>
      <div class="search-row"><div class="search">${I.search}<label for="q" class="sr">Buscar especie por nombre común o científico</label><input id="q" type="search" placeholder="Buscar por nombre común, científico o alias…" autocomplete="off"></div><button class="icon-btn boxed" data-act="toggle-filters" aria-label="Filtros" id="btn-filters">${I.filter}</button></div>
      <div class="filters" id="filters"></div><div class="esp-tools"><div id="esp-sort"></div><button class="dl-mini" id="dl-btn" data-act="dl-toggle" aria-label="Descargar el listado de especies del entorno">${I.dl}<span>Descargar lista</span></button></div><div id="dl-panel"></div></div><div class="scrollarea" id="esp-list"></div>`;
    $('#q').addEventListener('input', (e) => { S.q = e.target.value; renderEspecies(); });
  }
  const fOn = S.showFilters || S.filter !== 'todas';
  $('#filters').hidden = !fOn;
  $('#btn-filters').classList.toggle('on', fOn);
  $('#filters').innerHTML = [['todas', 'Todas'], ['nativas', 'Nativas'], ['endemicas', 'Endémicas'], ['amenazadas', 'Amenazadas']]
    .map(([id, l]) => `<button class="rad ${S.filter === id ? 'on' : ''}" data-filter="${id}" aria-pressed="${S.filter === id}">${l}</button>`).join('');
  const rows = filtered();
  $('#esp-sub').textContent = S.loading ? 'Cargando…' : `${nf(rows.length)} especies · Radio: ${S.radius} km`;
  $('#esp-sort').innerHTML = sortToggle();
  const FM = [['xlsx', 'Excel', '(.xlsx)', '#1D7A45'], ['csv', 'CSV', '(.csv)', '#5B6B64'], ['pdf', 'PDF', '(.pdf)', '#C2412D'], ['kml', 'KML', '(.kml)', '#2A6FB5'], ['kmz', 'KMZ', '(.kmz)', '#6B4FB0']];
  $('#dl-btn').classList.toggle('on', !!S.dlOpen);
  $('#dl-btn').setAttribute('aria-expanded', S.dlOpen ? 'true' : 'false');
  $('#dl-panel').innerHTML = `${S.dlOpen ? `<div class="dl-pop"><span>Lista de ${nf(rows.length)} especies en ${S.radius} km · elige el formato</span><div class="dl-tiles">${FM.map(([id, l, e, c]) => `<button data-dl="${id}" aria-label="Descargar en ${l}"><i style="background:${c}">${l[0]}</i><b>${l}</b><span>${e}</span></button>`).join('')}</div></div>` : ''}`;
  const list = $('#esp-list');
  if (S.loading) list.innerHTML = '<div class="state"><div class="spinner"></div>Consultando GBIF e iNaturalist…</div>';
  else if (S.error) list.innerHTML = `<div class="state">${esc(S.error)}</div>`;
  else if (!rows.length) list.innerHTML = '<div class="state">Sin resultados para esta búsqueda.</div>';
  else list.innerHTML = rows.slice(0, 400).map(spRow).join('');
}
function openDownload() {
  const fm = [['xlsx', 'Excel', '.xlsx'], ['csv', 'CSV', '.csv'], ['pdf', 'PDF', '.pdf'], ['kml', 'KML', '.kml · Google Earth'], ['kmz', 'KMZ', '.kmz · comprimido']];
  openModal(`<div class="top"><h2>Descargar listado del entorno</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="two">${fm.map(([id, l, e]) => `<button class="fmt ${S.dlFmt === id ? 'on' : ''}" data-fmt="${id}" aria-pressed="${S.dlFmt === id}"><b>${l}</b><span class="muted" style="font-size:12px">${e}</span></button>`).join('')}</div>
    <div class="note">Incluye nombre científico, nombre común, familia, distancia, N° de registros (iNaturalist + GBIF) y estado de conservación de las ${nf(filtered().length)} especies del filtro actual.</div>
    <button class="btn" data-act="dl-go">${I.dl}Descargar ${nf(filtered().length)} especies</button>`);
}
async function familiesFor(rows) {
  // iNaturalist no devuelve la familia en species_counts: se resuelve por lotes con /taxa.
  const need = rows.filter((r) => !r.family && r.inatId).slice(0, 300);
  for (let i = 0; i < need.length; i += 30) {
    const chunk = need.slice(i, i + 30);
    try {
      const res = await getJSON(`${INAT}/taxa/${chunk.map((r) => r.inatId).join(',')}?locale=es`);
      const famIds = new Map();
      for (const t of res.results) {
        const r = chunk.find((c) => c.inatId === t.id);
        const fam = (t.ancestors || []).find((a) => a.rank === 'family');
        if (r && fam) r.family = fam.name; else if (r) famIds.set(t.id, t.ancestor_ids);
      }
    } catch { /* familia opcional */ }
  }
}
async function download() {
  const rows = filtered();
  toast('Preparando archivo…');
  await familiesFor(rows);
  const data = rows.map((s) => ({
    'Nombre científico': s.sci, 'Nombre común': s.common, 'Familia': s.family || '',
    'Distancia (m)': s.dist == null ? '' : Math.round(s.dist), 'N° registros iNaturalist': s.inatCount, 'N° registros GBIF': s.gbifCount,
    'Estado de conservación': [s.status, s.threatened ? 'Amenazada' : '', s.endemic ? 'Endémica' : s.native ? 'Nativa' : ''].filter(Boolean).join(' · '),
    'Latitud': s.at?.lat ?? '', 'Longitud': s.at?.lng ?? ''
  }));
  const name = `nature-explorer_${S.radius}km_${today()}`;
  const save = (blob, ext) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `${name}.${ext}`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  const cols = Object.keys(data[0] || { 'Nombre científico': '' });
  if (S.dlFmt === 'csv') {
    const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
    save(new Blob(['﻿' + [cols.map(q).join(','), ...data.map((d) => cols.map((c) => q(d[c])).join(','))].join('\n')], { type: 'text/csv' }), 'csv');
  } else if (S.dlFmt === 'xlsx') {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data), 'Especies');
    XLSX.writeFile(wb, `${name}.xlsx`);
  } else if (S.dlFmt === 'pdf') {
    const doc = new jspdf.jsPDF({ orientation: 'landscape' });
    doc.setFontSize(16); doc.text('Nature Explorer · Especies del entorno', 14, 16);
    doc.setFontSize(10); doc.text(`${S.posLabel} (${S.pos.lat.toFixed(4)}, ${S.pos.lng.toFixed(4)}) · radio ${S.radius} km · ${today()} · Fuentes: GBIF, iNaturalist`, 14, 23);
    doc.autoTable({ startY: 28, head: [cols.slice(0, 7)], body: data.map((d) => cols.slice(0, 7).map((c) => d[c])), styles: { fontSize: 8 }, headStyles: { fillColor: [30, 77, 52] } });
    doc.save(`${name}.pdf`);
  } else {
    const x = (s) => esc(s);
    const kml = `<?xml version="1.0" encoding="UTF-8"?>\n<kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${x(name)}</name>${data.filter((d) => d.Latitud !== '').map((d) => `<Placemark><name>${x(d['Nombre común'] || d['Nombre científico'])}</name><description>${x(`${d['Nombre científico']} · ${d.Familia} · iNat ${d['N° registros iNaturalist']} · GBIF ${d['N° registros GBIF']} · ${d['Estado de conservación']}`)}</description><Point><coordinates>${d.Longitud},${d.Latitud},0</coordinates></Point></Placemark>`).join('')}</Document></kml>`;
    if (S.dlFmt === 'kml') save(new Blob([kml], { type: 'application/vnd.google-earth.kml+xml' }), 'kml');
    else save(await zipStore('doc.kml', new TextEncoder().encode(kml)), 'kmz');
  }
  closeModal();
}
async function zipStore(filename, bytes) {
  // ZIP mínimo sin compresión (KMZ = ZIP con doc.kml).
  const crcT = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let crc = 0xFFFFFFFF; for (const b of bytes) crc = crcT[(crc ^ b) & 0xFF] ^ (crc >>> 8); crc = (crc ^ 0xFFFFFFFF) >>> 0;
  const fn = new TextEncoder().encode(filename);
  const lh = new DataView(new ArrayBuffer(30)); [[0, 0x04034b50, 4], [4, 20, 2], [14, crc, 4], [18, bytes.length, 4], [22, bytes.length, 4], [26, fn.length, 2]].forEach(([o, v, s]) => (s === 4 ? lh.setUint32(o, v, true) : lh.setUint16(o, v, true)));
  const ch = new DataView(new ArrayBuffer(46)); [[0, 0x02014b50, 4], [4, 20, 2], [6, 20, 2], [16, crc, 4], [20, bytes.length, 4], [24, bytes.length, 4], [28, fn.length, 2]].forEach(([o, v, s]) => (s === 4 ? ch.setUint32(o, v, true) : ch.setUint16(o, v, true)));
  const off = 30 + fn.length + bytes.length;
  const end = new DataView(new ArrayBuffer(22)); [[0, 0x06054b50, 4], [8, 1, 2], [10, 1, 2], [12, 46 + fn.length, 4], [16, off, 4]].forEach(([o, v, s]) => (s === 4 ? end.setUint32(o, v, true) : end.setUint16(o, v, true)));
  return new Blob([lh, fn, bytes, ch, fn, end], { type: 'application/vnd.google-earth.kmz' });
}

/* ---------- ficha ---------- */
async function resolveTaxon(sp) {
  if (sp.inatId) return getJSON(`${INAT}/taxa/${sp.inatId}?locale=es`).then((r) => r.results[0]);
  const r = await getJSON(`${INAT}/taxa?q=${encodeURIComponent(sp.sci)}&taxon_id=${PLANTAE}&rank=species,subspecies,variety&locale=es&per_page=1`);
  const t = r.results[0];
  return t && key2(t.name) === key2(sp.sci) ? getJSON(`${INAT}/taxa/${t.id}?locale=es`).then((x) => x.results[0]) : null;
}
async function renderFicha(id) {
  const el = $('#s-ficha');
  let sp = findSp(id);
  if (!sp && /^\d+$/.test(id)) sp = { id, inatId: Number(id), sci: '', common: '' };
  if (!sp) { const e = aliases.find((a) => a.spId === id); if (e) sp = { id, inatId: e.inatId, sci: e.sci, common: e.common, photo: e.photo }; }
  if (!sp) { el.innerHTML = `<div class="state">Especie no encontrada. <a href="#especies">Volver al listado</a></div>`; return; }
  el.innerHTML = '<div class="state" style="padding-top:120px"><div class="spinner"></div>Cargando ficha…</div>';
  el.scrollTop = 0;
  const seq = (renderFicha.seq = (renderFicha.seq || 0) + 1);
  let t = null, gbifKey = sp.gbifKey, gbifCount = null, gbifCL = null, hist = null, gname = null;
  try { t = await resolveTaxon(sp); } catch { /* sigue con GBIF */ }
  const sci = t?.name || sp.sci;
  try {
    if (!gbifKey) { const m = await getJSON(`${GBIF}/species/match?name=${encodeURIComponent(sci)}&kingdom=Plantae`); gbifKey = m.usageKey && m.matchType !== 'NONE' ? (m.speciesKey || m.usageKey) : null; }
    if (gbifKey) {
      const [a, b, g] = await Promise.all([
        getJSON(`${GBIF}/occurrence/search?taxonKey=${gbifKey}&limit=0`),
        getJSON(`${GBIF}/occurrence/search?taxonKey=${gbifKey}&country=CL&limit=0`),
        getJSON(`${GBIF}/species/${gbifKey}`)
      ]);
      gbifCount = a.count; gbifCL = b.count; gname = g;
    }
  } catch { /* GBIF opcional */ }
  try { if (t) hist = (await getJSON(`${INAT}/observations/histogram?taxon_id=${t.id}&date_field=observed&interval=month_of_year&quality_grade=research&lat=${S.pos.lat}&lng=${S.pos.lng}&radius=200`)).results.month_of_year; } catch { /* opcional */ }
  if (seq !== renderFicha.seq) return;
  const photos = (t?.taxon_photos || []).slice(0, 8).map((p) => p.photo);
  if (!photos.length && t?.default_photo) photos.push(t.default_photo);
  const fam = (t?.ancestors || []).find((a) => a.rank === 'family')?.name || gname?.family || sp.family || '';
  const ord = (t?.ancestors || []).find((a) => a.rank === 'order')?.name || gname?.order || '';
  // Prioridad: estado nacional (Chile) > UICN global > cualquier otro registrado en iNaturalist.
  const css = t?.conservation_statuses || [];
  const cs = css.find((c) => /chile/i.test(c.place?.display_name || c.place?.name || '')) || css.find((c) => /iucn/i.test(c.authority || '')) || t?.conservation_status || css[0];
  const norm = (s) => {
    const v = String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    if (/^(lc|nt|vu|en|cr|dd|ew|ex)$/.test(v)) return v.toUpperCase();
    return [[/critic/, 'CR'], [/casi|near/, 'NT'], [/en peligro|endangered/, 'EN'], [/vulnerable/, 'VU'], [/preocupacion|least/, 'LC'], [/insuficiente|deficient/, 'DD']].find(([r]) => r.test(v))?.[1] || '';
  };
  const iucnCode = norm(cs?.status);
  const listed = (t?.listed_taxa || []);
  const summary = t?.wikipedia_summary ? t.wikipedia_summary.replace(/<[^>]+>/g, '') : '';
  const collected = S.collection.some((c) => c.taxonId === t?.id && c.status !== 'pendiente');
  S.ficha = { sp: Object.assign({}, sp, { inatId: t?.id ?? sp.inatId, sci, common: t?.preferred_common_name || sp.common, family: fam, photo: photoUrl(t?.default_photo, 'square') || sp.photo, photoM: photoUrl(t?.default_photo, 'medium') || sp.photoM }), t, gbifKey, gbifCount, iucnCode };
  const hmax = hist ? Math.max(1, ...Object.values(hist)) : 1;
  const tags = [
    sp.native ? '<span class="chip">Nativa</span>' : '', sp.endemic ? '<span class="chip blue">Endémica</span>' : '',
    sp.threatened ? '<span class="chip orange">Amenazada</span>' : '', t?.establishment_means?.establishment_means === 'introduced' ? '<span class="chip gray">Introducida</span>' : ''
  ].join('');
  const iucn = ['LC', 'NT', 'VU', 'EN', 'CR'];
  const csName = { LC: 'Preocupación menor', NT: 'Casi amenazada', VU: 'Vulnerable', EN: 'En peligro', CR: 'En peligro crítico', DD: 'Datos insuficientes', EW: 'Extinta en estado silvestre', EX: 'Extinta' };
  el.innerHTML = `
    <div class="hero" id="hero" style="background-image:url('${esc(photoUrl(photos[0], 'large') || photoUrl(photos[0], 'medium'))}')">
      <a class="fab round back" href="#especies" aria-label="Volver al listado">${I.back}</a>
      ${collected ? `<span class="chip" style="position:absolute;top:22px;right:14px;background:var(--g900);color:#fff">En tu colección</span>` : ''}
      <span class="attr" id="hero-attr">${esc(photos[0]?.attribution || '')}</span>
    </div>
    ${photos.length > 1 ? `<div class="gallery">${photos.map((p, i) => `<button class="${i ? '' : 'on'}" data-photo="${i}" aria-label="Foto ${i + 1}" style="background-image:url('${esc(photoUrl(p, 'square'))}')"></button>`).join('')}</div>` : ''}
    <div class="fbody">
      <div style="display:flex;flex-direction:column;gap:6px">
        ${tags ? `<div style="display:flex;gap:6px;flex-wrap:wrap">${tags}</div>` : ''}
        <h1 style="margin:4px 0 0;font-size:30px">${esc(cap(t?.preferred_common_name) || sp.common || sci)}</h1>
        <div class="sci" style="font-size:21px;color:var(--ink2)">${esc(sci)}</div>
        <div class="al-row" id="al-row">${aliasRowHtml(S.ficha.sp)}</div>
        <div class="muted" style="font-size:14px">${fam ? `Familia ${esc(fam)}` : ''}${ord ? ` · Orden ${esc(ord)}` : ''}</div>
      </div>
      <div class="mini" style="gap:14px">
        <div class="iucn" aria-hidden="true">${iucn.map((c) => `<span class="${c === iucnCode ? `on ${c !== 'LC' && c !== 'NT' ? 't' : ''}` : ''}">${c}</span>`).join('')}</div>
        <div class="info"><b style="font-size:15px">${esc(csName[iucnCode] || (cs ? cs.status : 'Sin evaluación registrada'))}</b><span class="muted" style="font-size:13px">Estado de conservación${cs?.authority ? ` · ${esc(cs.authority)}` : ''}${cs?.place?.display_name ? ` · ${esc(cs.place.display_name)}` : ''}</span></div>
      </div>
      ${summary ? `<p class="summary">${esc(summary)}</p>` : ''}
      <section style="display:flex;flex-direction:column;gap:10px"><h2>Distribución</h2><div id="dist-map"></div><span class="muted" style="font-size:12px">Densidad de ocurrencias GBIF · tu ubicación en azul</span></section>
      ${hist ? `<section style="display:flex;flex-direction:column;gap:8px"><h2>Observaciones por mes</h2><div class="months">${MONTHS.map((_, i) => `<i style="height:${Math.round(((hist[i + 1] || 0) / hmax) * 100)}%" title="${nf(hist[i + 1] || 0)}"></i>`).join('')}</div><div class="mlabels">${MONTHS.map((m) => `<span>${m}</span>`).join('')}</div><span class="muted" style="font-size:12px">iNaturalist · grado investigación · 200 km a la redonda</span></section>` : ''}
      <section style="display:flex;flex-direction:column;gap:10px"><h2>Registros</h2>
        <div class="two"><div class="rec"><small>GBIF</small><b>${nf(gbifCount)}</b><span class="muted" style="font-size:12px">ocurrencias · ${nf(gbifCL)} en Chile</span></div>
        <div class="rec"><small>INATURALIST</small><b>${nf(t?.observations_count)}</b><span class="muted" style="font-size:12px">observaciones en el mundo</span></div></div>
        ${sp.dist != null ? `<div style="font-size:14px;color:var(--ink2)">En tu radio de ${S.radius} km: <b style="color:var(--ink)">${nf(sp.inatCount + sp.gbifCount)} registros</b> · el más cercano a ${fmtDist(sp.dist)}</div>` : ''}
      </section>
      <div style="display:flex;flex-direction:column;gap:8px">
        <div class="two">
          <a class="btn outline" href="${gbifKey ? `https://www.gbif.org/species/${gbifKey}` : `https://www.gbif.org/species/search?q=${encodeURIComponent(sci)}`}" target="_blank" rel="noopener">Ver en GBIF${I.ext}</a>
          <a class="btn outline" href="${t ? `https://www.inaturalist.org/taxa/${t.id}` : `https://www.inaturalist.org/taxa/search?q=${encodeURIComponent(sci)}`}" target="_blank" rel="noopener">Ver en iNaturalist${I.ext}</a>
        </div>
        ${sp.dist != null ? (isCaptured(sp) ? `<div class="note" style="display:flex;gap:8px;align-items:center">${I.check}<span>Ya capturaste esta especie. Si eliminas su captura vuelve a estar disponible en el mapa.</span></div>` : `<button class="btn light" data-capture="${esc(sp.id)}">${I.cam}Capturar esta especie</button>`) : ''}
        <button class="btn" data-act="ficha-pdf">${I.dl}Descargar ficha (PDF)</button>
      </div>
    </div>`;
  el._photos = photos;
  const dm = L.map('dist-map', { zoomControl: false, attributionControl: false, scrollWheelZoom: false }).setView([S.pos.lat, S.pos.lng], 4);
  L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Light_Gray_Base/MapServer/tile/{z}/{y}/{x}', { maxZoom: 16 }).addTo(dm);
  if (gbifKey) L.tileLayer(`https://api.gbif.org/v2/map/occurrence/density/{z}/{x}/{y}@1x.png?taxonKey=${gbifKey}&bin=hex&hexPerTile=40&style=green2.poly`, { maxZoom: 12, opacity: 0.85 }).addTo(dm);
  L.circleMarker([S.pos.lat, S.pos.lng], { radius: 6, color: '#fff', weight: 2, fillColor: '#2F80ED', fillOpacity: 1 }).addTo(dm);
}
async function fichaPdf() {
  const f = S.ficha; if (!f) return;
  const doc = new jspdf.jsPDF();
  let y = 18;
  doc.setFontSize(20); doc.text(f.sp.common || f.sp.sci, 14, y); y += 8;
  doc.setFont(undefined, 'italic'); doc.setFontSize(14); doc.text(f.sp.sci, 14, y); doc.setFont(undefined, 'normal'); y += 8;
  try {
    const src = f.sp.photoM;
    if (src) {
      const blob = await fetch(src).then((r) => r.blob());
      const data = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(blob); });
      doc.addImage(data, 'JPEG', 14, y, 80, 60); y += 64;
      doc.setFontSize(8); doc.text(f.t?.default_photo?.attribution || '', 14, y); y += 6;
    }
  } catch { /* foto opcional */ }
  doc.setFontSize(11);
  const lines = [
    `Familia: ${f.sp.family || '—'}`, `Estado de conservación: ${f.iucnCode || 'sin evaluación registrada'}`,
    `Registros GBIF: ${nf(f.gbifCount)} · Observaciones iNaturalist: ${nf(f.t?.observations_count)}`,
    f.sp.dist != null ? `Registro más cercano: ${fmtDist(f.sp.dist)} de ${S.posLabel}` : '',
    f.t ? `iNaturalist: https://www.inaturalist.org/taxa/${f.t.id}` : '', f.gbifKey ? `GBIF: https://www.gbif.org/species/${f.gbifKey}` : ''
  ].filter(Boolean);
  lines.forEach((l) => { doc.text(l, 14, y); y += 6; });
  if (f.t?.wikipedia_summary) { y += 2; doc.text(doc.splitTextToSize(f.t.wikipedia_summary.replace(/<[^>]+>/g, ''), 180), 14, y); }
  doc.setFontSize(8); doc.text(`Nature Explorer · ${today()} · Datos: GBIF.org, iNaturalist.org`, 14, 288);
  doc.save(`ficha_${f.sp.sci.replace(/\s+/g, '_')}.pdf`);
}

/* ---------- validación (común a captura y nuevo registro) ---------- */
// Registros de una especie a menos de km de tu posición. Con conexión consulta iNaturalist y GBIF;
// sin conexión (o si ambas fallan) cuenta los registros de la zona guardada y devuelve offline: true.
async function recordsAround(taxon, km, lat = S.pos.lat, lng = S.pos.lng) {
  let failed = 0;
  const [a, b] = await Promise.all([
    getJSON(`${INAT}/observations?taxon_id=${taxon.id}&lat=${lat}&lng=${lng}&radius=${km}&quality_grade=research&per_page=0`).then((r) => r.total_results).catch(() => { failed++; return 0; }),
    (async () => {
      const m = await getJSON(`${GBIF}/species/match?name=${encodeURIComponent(taxon.name)}&kingdom=Plantae`);
      const k = m.speciesKey || m.usageKey;
      if (!k || m.matchType === 'NONE') return 0;
      return (await getJSON(`${GBIF}/occurrence/search?taxonKey=${k}&geoDistance=${lat},${lng},${km}km&limit=0`)).count;
    })().catch(() => { failed++; return 0; })
  ]);
  if (failed < 2) return { n: a + b, offline: false };
  const zone = loadZone();
  const key = key2(taxon.name);
  const n = (zone?.points || []).filter((p) => p.k === key && dist({ lat, lng }, p) <= km * 1000).length;
  return { n, offline: true, inZone: !!zone?.species.some((s) => key2(s.sci) === key), zoneKm: zone?.radius || 0 };
}
async function classify(taxon, lat, lng) {
  const near = await recordsAround(taxon, S.radius, lat, lng);
  if (near.n > 0) return { status: 'validada', near: near.n, offline: near.offline };
  if (near.offline) {
    // Sin señal solo se conoce la zona guardada: se clasifica de forma provisional y se verifica al volver la conexión.
    return { status: near.inZone ? 'nuevo_local' : 'ampliacion', near: 0, offline: true, provisional: true };
  }
  const wide = await recordsAround(taxon, 50, lat, lng);
  return { status: wide.n > 0 ? 'nuevo_local' : 'ampliacion', near: 0, wide: wide.n };
}
async function criteriaFor(taxon, hasPhoto, usedAI) {
  const month = new Date().getMonth() + 1;
  const [near1, wide, hist] = await Promise.all([
    recordsAround(taxon, 1), recordsAround(taxon, 50),
    getJSON(`${INAT}/observations/histogram?taxon_id=${taxon.id}&date_field=observed&interval=month_of_year&quality_grade=research&lat=${S.pos.lat}&lng=${S.pos.lng}&radius=200`).then((r) => r.results.month_of_year).catch(() => null)
  ]);
  const inMonth = hist ? hist[month] || 0 : 0;
  const off = wide.offline ? ' (zona guardada)' : '';
  return [
    { ok: hasPhoto, label: 'Fotografía del usuario', d: usedAI ? 'Analizada por visión de iNaturalist' : hasPhoto ? 'Adjunta (sin análisis visual)' : 'Sin foto' },
    { ok: wide.n > 0, label: 'Distribución geográfica', d: wide.n > 0 ? `${nf(wide.n)} registros${wide.offline ? ` en ${wide.zoneKm} km` : ' en 50 km'}${off}` : `Sin registros${off}` },
    { ok: inMonth > 0, label: 'Época del año', d: hist ? `${nf(inMonth)} obs. en ${new Date().toLocaleString('es', { month: 'long' })}` : 'Se verifica con conexión' },
    { ok: near1.n > 0, label: 'Registros cercanos', d: `${nf(near1.n)} en 1 km${near1.offline ? ' (zona guardada)' : ''}` },
    { ok: !!taxon.is_active || taxon.is_active == null, label: 'Catálogo taxonómico', d: navigator.onLine ? 'iNaturalist · GBIF Backbone' : 'Catálogo de la zona guardada' }
  ];
}
async function computerVision(file, lat, lng) {
  // Requiere un token de API de iNaturalist (https://www.inaturalist.org/users/api_token), válido 24 h.
  if (!settings.token || !navigator.onLine) return null;
  const fd = new FormData();
  fd.append('image', file); fd.append('lat', lat); fd.append('lng', lng); fd.append('observed_on', today());
  const r = await getJSON(`${INAT}/computervision/score_image?locale=es`, { method: 'POST', headers: { Authorization: settings.token }, body: fd });
  return r.results.filter((x) => x.taxon.iconic_taxon_id === PLANTAE || x.taxon.iconic_taxon_name === 'Plantae').slice(0, 5)
    .map((x) => ({ taxon: x.taxon, pct: Math.round(x.combined_score ?? x.vision_score ?? 0) }));
}
async function shrink(file, max = 640) {
  // Se libera la imagen original apenas se reduce: las fotos de cámara pesan mucho y sin liberar el teléfono se queda sin memoria.
  const url = URL.createObjectURL(file);
  let img, done = () => {};
  try {
    img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
  } catch {
    if (!window.createImageBitmap) { URL.revokeObjectURL(url); throw new Error('imagen'); }
    img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    done = () => img.close?.();
  }
  URL.revokeObjectURL(url);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  done();
  const out = c.toDataURL('image/jpeg', 0.78);
  c.width = c.height = 0;
  return out;
}
/* ---------- cámara dentro de la app ---------- */
// Al abrir la cámara del teléfono (otra app), el navegador puede cerrarse por falta de memoria y la foto no llega.
// Por eso se fotografía dentro de la app; si no se puede, queda el botón para usar la cámara del teléfono.
const camOk = () => !!navigator.mediaDevices?.getUserMedia && window.isSecureContext;
let camStream = null, camFor = null;
function stopCamera() { camStream?.getTracks().forEach((tr) => tr.stop()); camStream = null; }
function closeCamera() {
  stopCamera(); camFor = null; headStop();
  const el = $('#camx');
  if (el) { el.hidden = true; el.innerHTML = ''; }
}
async function openCamera(target) {
  closeModal();
  headStart();
  const run = (camFor = { target });
  let el = $('#camx');
  if (!el) { el = document.createElement('div'); el.id = 'camx'; el.className = 'camx'; $('#phone').appendChild(el); }
  el.hidden = false;
  el.innerHTML = `<video playsinline muted autoplay></video><div class="camx-msg">Abriendo la cámara…</div>
    <div class="camx-bar"><button class="camx-x" data-act="cam-close" aria-label="Cerrar la cámara">${I.x}</button><button class="camx-shot" data-act="cam-shot" aria-label="Tomar la foto" disabled><i></i></button>
    <label class="camx-alt" aria-label="Usar la cámara del teléfono">${I.cam}<span>Cámara del teléfono</span><input type="file" accept="image/*" capture="environment" class="sr" data-photo-input="${target}" data-src="cam" data-camx="1"></label></div>`;
  try {
    const st = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 4096 }, height: { ideal: 3072 } } });
    if (camFor !== run) { st.getTracks().forEach((tr) => tr.stop()); return; }
    camStream = st;
    const v = el.querySelector('video');
    v.srcObject = st;
    await v.play().catch(() => {});
    el.querySelector('.camx-msg').hidden = true;
    el.querySelector('.camx-shot').disabled = false;
  } catch {
    if (camFor !== run) return;
    el.querySelector('.camx-msg').innerHTML = 'No se pudo abrir la cámara aquí. Revisa que el navegador tenga permiso de cámara, o toca <b>Cámara del teléfono</b>.';
  }
}
async function cameraShot() {
  const el = $('#camx'), v = el?.querySelector('video'), f = camFor;
  if (!v || !f || !camStream || !v.videoWidth) return;
  const btn = el.querySelector('.camx-shot');
  btn.disabled = true;
  el.querySelector('.camx-msg').hidden = false;
  el.querySelector('.camx-msg').textContent = 'Tomando la foto…';
  let blob = null;
  // Con ImageCapture se obtiene la foto en la resolución completa de la cámara; si no, un cuadro del video.
  try { if ('ImageCapture' in window) blob = await new ImageCapture(camStream.getVideoTracks()[0]).takePhoto(); } catch { blob = null; }
  if (!blob) {
    const cv = document.createElement('canvas');
    cv.width = v.videoWidth; cv.height = v.videoHeight;
    cv.getContext('2d').drawImage(v, 0, 0);
    blob = await new Promise((r) => cv.toBlob(r, 'image/jpeg', 0.92));
    cv.width = cv.height = 0;
  }
  if (camFor !== f) return;
  const info = { shot: localNowS(), head: headNow(), alt: altNow() };
  closeCamera();
  if (!blob) { toast('No se pudo tomar la foto. Inténtalo de nuevo.'); return; }
  sfx('pop');
  const file = new File([blob], `foto-${Date.now()}.jpg`, { type: blob.type || 'image/jpeg', lastModified: Date.now() });
  file.nx = info;
  usePhotoFiles(f.target, [file], 'cam');
}
// Entrega las fotos elegidas a la pantalla que las pidió.
function usePhotoFiles(target, files, src) {
  if (!files?.length) return;
  if (target === 'capture') onCapturePhoto(files[0]);
  else if (target === 'nuevo') { closeModal(); onNuevoPhoto(files, 'add', src); }
  else if (target === 'nuevo-replace') { closeModal(); onNuevoPhoto(files, 'replace', src); }
}
const taxonToSp = (t) => ({ id: String(t.id), inatId: t.id, sci: t.name, common: cap(t.preferred_common_name), photo: photoUrl(t.default_photo, 'square'), photoM: photoUrl(t.default_photo, 'medium') });
function addToCollection(entry) {
  const i = S.collection.findIndex((c) => c.uid === entry.uid);
  if (i >= 0) S.collection[i] = entry; else S.collection.unshift(entry);
  saveCollection();
  renderPhotoPins();
}

/* ---------- captura ---------- */
const STATUS_XP = { validada: 50, nuevo_local: 150, ampliacion: 300 };
// Dato curioso: primeras frases del resumen de Wikipedia que entrega iNaturalist (o uno según su tipo).
async function loadFact(c) {
  const sp = c.sp;
  const fallback = sp.endemic ? 'Es endémica: en ningún otro lugar del planeta crece de forma natural. Cuidarla depende de quienes viven aquí.'
    : sp.threatened ? 'Está amenazada. Cada observación real ayuda a científicos a saber dónde sigue viviendo y cómo protegerla.'
    : 'Cada foto que validas se suma a millones de registros que científicos de todo el mundo usan para estudiar la naturaleza.';
  try {
    if (!sp.inatId) throw new Error('sin id');
    const t = (await getJSON(`${INAT}/taxa/${sp.inatId}?locale=es`)).results[0];
    const txt = (t?.wikipedia_summary || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
    const sents = txt.match(/[^.!?]+[.!?]/g) || [];
    let fact = '';
    for (const s of sents) { if ((fact + s).length > 230) break; fact += s; }
    c.fact = fact.trim() || fallback;
  } catch { c.fact = fallback; }
  if (S.capture === c && c.step === 'capturada' && route().name === 'captura') renderCaptura();
}
// Animación de captura (estilo juego): la semilla vuela hacia la planta que gira, la absorbe,
// cae y se sacude tres veces; luego un destello y «¡Capturada!». Con movimiento reducido se salta.
function capThrow() {
  const c = S.capture;
  if (!c || c.step !== 'carta' || c.throwing) return;
  const stage = $('#cap-stage'), btn = $('.cap-throw');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finish = () => {
    if (S.capture !== c || route().name !== 'captura') return;
    c.throwing = false; c.step = 'capturada';
    playCaptureSound(); renderCaptura();
  };
  if (!stage || reduce) { finish(); return; }
  c.throwing = true;
  if (btn) { btn.disabled = true; btn.textContent = 'Capturando…'; }
  // Recorridos según el alto real del escenario: la semilla entra desde abajo y cae sobre el círculo de luz.
  const h = stage.clientHeight;
  stage.style.setProperty('--toss', `${Math.round(h / 2 + 70)}px`);
  stage.style.setProperty('--drop', `${Math.round(h / 2 - 72)}px`);
  const at = (ms, fn) => setTimeout(() => { if (S.capture === c && c.throwing) fn(); }, ms);
  stage.classList.add('go', 'throw'); sfx('toss');
  at(620, () => { stage.classList.add('absorb'); sfx('absorb'); vibrate(30); });
  at(1150, () => stage.classList.add('drop'));
  [1500, 2050, 2600].forEach((ms) => at(ms, () => { sfx('wobble'); vibrate(25); }));
  at(1450, () => stage.classList.add('wobble'));
  at(3050, () => { stage.classList.add('done'); sfx('badge'); vibrate([40, 40, 90]); });
  at(4100, finish);
}
function startCapture(id, d) {
  const sp = findSp(id);
  if (!sp) return;
  const p = S.points.filter((x) => x.sp === sp).sort((a, b) => dist(S.pos, a) - dist(S.pos, b))[0];
  const sim = !!S.sim && S.points.some((x) => x.sim && x.sp === sp);
  S.capture = { sp, step: 'carta', d: d ?? (p ? dist(S.pos, p) : sp.dist), uid: `c${Date.now()}`, sim };
  selectPoint(null);
  location.hash = '#captura';
}
const RES = {
  validada: { tag: 'Observación validada', title: 'Registro cercano confirmado.', body: 'Esta especie ya posee registros cercanos. Tu observación fue agregada a tu colección.', cls: '', icon: 'check', bg: 'var(--g100)', fg: 'var(--g900)' },
  nuevo_local: { tag: 'Posible nuevo registro local', title: 'No hay registros cercanos de esta especie.', body: 'No existen registros cercanos para esta especie dentro del radio seleccionado.', cls: 'amber', icon: 'star', bg: 'var(--amber50)', fg: 'var(--amber)' },
  ampliacion: { tag: 'Posible ampliación de distribución', title: 'Fuera de su distribución conocida.', body: 'No hay registros de esta especie en 50 km. Si la comunidad lo confirma, tu observación ampliaría su distribución conocida.', cls: 'blue', icon: 'globe', bg: 'var(--blue50)', fg: 'var(--blue)' }
};
function progress(step) {
  const v = ['validar', 'camara', 'ia', 'resultado'].includes(step), c = step === 'resultado';
  return `<div class="progress"><span class="on">Capturar</span><i class="on"></i><span class="${v ? 'on' : ''}">Validar</span><i class="${c ? 'on' : ''}"></i><span class="${c ? 'on' : ''}">Coleccionar</span></div>`;
}
function renderCaptura() {
  const el = $('#s-captura');
  const c = S.capture;
  if (!c) { el.innerHTML = `<div class="state" style="padding-top:120px">Acércate a un registro en el mapa para capturarlo.<a class="btn" href="#mapa" style="width:auto">Ir al mapa</a></div>`; return; }
  const sp = c.sp;
  const mini = (extra = '') => `<div class="mini">${thumb(sp.photo)}<div class="info"><b style="font-size:16px">${esc(sp.common || sp.sci)}</b><span class="sci" style="font-size:14px;color:var(--ink2)">${esc(sp.sci)}</span></div>${extra}</div>`;
  el.classList.toggle('dark', c.step === 'carta' || c.step === 'capturada');
  const rr = rarity(sp);
  if (c.step === 'carta') {
    // Carta a pantalla completa: solo la planta girando y su nombre, para que la captura se vea entera.
    el.innerHTML = `<div class="flow cap-carta">
      <div class="cap-top"><a href="#mapa" class="fab fun round f-white" aria-label="Cerrar">${I.x}</a><span class="chip" style="background:var(--lime);color:var(--edge);border:2px solid var(--edge)">Especie encontrada</span><span style="width:44px"></span></div>
      <div class="cap-stage ${c.throwing ? 'go' : ''}" id="cap-stage" style="--rc:${rr.color}" aria-label="${esc(sp.common || sp.sci)} girando">
        <i class="cap-glow"></i><i class="cap-ring"></i>
        <div class="cap-spin"><div class="cap-face" style="background-image:url('${esc(sp.photoM)}')"></div><div class="cap-face cap-back" style="background-image:url('${esc(sp.photoM)}')"></div></div>
        ${'<i class="cap-spark"></i>'.repeat(6)}
        <div class="cap-orb" aria-hidden="true"><i></i></div>
        <div class="cap-burst" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<i style="--a:${i * 30}deg"></i>`).join('')}</div>
        <b class="cap-msg">¡Capturada!</b>
        <span class="attr">${esc(sp.attr)}</span></div>
      <b class="cap-name">${esc(sp.common || sp.sci)}</b>
      <button class="btn mint cap-throw" data-act="cap-throw" ${c.throwing ? 'disabled' : ''}>${c.throwing ? 'Capturando…' : 'Capturar'}</button></div>`;
  } else if (c.step === 'capturada') {
    if (!c.saved) {
      c.saved = true;
      const isNew = !S.collection.some((o) => o.taxonId === sp.inatId);
      addToCollection({ uid: c.uid, id: sp.id, taxonId: sp.inatId, sci: sp.sci, common: sp.common, photo: sp.photo, status: 'pendiente', date: today(), lat: S.pos.lat, lng: S.pos.lng, kind: 'captura', rarity: rr.id, endemic: sp.endemic, threatened: sp.threatened });
      setTimeout(() => addXP(10 + rr.xp + (isNew ? 25 : 0), 'captura'), 900);
      checkBadges(sp);
      loadFact(c);
    }
    el.innerHTML = `<div class="flow center" style="gap:16px">
      <div class="rings"><i></i><i></i><div class="card pop-in" style="width:170px;padding:8px;--rc:${rr.color}"><div class="ph" style="height:140px;background-image:url('${esc(sp.photoM)}')"></div><b style="display:block;padding:8px 4px 2px;color:var(--ink)">${esc(sp.common || sp.sci)}</b></div></div>
      <div class="pop-in" style="display:flex;flex-direction:column;gap:6px;align-items:center"><b style="font:600 34px var(--display);color:var(--g300)">Capturada</b>${rarBadge(sp)}<span class="sci" style="font-size:17px;color:var(--g100)">${esc(sp.sci)}</span></div>
      ${c.fact ? `<div class="fact pop-in"><b>¿Sabías que…?</b>${esc(c.fact)}</div>` : `<div style="font-size:14px;color:#BFCFC4;font-weight:700">Ya está en tu colección. Valídala con una foto.</div>`}
      <div class="cap-next pop-in"><button class="btn mint" data-step="camara">${I.cam}Validar con foto</button><a class="btn cap-explore" href="#mapa">Continuar explorando</a></div>
      <span style="font-size:13px;color:#BFCFC4;font-weight:700;max-width:300px">Si continúas sin foto, la captura queda guardada sin foto: después puedes tomarla o adjuntarla desde la galería al abrir el registro.</span></div>`;
  } else if (c.step === 'validar') {
    el.innerHTML = `${progress('validar')}<div class="flow" style="padding:28px 24px 24px;gap:18px">
      <div class="big-icon">${I.check}</div>
      <div style="display:flex;flex-direction:column;gap:10px"><span class="chip" style="align-self:flex-start">Capturada</span><h1 style="margin:0;font-size:28px;line-height:1.2">Ahora valídala a tu alrededor.</h1><p style="margin:0;font-size:16px;line-height:1.5;color:var(--ink2)">Agrega una fotografía para confirmar la observación.</p></div>
      ${mini('<span class="chip orange">Pendiente</span>')}
      <div class="note">La captura queda pendiente hasta que confirmes la planta con una foto real.</div>
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px"><button class="btn" data-step="camara">${I.cam}Agregar fotografía</button><a class="btn ghost" href="#mapa">Continuar explorando</a></div></div>`;
  } else if (c.step === 'camara') {
    el.innerHTML = `<div class="camera"><div class="view" style="${c.preview ? `background-image:url('${c.preview}')` : ''}">
      <div class="minicard">${thumb(sp.photo, 'sm')}<div style="display:flex;flex-direction:column"><b style="font-size:14px">${esc(sp.common || sp.sci)}</b><span class="sci" style="font-size:13px;color:var(--ink2)">${esc(sp.sci)}</span></div></div>
      <button class="fab round" data-step="validar" style="position:absolute;top:14px;right:14px;background:rgba(0,0,0,.5);color:#fff" aria-label="Cerrar cámara">${I.x}</button>
      <div class="hint">Busca la planta a tu alrededor y toma una fotografía para validar la observación.</div>
      ${c.sim ? '<button class="sim-shot" data-act="sim-photo">DEMO · Simular foto y validación</button>' : ''}</div>
      <div class="controls"><label class="cam-btn" aria-label="Elegir de la galería">${I.img}<input type="file" accept="image/*" class="sr" data-photo-input="capture"></label>
      <label class="shutter" data-cam="capture" aria-label="Tomar fotografía"><i></i><input type="file" accept="image/*" capture="environment" class="sr" data-photo-input="capture"></label><span style="width:48px"></span></div></div>`;
  } else if (c.step === 'ia') {
    const body = c.analyzing ? `<div class="state"><div class="spinner"></div>${esc(c.stage || 'Analizando…')}<button class="btn ghost" data-step="camara" style="width:auto">Cancelar y volver a la foto</button></div>`
      : c.error ? `<div class="note" style="background:var(--orange50);color:var(--orange)">${esc(c.error)}</div>
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px"><button class="btn" data-act="cap-retry">Reintentar análisis</button><button class="btn light" data-step="camara">Tomar otra foto</button><a class="btn ghost" href="#mapa">Guardar sin foto y continuar explorando</a></div>` : `
      <div class="note" style="display:flex;flex-direction:column;gap:8px"><b style="color:var(--ink2)">Se comparó</b>${(c.criteria || []).map((x) => `<div class="crit"><span class="${x.ok ? 'ok' : 'no'}">${x.ok ? I.check : I.x}</span><span>${esc(x.label)}</span><span class="d">${esc(x.d)}</span></div>`).join('')}</div>
      <b style="font-size:15px">Posibles coincidencias</b>
      ${c.usedAI ? '' : `<div class="note" style="background:var(--amber50);color:var(--amber)">Sin token de iNaturalist no hay reconocimiento visual. Confirma tú la especie; puedes activar la IA en Ajustes del mapa.</div>`}
      ${(c.matches || []).map((m, i) => `<button class="match ${c.pick === i ? 'on' : ''}" data-pick="${i}"><div style="display:flex;justify-content:space-between;align-items:center;gap:10px">${thumb(photoUrl(m.taxon.default_photo, 'square'), 'sm')}<div style="flex:1;display:flex;flex-direction:column;min-width:0"><span class="sci" style="font-size:16px">${esc(m.taxon.name)}</span><span class="muted" style="font-size:13px">${esc(cap(m.taxon.preferred_common_name))}${m.note ? ` · ${esc(m.note)}` : ''}</span></div>${m.pct != null ? `<b style="font-size:18px;color:var(--g900)">${m.pct} %</b>` : ''}</div>${m.pct != null ? `<div class="bar"><i style="width:${m.pct}%"></i></div>` : ''}</button>`).join('')}
      <div class="nv-savebar cap-bar"><button class="btn nv-save cap-confirm" data-act="cap-confirm" ${c.matches?.length && !c.confirming ? '' : 'disabled'}>${c.confirming ? '<span class="spinner sm"></span>Validando con registros cercanos…' : `${I.check}<span><b>Confirmar especie</b><i class="sci">${esc(c.matches?.[c.pick]?.taxon.name || '')}</i></span>`}</button>
      <button class="btn ghost" data-step="camara">Tomar otra foto</button></div>`;
    el.innerHTML = `${progress('ia')}<div class="flow">
      <button class="btn ghost" data-step="camara" style="width:auto;align-self:flex-start;height:40px;padding:0 4px;margin:-8px 0 -6px">${I.back}Volver a la cámara</button>
      <div style="display:flex;gap:12px;align-items:center"><div class="thumb" style="width:84px;height:84px;border-radius:14px;background-image:url('${c.preview}')"></div><div style="display:flex;flex-direction:column;gap:3px"><span class="over" style="color:var(--g900)">Identificación</span><b style="font-size:20px">${c.analyzing ? 'Analizando…' : c.error ? 'No se pudo analizar' : 'Análisis completado'}</b><span class="muted" style="font-size:13px">Tu foto · ${today()} · ${S.pos.lat.toFixed(4)}, ${S.pos.lng.toFixed(4)}</span></div></div>${body}</div>`;
  } else if (c.step === 'resultado') {
    const r = RES[c.result.status];
    const chosen = c.matches[c.pick].taxon;
    el.innerHTML = `${progress('resultado')}<div class="flow" style="padding:28px 24px 20px;gap:16px">
      <div class="big-icon" style="background:${r.bg};color:${r.fg}">${I[r.icon]}</div>
      <div style="display:flex;flex-direction:column;gap:8px"><span class="chip ${r.cls}" style="align-self:flex-start">${r.tag}</span><h1 style="margin:0;font-size:27px;line-height:1.2">${r.title}</h1><p style="margin:0;font-size:16px;line-height:1.5;color:var(--ink2)">${r.body}</p></div>
      <div class="mini" style="border:2px solid var(--g300)">${thumb(c.preview)}<div class="info"><b style="font-size:16px">${esc(cap(chosen.preferred_common_name) || chosen.name)}</b><span class="sci" style="font-size:14px;color:var(--ink2)">${esc(chosen.name)}</span></div>${c.matches[c.pick].pct != null ? `<div style="display:flex;flex-direction:column;align-items:flex-end"><b style="font-size:18px;color:var(--g900)">${c.matches[c.pick].pct} %</b><span class="muted" style="font-size:11px">confianza</span></div>` : ''}</div>
      <div class="note" style="display:flex;flex-direction:column;gap:6px;font-size:14px"><div style="display:flex;justify-content:space-between"><span>Registros en ${S.radius} km</span><b>${nf(c.result.near)}</b></div><div style="display:flex;justify-content:space-between"><span>Recompensa</span><b style="color:var(--g900)">+${c.xp || 0} XP</b></div></div>
      <div style="margin-top:auto;display:flex;flex-direction:column;gap:8px"><a class="btn" href="#mapa">Continuar explorando</a>
      <div class="two"><a class="btn outline" style="font-size:14px" href="https://www.inaturalist.org/observations/upload" target="_blank" rel="noopener">Publicar en iNaturalist</a><a class="btn light" style="font-size:14px" href="#coleccion">Mis observaciones</a></div></div></div>`;
  }
}
async function onCapturePhoto(file) {
  const c = S.capture;
  const run = (c.run = (c.run || 0) + 1);
  const alive = () => S.capture === c && c.run === run;
  const stage = (txt) => { c.stage = txt; if (alive() && route().name === 'captura') renderCaptura(); };
  c.file = file; c.error = null; c.matches = null; c.criteria = null; c.pick = 0;
  c.step = 'ia'; c.analyzing = true;
  stage('Preparando la foto…');
  try { c.preview = await shrink(file); } catch { c.preview = ''; }
  try {
    stage('Buscando la especie en el catálogo de iNaturalist…');
    // Sin conexión se usa la especie tal como quedó en la zona guardada.
    const capT = await (c.sp.inatId ? getJSON(`${INAT}/taxa/${c.sp.inatId}?locale=es`).then((r) => r.results[0]) : resolveTaxon(c.sp)).catch(() => null) || offlineTaxon(c.sp);
    if (!capT) throw new Error('Esta especie no está en el catálogo de iNaturalist, así que no se puede validar con foto.');
    if (!alive()) return;
    let matches = null;
    if (settings.token) {
      stage('Reconociendo la planta en tu foto…');
      try { matches = await computerVision(file, S.pos.lat, S.pos.lng); } catch { toast('La IA de iNaturalist no respondió (¿token vencido?). Confirma la especie tú.'); }
      if (!alive()) return;
    }
    c.usedAI = !!matches?.length;
    if (!c.usedAI) {
      const alt = S.species.filter((s) => s !== c.sp && s.inatId && s.family && s.family === c.sp.family).slice(0, 2);
      matches = [{ taxon: capT, pct: null, note: 'especie capturada' }, ...alt.map((s) => ({ taxon: { id: s.inatId, name: s.sci, preferred_common_name: s.common, default_photo: { square_url: s.photo } }, pct: null, note: `misma familia · ${fmtDist(s.dist)}` }))];
    }
    const idx = matches.findIndex((m) => m.taxon.id === capT.id);
    c.pick = idx >= 0 ? idx : 0;
    c.matches = matches;
    stage('Comparando distribución, época del año y registros cercanos…');
    c.criteria = await criteriaFor(capT, true, c.usedAI);
  } catch (e) {
    console.error(e);
    if (!alive()) return;
    c.error = /timeout|fetch|network|HTTP/i.test(e.message)
      ? 'No se pudo contactar a iNaturalist o GBIF. Revisa tu conexión y vuelve a intentarlo.'
      : e.message;
  }
  if (!alive()) return;
  c.analyzing = false;
  if (route().name === 'captura') renderCaptura();
}
async function confirmCapture() {
  const c = S.capture;
  if (c.confirming) return;
  const t = c.matches[c.pick].taxon;
  c.confirming = true; renderCaptura();
  try {
    // En DEMO la validación se simula: la especie queda confirmada con los registros reales que tiene en la zona.
    if (c.simShot) { await new Promise((r) => setTimeout(r, 900)); c.result = { status: 'validada', near: Math.max(1, (c.sp.inatCount || 0) + (c.sp.gbifCount || 0)), sim: true }; }
    else c.result = await classify(t);
  } catch (e) {
    console.error(e);
    c.confirming = false; renderCaptura();
    toast('No se pudo validar. Revisa tu conexión y vuelve a intentarlo.');
    return;
  }
  c.confirming = false;
  if (S.capture !== c) return;
  const prevEntry = S.collection.find((o) => o.uid === c.uid);
  const entry = Object.assign({}, prevEntry, { uid: c.uid, id: String(t.id), taxonId: t.id, sci: t.name, common: cap(t.preferred_common_name), photo: photoUrl(t.default_photo, 'square') || c.sp.photo, userPhoto: c.preview, status: c.result.status, conf: c.matches[c.pick].pct, date: today(), when: localNow(), lat: S.pos.lat, lng: S.pos.lng, kind: 'captura', pendingSync: !!c.result.offline, sim: !!c.simShot, ...photoInfo(c.simShot ? null : { shot: localNowS(), alt: altNow(), ...(c.file?.nx || {}) }) });
  phKeepHi(entry, c.simShot ? null : c.file);
  addToCollection(entry);
  c.xp = STATUS_XP[c.result.status] || 0;
  c.step = 'resultado'; renderCaptura();
  sfx(c.result.status === 'validada' ? 'badge' : 'levelup');
  setTimeout(() => addXP(c.xp, 'validación'), 600);
  checkBadges(null);
}

/* ---------- DEMO: plantas simuladas cerca ---------- */
// Pone especies reales de la zona a pocos metros de tu avatar para probar la captura y la validación sin caminar.
const SIM_N = 6;
function addSimPoints() {
  S.points = S.points.filter((p) => !p.sim);
  const pool = S.species.filter((s) => s.photo && s.inatId);
  if (!pool.length) return 0;
  // Mezcla rarezas: algunas de las más raras y luego las más comunes.
  const picks = [...pool].sort((a, b) => rarity(b).stars - rarity(a).stars).slice(0, 2)
    .concat([...pool].sort((a, b) => b.inatCount - a.inatCount).slice(0, SIM_N))
    .filter((s, i, a) => a.indexOf(s) === i).slice(0, SIM_N);
  const lat0 = S.pos.lat, lng0 = S.pos.lng, mLat = 111320, mLng = 111320 * Math.cos(lat0 * Math.PI / 180);
  // Las primeras quedan dentro de la distancia de captura; las dos últimas un poco más lejos para probar el radar.
  const cap = settings.capture;
  picks.forEach((sp, i) => {
    const d = i < picks.length - 2 ? cap * (0.3 + 0.15 * i) : cap * (1.8 + (i - picks.length + 2) * 0.8);
    const a = (i / picks.length) * Math.PI * 2 + 0.4;
    S.points.push({ src: 'sim', sim: true, sp, k: key2(sp.sci), lat: lat0 + (Math.sin(a) * d) / mLat, lng: lng0 + (Math.cos(a) * d) / mLng });
  });
  return picks.length;
}
function toggleSim() {
  if (!S.sim && S.loading) { toast('Espera a que carguen las plantas de la zona.'); return; }
  S.sim = !S.sim;
  if (S.sim) {
    const n = addSimPoints();
    if (!n) { S.sim = false; toast('No hay especies con foto en esta zona para simular.'); return; }
    toast(`DEMO: ${n} plantas simuladas alrededor de tu avatar. Toca una para capturarla.`);
    sfx('pop');
  } else {
    S.points = S.points.filter((p) => !p.sim);
    if (S.selected?.sim) S.selected = null;
    toast('DEMO desactivado.');
  }
  renderSim(); renderPoints(); renderNear(); radarCheck(true);
}
function renderSim() {
  const b = $('#btn-sim');
  if (!b) return;
  b.classList.toggle('on', !!S.sim);
  b.setAttribute('aria-pressed', S.sim ? 'true' : 'false');
}
// Simula la foto de validación con la imagen de la especie y una identificación de la IA.
async function simCapturePhoto() {
  const c = S.capture;
  if (!c) return;
  const run = (c.run = (c.run || 0) + 1);
  const alive = () => S.capture === c && c.run === run;
  const sp = c.sp;
  c.simShot = true; c.file = null; c.error = null; c.criteria = null; c.matches = null; c.pick = 0;
  c.preview = sp.photoM || sp.photo; c.step = 'ia'; c.analyzing = true;
  for (const st of ['Preparando la foto (DEMO)…', 'Reconociendo la planta en tu foto (simulado)…', 'Comparando distribución, época del año y registros cercanos…']) {
    c.stage = st;
    if (alive() && route().name === 'captura') renderCaptura();
    await new Promise((r) => setTimeout(r, 750));
    if (!alive()) return;
  }
  const asTaxon = (s) => ({ id: s.inatId, name: s.sci, preferred_common_name: s.common, default_photo: { square_url: s.photo } });
  const alt = S.species.filter((s) => s !== sp && s.inatId && s.photo).slice(0, 2);
  const pct = 88 + Math.floor(Math.random() * 10);
  c.matches = [{ taxon: asTaxon(sp), pct, note: 'DEMO' }, ...alt.map((s, i) => ({ taxon: asTaxon(s), pct: i ? 1 : Math.max(1, 98 - pct) }))];
  c.usedAI = true;
  const rec = (sp.inatCount || 0) + (sp.gbifCount || 0);
  c.criteria = [
    { ok: true, label: 'Fotografía del usuario', d: 'Simulada (DEMO)' },
    { ok: true, label: 'Distribución geográfica', d: `${nf(rec)} registros reales en la zona` },
    { ok: true, label: 'Época del año', d: 'Simulado (DEMO)' },
    { ok: true, label: 'Registros cercanos', d: 'Planta simulada junto a tu avatar' },
    { ok: true, label: 'Catálogo taxonómico', d: 'iNaturalist · GBIF Backbone' }
  ];
  c.analyzing = false;
  if (alive() && route().name === 'captura') renderCaptura();
}

/* ---------- banner de publicidad ---------- */
// Franja delgada sobre la barra inferior; los avisos se desplazan solos. Si se cierra, vuelve a aparecer a los 10 s.
// Para usar los logos oficiales, pon el archivo en `img` (por ejemplo 'img/bancochile.png').
const ADS = [
  { name: 'Banco de Chile', tag: 'Apoya la ciencia ciudadana', color: '#002D72', accent: '#FFFFFF', img: '' },
  { name: 'CORFO', tag: 'Impulsa la innovación en Chile', color: '#E1251B', accent: '#FFFFFF', img: '' }
];
const AD_BACK_MS = 10000;
let adT;
function closeAd() {
  $('#phone').classList.add('ad-off');
  clearTimeout(adT);
  adT = setTimeout(() => $('#phone').classList.remove('ad-off'), AD_BACK_MS);
}
function renderAd() {
  const el = $('#ad-banner');
  if (!el) return;
  $('#phone').classList.remove('ad-off');
  const item = (a) => `<span class="ad-item">${a.img ? `<img src="${esc(a.img)}" alt="${esc(a.name)}">` : `<span class="ad-logo" style="--ab:${a.color};--af:${a.accent}">${esc(a.name)}</span>`}<span class="ad-tag">${esc(a.tag)}</span></span>`;
  const run = ADS.map(item).join('');
  el.innerHTML = `<span class="ad-label">Publicidad</span><div class="ad-track" aria-hidden="true"><div class="ad-run">${run}${run}${run}${run}</div></div><span class="sr">Publicidad: ${ADS.map((a) => a.name).join(' y ')}</span><button class="ad-x" data-act="ad-close" aria-label="Cerrar publicidad">${I.x}</button>`;
}

/* ---------- nuevo registro ---------- */
// Pantalla 4 del prototipo: todo el nuevo registro en una sola vista (fotos, ubicación, fecha, identificación y guardado).
function nuevoState() {
  // Se identifica buscando en el catálogo o se deja para después (la IA lo hace en Mis Registros).
  return S.nuevo || (S.nuevo = { photos: [], main: 0, mode: 'cat', sel: null, q: '', catalog: [], notes: '', place: '', uid: `n${Date.now()}`, when: localNow() });
}
const hasLoc = (p) => p && Number.isFinite(p.lat) && Number.isFinite(p.lng);
// La ubicación de la observación es la de la foto principal (o la de otra foto si la principal no tiene).
function syncNuevoLoc(n) {
  // Un registro guardado sin fotos (p. ej. una captura sin validar) conserva su propia ubicación.
  if (n.edit && !n.photos.length) return false;
  const p = hasLoc(n.photos[n.main]) ? n.photos[n.main] : n.photos.find(hasLoc);
  const lat = p ? p.lat : null, lng = p ? p.lng : null;
  const changed = lat !== n.lat || lng !== n.lng;
  n.lat = lat; n.lng = lng;
  return changed;
}
function localNow() {
  const d = new Date();
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}
const fmtWhen = (v) => new Date(v).toLocaleString('es-CL', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const nvTabs = (tab) => `<div class="nv-tabs" role="tablist"><button role="tab" class="${tab === 'nuevo' ? 'on' : ''}" aria-selected="${tab === 'nuevo'}" data-nvtab="nuevo">Nuevo Registro</button><button role="tab" class="${tab === 'mis' ? 'on' : ''}" aria-selected="${tab === 'mis'}" data-nvtab="mis">Mis Registros</button></div>`;
// De dónde salió la ubicación de cada foto.
const LOC_SRC = { registro: 'del registro', foto: 'de la foto', gps: 'GPS', actual: 'GPS · la foto no traía', mapa: 'ajustada en el mapa' };
function nvLocTexts(n) {
  const p = n.photos[n.main];
  const t = `Ubicación${n.photos.length > 1 ? ` · foto ${n.main + 1}` : ''}${p?.src ? ` (${LOC_SRC[p.src]})` : ''}`;
  const sub = n.lat == null ? ((n.edit ? n.mapOpen : n.mapEdit || settings.nvMapHide === false) ? 'Sin ubicación · toca el mapa' : 'Sin ubicación · toca «Editar»') : n.place || `${n.lat.toFixed(5)}, ${n.lng.toFixed(5)}`;
  return [t, sub];
}
function updateNvLoc() {
  const n = S.nuevo, a = $('#nv-loc-t'), b = $('#nv-loc-s');
  if (!n || !a) return;
  [a.textContent, b.textContent] = nvLocTexts(n);
  updateNvUtm();
}
// Redibuja una pantalla sin moverla: si sigue siendo la misma vista, conserva el desplazamiento.
function keepScroll(el, key, draw) {
  const same = el.dataset.vk === key, f = el.querySelector('.flow');
  const t1 = same && f ? f.scrollTop : 0, t2 = same ? el.scrollTop : 0;
  draw();
  el.dataset.vk = key;
  if (same) { const f2 = el.querySelector('.flow'); if (f2) f2.scrollTop = t1; el.scrollTop = t2; }
}
const nvKey = () => (S.nvTab === 'mis' ? 'mis' : `nv|${S.nuevo?.uid || ''}|${S.nuevo?.fcOpen ? 'fc' : ''}|${S.nuevo?.saved ? 's' : ''}|${S.nuevo?.photos?.length ? 1 : 0}`);
// Lleva a la vista (sin saltos) el control que se acaba de abrir y le da el foco.
function nvFocus(sel, focus = true) {
  const t = $(sel);
  if (!t) return;
  if (focus) t.focus({ preventScroll: true });
  t.scrollIntoView({ block: 'nearest' });
}
function renderNuevo() { keepScroll($('#s-nuevo'), nvKey(), drawNuevo); }
function drawNuevo() {
  const el = $('#s-nuevo');
  if (S.nvTab === 'mis') { renderMisRegistros(); return; }
  const n = nuevoState();
  if (n.fcOpen && !n.saved && (n.photos.length || n.edit)) { renderFormulario(el, n); return; }
  const dirty = !n.saved && n.photos.length > 0;
  const head = n.edit ? `<header class="head"><div class="title-row"><a href="${esc(n.back)}" class="icon-btn" aria-label="Volver sin guardar">${I.back}</a><div style="flex:1;min-width:0"><h1>${n.kind === 'nuevo' ? 'Detalle del registro' : 'Detalle de la captura'}</h1><span class="muted" style="font-size:13px">Si vuelves sin guardar, no se aplican los cambios.</span></div><span class="rf-chip">En tu colección</span></div></header>`
    : `<header class="head"><div class="title-row"><a href="#mapa" class="icon-btn" aria-label="Volver al mapa">${I.back}</a><div style="flex:1;min-width:0"><h1>Nuevo Registro (Flora)</h1><span class="muted" style="font-size:13px">${dirty ? 'Si vuelves sin guardar, se descarta lo ingresado' : 'Fotografía una planta y ayúdanos a conocer la biodiversidad'}</span></div>${dirty ? `<button class="nv-discard" data-act="nv-discard" aria-label="Descartar registro y empezar de nuevo">${I.trash}<span>Descartar</span></button>` : ''}</div>${nvTabs('nuevo')}</header>`;
  if (n.saved) {
    const later = !n.result;
    el.innerHTML = `${head}<div class="flow center" style="gap:14px"><div class="big-icon">${I.check}</div><h1 style="margin:0;font-size:26px">Observación guardada</h1><p class="muted" style="margin:0;max-width:300px;line-height:1.5">${later ? `Quedó en Mis Registros como «sin identificar». ${settings.token ? 'La IA de iNaturalist la identificará automáticamente.' : 'Agrega tu token de iNaturalist en Ajustes para que la IA la identifique.'}` : `Quedó en Mis Registros como «${esc(RES[n.result.status].tag.toLowerCase())}».`}</p>
      <div style="align-self:stretch;display:flex;flex-direction:column;gap:8px;margin-top:16px"><button class="btn" data-nvtab="mis">Ver mis registros</button><button class="btn light" data-act="nv-reset">Registrar otra</button></div></div>`;
    return;
  }
  if (!n.photos.length && !n.edit) {
    el.innerHTML = `${head}<div class="flow">
      <div class="nv-empty">${I.cam}<b>Empieza con una foto</b><span>Fotografía una planta que no aparece en el mapa. Incluye flor, hoja o fruto si es posible.</span></div>
      <div class="two"><label class="btn" data-cam="nuevo">${I.cam}Tomar foto<input type="file" accept="image/*" capture="environment" class="sr" data-photo-input="nuevo" data-src="cam"></label><label class="btn light">${I.img}Galería<input type="file" accept="image/*" multiple class="sr" data-photo-input="nuevo" data-src="gal"></label></div>
      <span class="muted" style="font-size:13px;line-height:1.45">Con la cámara se usa tu ubicación actual; desde la galería, la ubicación guardada en la foto. Después puedes ajustarla en el mapa.</span></div>`;
    return;
  }
  const main = n.photos[n.main] || n.photos[0];
  const later = n.mode === 'later';
  const r = !later && n.result ? RES[n.result.status] : null;
  const isSel = (t) => n.sel && n.sel.taxon.id === t.id;
  const recent = n.recent = recentTaxa();
  const picking = !n.sel || n.spEdit;
  const chosen = n.sel ? `<div class="nv-chosen"><span class="nv-chosen-k">Especie seleccionada</span><div class="nv-match on">${thumb(photoUrl(n.sel.taxon.default_photo, 'square'), 'sm')}<span class="info"><b>${esc(cap(n.sel.taxon.preferred_common_name) || n.sel.taxon.name)}</b><i class="sci">${esc(n.sel.taxon.name)}</i></span><button class="chip-btn" data-act="nv-sp-edit">Editar</button></div></div>` : '';
  const ident = later
    ? `<div class="nv-later">${I.ai}<span><b>Se guardará con el alias en «sin identificar»</b>${settings.token ? 'En Mis Registros la IA de iNaturalist la identifica automáticamente y puedes cambiar la especie si no es correcta.' : 'En Mis Registros la IA la identifica automáticamente cuando agregues tu token de iNaturalist en Ajustes.'}</span></div>`
    : !picking ? chosen
    : `<div class="nv-matches"><div class="search">${I.search}<label for="cat" class="sr">Nombre científico o alias</label><input id="cat" type="search" placeholder="Nombre científico o alias" value="${esc(n.q)}" autocomplete="off"></div>${n.sel ? `<button class="rf-link nv-sp-keep" data-act="nv-sp-keep">Cancelar · mantener ${esc(cap(n.sel.taxon.preferred_common_name) || n.sel.taxon.name)}</button>` : ''}<div id="cat-res"></div></div>
      ${recent.length ? `<div class="nv-recent"><span class="nv-recent-k">Registradas hace poco · toca para elegir</span><div class="nv-recent-row">${recent.map((t, i) => `<button class="${isSel(t) ? 'on' : ''}" data-nv-recent="${i}" aria-label="Elegir ${esc(cap(t.preferred_common_name) || t.name)}"><span class="ph" style="background-image:url('${esc(photoUrl(t.default_photo, 'square'))}')">${isSel(t) ? I.check : ''}</span><b>${esc(cap(t.preferred_common_name) || t.name)}</b><i class="sci">${esc(t.name)}</i></button>`).join('')}</div></div>` : ''}`;
  const [locT, locS] = nvLocTexts(n);
  const ready = n.lat != null && (later || (r && !n.classifying));
  const why = n.lat == null ? 'Marca en el mapa dónde tomaste la foto.' : !later && !n.sel ? 'Elige la especie o toca «Identificar después».' : '';
  if (n.edit) { renderRecFicha(el, n, { head, main, later, ready, why }); return; }
  const mapOn = !!n.mapEdit || settings.nvMapHide === false;
  el.innerHTML = `${head}<div class="flow nv nv-new">
    <div class="nv-strip">${n.photos.map((p, i) => `<div class="nv-th"><button class="${i === n.main ? 'on' : ''}" data-nv-main="${i}" aria-label="Foto ${i + 1}${i === n.main ? ' (principal)' : ''}" style="background-image:url('${p.preview}')"></button><button class="nv-del" data-nv-del="${i}" aria-label="Eliminar la foto ${i + 1}">${I.x}</button>${i === n.main ? `<button class="nv-th-gal" data-act="nv-gallery" title="Descargar foto" aria-label="Descargar esta foto">${I.dl}</button>` : ''}</div>`).join('')}${n.photos.length < 9 ? '<button class="nv-add" data-act="nv-add-photo"><b>+</b><span>Agregar fotos</span></button>' : ''}</div>
    <div class="nv-modes"><button class="${!later ? 'on' : ''}" data-act="nv-mode-cat">${I.book}Identificar especie</button><button class="${later ? 'on' : ''}" data-act="nv-mode-later">${I.ai}Identificar después</button></div>
    ${ident}
    ${!later && n.classifying ? '<div class="state" style="padding:8px"><div class="spinner"></div>Comparando con registros de GBIF e iNaturalist…</div>' : ''}
    <div class="nv-row ${n.lat == null ? 'need' : ''}">${I.pin}<span class="info"><b id="nv-loc-t">${esc(locT)}</b><span id="nv-loc-s">${esc(locS)}</span></span><button class="chip-btn nv-map-tg" data-act="nv-map-toggle" aria-expanded="${mapOn}">${mapOn ? 'Ocultar mapa' : 'Mostrar mapa'}</button><button class="chip-btn" data-act="${mapOn ? 'nv-map-big' : 'nv-map-edit'}" id="nv-map-big">${mapOn && n.mapBig ? 'Reducir' : 'Editar'}</button></div>
    ${mapOn ? `<div id="nv-map-slot"></div>
    <span class="nv-map-hint">Toca el mapa o arrastra la foto para ajustar la ubicación${n.photos.length > 1 ? '. Cada foto tiene la suya: elige la foto arriba o su número en el mapa.' : '.'}</span>` : ''}
    <div class="nv-row">${I.cal}<span class="info"><b>Fecha y hora</b><span>${esc(fmtWhen(n.when))}</span></span><button class="chip-btn" data-act="nv-edit-when">${n.editWhen ? 'Listo' : 'Editar'}</button></div>
    ${n.editWhen ? `<div class="nv-edit-box"><div class="field"><label for="nv-when">Fecha y hora de la observación</label><input id="nv-when" type="datetime-local" value="${esc(n.when)}"></div></div>` : ''}
    <div class="field"><label for="notas">Notas de campo</label><textarea id="notas" rows="2" placeholder="Hábitat, número de individuos, fenología…">${esc(n.notes)}</textarea></div>
    ${fcLinkHtml(n)}
    <button class="btn ghost nv-discard-b" data-act="nv-discard">${I.trash}Descartar y empezar de nuevo</button>
    <div class="nv-savebar">${why ? `<span>${why}</span>` : ''}<button class="btn nv-save" data-act="nv-save" ${ready ? '' : 'disabled'}>${I.check}${n.edit ? 'Guardar cambios' : 'Guardar observación'}</button></div></div>`;
  mountNvMap();
  if (!later && $('#cat')) {
    $('#cat').addEventListener('input', (e) => { n.q = e.target.value; clearTimeout(n.qt); n.qt = setTimeout(catalogSearch, 300); });
    if (n.q) catalogSearch();
  }
  $('#notas').addEventListener('input', (e) => { n.notes = e.target.value; });
  $('#nv-when')?.addEventListener('change', (e) => { if (e.target.value) n.when = e.target.value; });
}
/* ---------- planilla A-40 (registros anteriores) ---------- */
// Campos, listas y cálculos de docs/XPE_A-40_Planilla_Terreno_BNP_Operativa.xlsx (columnas A a X).
// Los registros anteriores guardan sus datos en `planilla`; se conservan y siguen saliendo en «Exportar › Planilla A-40».
const PL_LISTS = {
  especie: ['Prosopis chilensis', 'Porlieria chilensis', 'Otra especie en categoría (indicar en Obs.)'],
  tipoDiam: ['DAP 1,3 m', 'Basal (multivástago)'],
  repro: ['Flores', 'Frutos', 'Flores y frutos', 'Indirecta (restos de frutos)', 'Sin evidencia'],
  critica: ['Ninguna', 'Galerías o aserrín reciente', 'Chancros', 'Mortalidad regresiva', 'Sonido hueco del fuste', 'Pudrición en la base'],
  alerta: ['No', 'Bosque dentro del footprint', 'Replanteo a < 2 diámetros de copa', 'Bosque podría quedar < 40 m de ancho', 'Bosque no cartografiado', 'Daño por actividades del Proyecto'],
  cond: ['Bosque', 'Dudoso', 'No bosque']
};
const PL_PREFIX = ['PRCH', 'POCH', 'ECC'];
// req: 'all' = siempre obligatorio; 'b' = obligatorio si el parche no es «No bosque».
const PL_F = [
  { k: 'id', col: 'ID', l: 'ID del individuo', t: 'text', req: 'all', h: 'PRCH-### (Prosopis), POCH-### (Porlieria), ECC-### (otra especie). Marcar con cinta.' },
  { k: 'fecha', col: 'Fecha', l: 'Fecha', t: 'date', req: 'all' },
  { k: 'parche', col: 'Parche', l: 'Parche y su condición', t: 'parche', req: 'all', h: 'Código del parche (hoja Parches). FOOTPRINT si el individuo está dentro del footprint.' },
  { k: 'especie', col: 'Especie', l: 'Especie', t: 'sel', o: 'especie', req: 'all' },
  { k: 'este', col: 'Este', l: 'Este (m)', t: 'num', min: 200000, max: 500000, step: '1', req: 'all', h: 'En la base del fuste. Se completa con la ubicación del registro.' },
  { k: 'norte', col: 'Norte', l: 'Norte (m)', t: 'num', min: 6000000, max: 7000000, step: '1', req: 'all' },
  { k: 'altura', col: 'Altura_m', l: 'Altura (m)', t: 'num', min: 0, max: 30, step: '0.1', req: 'b', h: 'Altura total (madurez: más de 2 m).' },
  { k: 'diam', col: 'Diam_cm', l: 'Diámetro (cm)', t: 'num', min: 0, max: 300, step: '0.1', req: 'b', h: 'Vástago mayor: DAP a 1,3 m si es de fuste único; diámetro basal si es multivástago.' },
  { k: 'tipoDiam', col: 'Tipo_diam', l: 'Tipo de diámetro', t: 'sel', o: 'tipoDiam', req: 'b' },
  { k: 'copaNS', col: 'Copa_NS_m', l: 'Copa norte-sur (m)', t: 'num', min: 0, max: 40, step: '0.1', req: 'b', h: 'Entre los bordes de la proyección de la copa, con huincha.' },
  { k: 'copaEO', col: 'Copa_EO_m', l: 'Copa este-oeste (m)', t: 'num', min: 0, max: 40, step: '0.1', req: 'b' },
  { k: 'repro', col: 'Reproductivo', l: 'Evidencia reproductiva', t: 'sel', o: 'repro', req: 'b', h: 'Revisar la copa con binoculares. Restos de frutos bajo la copa = «Indirecta».' },
  { k: 'fFuste', col: 'Fito_fuste', l: 'Fuste, copa, corteza y raíces (pts)', t: 'num', min: 0, max: 25, step: '0.5', req: 'b', h: 'Suma de anomalías según la tarjeta (0 si todo está normal).' },
  { k: 'fHojas', col: 'Fito_hojas', l: 'Hojas (pts)', t: 'num', min: 0, max: 20, step: '0.5', req: 'b', h: 'Incluye polvo y ramoneo.' },
  { k: 'fFlores', col: 'Fito_flores', l: 'Flores y frutos (pts)', t: 'num', min: 0, max: 7, step: '0.5', req: '', h: 'Dejar vacío si no hay flores ni frutos.' },
  { k: 'critica', col: 'Critica', l: 'Condición crítica', t: 'sel', o: 'critica', req: 'b', h: 'Cualquier condición crítica clasifica el estado como «Muy malo».' },
  { k: 'foto', col: 'Foto', l: 'Foto', t: 'text', req: '', h: 'N° o nombre de la fotografía general con jalón (archivo nombrado con el ID).' },
  { k: 'alerta', col: 'Alerta', l: 'Alerta', t: 'sel', o: 'alerta', req: 'b', h: 'Hallazgo que se informa el mismo día.' },
  { k: 'obs', col: 'Obs', l: 'Observaciones', t: 'area', req: '', h: 'Sólo lo relevante: especie «otra», daños, dudas.' }
];
// Secciones del formulario; las marcadas con true no se llenan en parches «No bosque».
const PL_SEC = [
  ['Identificación', ['id', 'fecha', 'parche', 'especie']],
  ['Coordenadas UTM (WGS84 19S)', ['este', 'norte']],
  ['Medidas', ['altura', 'diam', 'tipoDiam', 'copaNS', 'copaEO'], true],
  ['Reproductivo', ['repro'], true],
  ['Estado fitosanitario', ['fFuste', 'fHojas', 'fFlores', 'critica'], true],
  ['Foto, alerta y observaciones', ['foto', 'alerta', 'obs']]
];
const PL_PAUTA = [
  ['Fuste, copa, corteza y raíces (máx. 25)', [['Fuste con curva suave', '0,5'], ['Concavidades, arqueaduras o torceduras fuertes', '1'], ['1 a 3 ramas muertas', '2'], ['Más de 3 ramas muertas', '4'], ['Copa cargada', '2'], ['Copa quebrada', '4'], ['Raíces superficiales o a la vista', '3'], ['Corteza suelta en fuste', '4'], ['Daños o cortas', '2'], ['Pérdida de follaje 5–20 % / 20–40 % / > 40 %', '2 / 3 / 5'], ['Plantas parásitas', '2']]],
  ['Hojas (máx. 20)', [['Turgentes 50–80 % / ≥ 50 % flácidas', '2 / 4'], ['Coloración anómala 5–20 % / 20–50 % / > 50 %', '1 / 2 / 3'], ['Hongos o plagas < 5 % / 5–25 % / > 25 % de la copa', '2 / 3 / 5'], ['Polvo: capa fina / capa opaca', '1 / 4'], ['Ramoneo < 5 % / 5–25 % / > 25 % de la copa', '2 / 3 / 4']]],
  ['Flores y frutos (máx. 7, sólo si hay)', [['Flores o frutos dañados < 5 % / frutos dañados > 5 %', '2 / 4'], ['Flores secas sin fecundar 5–25 % / > 25 %', '2 / 3']]]
];
const plEmpty = (v) => v === '' || v == null;
const plNum = (v) => (plEmpty(v) || isNaN(+v) ? 0 : +v);
const plKey = (c) => String(c || '').trim().toUpperCase();
// Condición de cada parche (hoja «Parches»): se recuerda en el teléfono; FOOTPRINT es «No bosque».
const plParcheCond = (c) => (settings.plParches || {})[plKey(c)] || (plKey(c) === 'FOOTPRINT' ? 'No bosque' : '');
const plParches = () => [...new Set(['FOOTPRINT', ...Object.keys(settings.plParches || {}), ...S.collection.map((o) => plKey(o.planilla?.parche)).filter(Boolean)])];
const plReq = (f, c) => f.req === 'all' || (f.req === 'b' && !c.noB);
// Preguntas dinámicas: cada formulario guarda qué preguntas usa (`fields`, en orden) y la definición de las agregadas (`custom`).
// La última selección queda como base para los próximos formularios y las preguntas nuevas, en un catálogo para reutilizarlas.
const PL_TYPES = { text: 'Texto corto', area: 'Texto largo', num: 'Número', sel: 'Lista de opciones', yesno: 'Sí / No', date: 'Fecha' };
const PL_EXTRA = 'Preguntas adicionales';
const PL_SEC_OF = Object.fromEntries(PL_SEC.flatMap(([t, ks]) => ks.map((k) => [k, t])));
const PL_BASE = PL_F.map((f) => f.k);
const PL_LOCKED = ['id'];
const plDef = (p, k) => PL_F.find((f) => f.k === k) || (p.custom || []).find((f) => f.k === k) || (settings.plCustom || []).find((f) => f.k === k);
const plActive = (p) => (p.fields || PL_BASE).map((k) => plDef(p, k)).filter(Boolean);
const plHas = (p, ...ks) => ks.every((k) => (p.fields || PL_BASE).includes(k));
const plOpts = (f) => f.opts || (f.t === 'yesno' ? ['Sí', 'No'] : PL_LISTS[f.o] || []);
const plOut = (f, v) => f.t === 'num' && !plEmpty(v) && (isNaN(+v) || (f.min != null && +v < f.min) || (f.max != null && +v > f.max));
const plRangeTxt = (f) => (f.min != null && f.max != null ? `Debe estar entre ${nf(f.min)} y ${nf(f.max)}` : f.min != null ? `Mínimo ${nf(f.min)}` : f.max != null ? `Máximo ${nf(f.max)}` : 'Debe ser un número');
// Columnas grises de la planilla (T a X), con las mismas fórmulas.
function plCalc(p) {
  const cond = !p.parche ? '' : plParcheCond(p.parche) || 'Parche no registrado';
  const noB = cond === 'No bosque';
  const radio = plNum(p.copaNS) > 0 && plNum(p.copaEO) > 0 ? (+p.copaNS + +p.copaEO) / 4 : null;
  const td = String(p.tipoDiam || '');
  const tam = plNum(p.altura) > 2 && ((td.startsWith('DAP') && plNum(p.diam) >= 5) || (td.startsWith('Bas') && plNum(p.diam) >= 6));
  const maduro = !p.id ? '' : tam && ['Flores', 'Frutos', 'Flores y frutos'].includes(p.repro) ? 'Sí' : tam && String(p.repro || '').startsWith('Indirecta') ? 'Revisar' : 'No';
  const sum = plNum(p.fFuste) + plNum(p.fHojas) + plNum(p.fFlores);
  const fito = !p.id ? '' : noB ? 'No aplica' : p.critica && p.critica !== 'Ninguna' ? 'Muy malo' : plEmpty(p.fFuste) || plEmpty(p.fHojas) ? 'Incompleto'
    : sum <= 1 ? 'Muy bueno' : sum <= 2 ? 'Bueno' : sum <= 3 ? 'Regular' : sum <= 7 ? 'Malo' : 'Muy malo';
  const act = plActive(p);
  const miss = act.filter((f) => plReq(f, { noB }) && plEmpty(p[f.k]));
  const bad = act.filter((f) => plOut(f, p[f.k]));
  return { cond, noB, radio, maduro, fito, miss, bad, sum, completo: !p.id ? '' : miss.length ? 'Falta' : 'Sí' };
}
/* ---------- formulario de campo ---------- */
// Cada registro guarda sus propias preguntas y respuestas en `form` ({ q: preguntas, a: respuestas }), dentro de S.collection
// (la misma colección de Mis Registros y Mi Herbario). Una sola plantilla (`settings.fcTemplate`) entrega las preguntas
// iniciales de los próximos registros: cambiarla no toca las preguntas ni las respuestas de los registros anteriores.
const FC_DEFAULT = [
  { k: 'altura', l: 'Altura (m)', t: 'num', req: false },
  { k: 'sanitario', l: 'Estado sanitario', t: 'sel', req: false, opts: ['Bueno', 'Regular', 'Malo'] }
];
const fcCopy = (x) => JSON.parse(JSON.stringify(x));
const fcTemplate = () => fcCopy(settings.fcTemplate || FC_DEFAULT);
const fcOpts = (f) => (f.t === 'yesno' ? ['Sí', 'No'] : f.opts || []);
const fcEmpty = (v) => v === '' || v == null;
const fcKey = () => `q${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
// Registros anteriores con la planilla A-40: se muestran sus preguntas y respuestas tal como quedaron (la planilla no se modifica).
function fcFromPlanilla(p) {
  const q = plActive(p).map((f) => ({ k: f.k, l: f.l, t: f.t === 'parche' ? 'text' : f.t, req: f.req === 'all', ...(f.t === 'sel' ? { opts: [...plOpts(f)] } : {}) }));
  const a = {};
  for (const f of q) if (!fcEmpty(p[f.k])) a[f.k] = String(p[f.k]);
  return { q, a };
}
function fcInit(n) {
  if (n.fc) return n.fc;
  const o = n.edit ? S.collection.find((c) => c.uid === n.edit) : null;
  n.fc = o?.form ? fcCopy(o.form) : o?.planilla ? fcFromPlanilla(o.planilla) : { q: fcTemplate(), a: {} };
  return n.fc;
}
// Deja solo respuestas de preguntas que siguen en el formulario (y opciones que aún existen).
function fcPrune(q, a) {
  const r = {};
  for (const f of q) {
    const v = a?.[f.k];
    if (fcEmpty(v)) continue;
    if ((f.t === 'sel' || f.t === 'yesno') && !fcOpts(f).includes(v)) continue;
    r[f.k] = v;
  }
  return r;
}
// En la ficha de un registro guardado, guardar el formulario lo deja de inmediato en el registro.
function fcPersist(n) {
  if (!n.edit) return;
  const o = S.collection.find((c) => c.uid === n.edit);
  if (!o) return;
  o.form = fcCopy(n.fc);
  if (n.orig) n.orig.form = fcCopy(n.fc);
  saveCollection();
}
function fcLinkHtml(n) {
  const f = n.fc || (n.edit && (n.orig?.form || n.orig?.planilla) ? fcInit(n) : null);
  const tot = f ? f.q.length : 0, done = f ? f.q.filter((q) => !fcEmpty(f.a[q.k])).length : 0;
  const sub = !done ? 'Datos adicionales de la observación' : `${done} de ${tot} respuesta${tot === 1 ? '' : 's'}`;
  return `<button class="pl-link ${done ? (done === tot ? 'ok' : 'part') : ''}" data-act="fc-open">${I.book}<span><b>Formulario de campo</b><small>${esc(sub)}</small></span>${I.right}</button>`;
}
function fcInputHtml(f, v) {
  const a = `id="fc-${esc(f.k)}" data-fca="${esc(f.k)}"`;
  if (f.t === 'sel' || f.t === 'yesno') return `<select ${a}><option value="">Elegir…</option>${fcOpts(f).map((o) => `<option ${o === v ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>`;
  if (f.t === 'area') return `<textarea ${a} rows="3">${esc(v)}</textarea>`;
  return `<input ${a} type="${f.t === 'num' ? 'number' : f.t === 'date' ? 'date' : 'text'}" ${f.t === 'num' ? 'inputmode="decimal" step="any"' : ''} value="${esc(v)}" autocomplete="off">`;
}
function fcCardHtml(f, i, busy) {
  const extra = f.t === 'sel' ? ` · ${fcOpts(f).length} opciones` : '';
  return `<div class="fc-card"><div class="fc-ci"><b>${esc(f.l)}</b><span>${PL_TYPES[f.t] || 'Texto corto'}${extra}${f.req ? ' · <em>Obligatoria</em>' : ''}</span></div>
    <button class="fc-ib" data-fc-ed="${i}" ${busy ? 'disabled' : ''} aria-label="Modificar «${esc(f.l)}»">${I.edit}</button><button class="fc-ib del" data-fc-del="${i}" ${busy ? 'disabled' : ''} aria-label="Eliminar «${esc(f.l)}»">${I.trash}</button></div>`;
}
function fcEditorHtml(E) {
  const d = E.d;
  return `<div class="fc-card open" id="fc-editor"><b class="fc-ed-t">${E.open === 'new' ? 'Nueva pregunta' : 'Modificar pregunta'}</b>
    <div class="field"><label for="fcq-l">Nombre de la pregunta</label><input id="fcq-l" data-fcq="l" value="${esc(d.l)}" placeholder="Ej.: Diámetro del tronco (cm)" autocomplete="off"></div>
    <div class="field"><label for="fcq-t">Tipo de respuesta</label><select id="fcq-t" data-fcq="t">${Object.entries(PL_TYPES).map(([k, v]) => `<option value="${k}" ${k === d.t ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    ${d.t === 'sel' ? `<div class="fc-opts"><span class="fc-k">Opciones de respuesta</span>${d.opts.map((o, i) => `<div class="fc-opt"><input data-fco="${i}" value="${esc(o)}" placeholder="Opción ${i + 1}" aria-label="Opción ${i + 1}" autocomplete="off"><button class="fc-ib del" data-fco-del="${i}" aria-label="Eliminar la opción ${i + 1}">${I.x}</button></div>`).join('')}<button class="chip-btn fc-opt-add" data-act="fc-opt-add">+ Agregar opción</button></div>` : ''}
    <label class="fc-check"><input type="checkbox" data-fcq="req" ${d.req ? 'checked' : ''}>Obligatoria</label>
    <div class="two"><button class="btn light" data-act="fc-q-cancel">Cancelar</button><button class="btn" data-act="fc-q-ok">${I.check}Listo</button></div></div>`;
}
function renderFormulario(el, n) {
  const fc = fcInit(n), E = n.fcE;
  if (!n.fcA) n.fcA = { ...fc.a };
  const head = `<header class="head"><div class="title-row"><button class="icon-btn" data-act="${E ? 'fc-edit-cancel' : 'fc-close'}" aria-label="${E ? 'Salir de Editar sin guardar los cambios' : 'Volver al registro'}">${I.back}</button><div style="flex:1;min-width:0"><h1>Formulario de campo</h1><span class="muted" style="font-size:13px">${E ? 'Editando las preguntas' : 'Datos adicionales de la observación'}</span></div>${E ? '' : `<button class="chip-btn fc-edit-btn" data-act="fc-edit">${I.edit}Editar</button>`}</div></header>`;
  if (!E) {
    el.innerHTML = `${head}<div class="flow fc">
      ${fc.q.length ? fc.q.map((f) => `<div class="field fc-f" data-fcf="${esc(f.k)}"><label for="fc-${esc(f.k)}">${esc(f.l)}${f.req ? '<i aria-label="obligatoria">*</i>' : ''}</label>${fcInputHtml(f, n.fcA[f.k] ?? '')}</div>`).join('')
        : '<div class="state">Este formulario no tiene preguntas. Toca «Editar» para agregarlas.</div>'}
      ${fc.q.length ? `<button class="btn fc-save" data-act="fc-save">${I.check}Guardar formulario</button><span class="muted fc-foot">Guarda las respuestas solo para esta observación.</span>` : ''}</div>`;
    const set = (e) => { const k = e.target.dataset.fca; if (k) { n.fcA[k] = e.target.value; e.target.closest('.fc-f')?.classList.remove('miss'); } };
    el.querySelector('.fc').addEventListener('input', set);
    el.querySelector('.fc').addEventListener('change', set);
    return;
  }
  const busy = E.open != null;
  el.innerHTML = `${head}<div class="flow fc editing">
    <div class="fc-cards">${E.q.map((f, i) => (E.open === i ? fcEditorHtml(E) : fcCardHtml(f, i, busy))).join('')}${E.open === 'new' ? fcEditorHtml(E) : ''}
      ${!E.q.length && !busy ? '<div class="state fc-empty">Sin preguntas. Agrega la primera.</div>' : ''}</div>
    ${busy ? '' : '<button class="btn light fc-add" data-act="fc-q-new">+ Agregar pregunta</button>'}
    <label class="fc-check fc-apply"><input type="checkbox" id="fc-apply" ${E.apply ? 'checked' : ''}><span>Aplicar este formulario a próximos registros</span></label>
    <button class="btn ghost fc-clear" data-act="fc-clear" ${busy ? 'disabled' : ''}>${I.trash}Limpiar formulario</button>
    <div class="fc-bar"><button class="btn light" data-act="fc-edit-cancel">Cancelar</button><button class="btn" data-act="fc-edit-save">${I.check}Guardar cambios</button></div></div>`;
  const box = el.querySelector('.fc');
  box.addEventListener('input', (e) => {
    const t = e.target, d = E.d;
    if (t.dataset.fcq === 'l' && d) d.l = t.value;
    else if (t.dataset.fco != null && d) d.opts[+t.dataset.fco] = t.value;
  });
  box.addEventListener('change', (e) => {
    const t = e.target, d = E.d;
    if (t.id === 'fc-apply') E.apply = t.checked;
    else if (t.dataset.fcq === 'req' && d) d.req = t.checked;
    else if (t.dataset.fcq === 't' && d) { d.t = t.value; if (d.t === 'sel' && d.opts.length < 2) d.opts = [...d.opts, '', ''].slice(0, Math.max(2, d.opts.length)); fcRedraw(n); }
  });
}
function fcRedraw(n, focusSel) {
  const el = $('#s-nuevo'), top = el.querySelector('.fc')?.scrollTop || 0;
  renderFormulario(el, n);
  const f = el.querySelector('.fc');
  if (f) f.scrollTop = top;
  if (focusSel) { const t = el.querySelector(focusSel); if (t) { t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'nearest' }); } }
}
function fcClose(n) {
  n.fcOpen = false; n.fcE = null; n.fcA = null;
  renderNuevo();
  $('.pl-link')?.scrollIntoView({ block: 'center' });
}
function fcSaveAnswers(n) {
  const fc = n.fc;
  const miss = fc.q.filter((f) => f.req && fcEmpty(n.fcA[f.k]));
  document.querySelectorAll('.fc-f').forEach((b) => b.classList.toggle('miss', miss.some((f) => f.k === b.dataset.fcf)));
  if (miss.length) { toast(`Falta${miss.length === 1 ? '' : 'n'} ${miss.length} respuesta${miss.length === 1 ? '' : 's'} obligatoria${miss.length === 1 ? '' : 's'}.`); document.querySelector('.fc-f.miss')?.scrollIntoView({ block: 'center' }); return; }
  fc.a = fcPrune(fc.q, n.fcA);
  fcPersist(n);
  sfx('pop');
  toast(n.edit ? 'Formulario guardado en este registro' : 'Formulario guardado: queda en esta observación al guardarla');
  fcClose(n);
}
function fcQuestionOk(n) {
  const E = n.fcE, d = E.d, l = String(d.l || '').trim();
  if (!l) { toast('Escribe el nombre de la pregunta.'); $('#fcq-l')?.focus(); return; }
  if (E.q.some((f, i) => i !== E.open && fold(f.l) === fold(l))) { toast('Ya hay una pregunta con ese nombre.'); return; }
  const f = { k: d.k || fcKey(), l, t: d.t, req: !!d.req };
  if (d.t === 'sel') {
    f.opts = [...new Set(d.opts.map((x) => String(x || '').trim()).filter(Boolean))];
    if (f.opts.length < 2) { toast('Escribe al menos dos opciones.'); return; }
  }
  if (E.open === 'new') E.q.push(f); else E.q[E.open] = f;
  E.open = null; E.d = null;
  fcRedraw(n);
}
function fcEditSave(n) {
  const E = n.fcE;
  if (E.open != null) { toast('Primero termina la pregunta abierta con «Listo» o «Cancelar».'); return; }
  n.fc.q = fcCopy(E.q);
  n.fc.a = fcPrune(n.fc.q, n.fc.a);
  n.fcA = fcPrune(n.fc.q, n.fcA);
  if (E.apply) { settings.fcTemplate = fcCopy(E.q); saveSettings(); }
  fcPersist(n);
  n.fcE = null;
  fcRedraw(n);
  sfx('pop');
  toast(E.apply ? 'Cambios guardados. Los próximos registros usarán estas preguntas.' : 'Cambios guardados solo en esta observación.');
}
// Mientras se responde, salir sin guardar pide confirmación si se cambió algo.
function fcBack(n) {
  const a = n.fcA || {}, b = n.fc?.a || {};
  const changed = [...new Set([...Object.keys(a), ...Object.keys(b)])].some((k) => String(a[k] ?? '') !== String(b[k] ?? ''));
  if (!changed) { fcClose(n); return; }
  openModal(`<div class="top"><h2>¿Salir sin guardar?</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <p style="margin:0;color:var(--ink2);line-height:1.5">Las respuestas que cambiaste no se guardarán. Para guardarlas toca «Guardar formulario».</p>
    <div class="two"><button class="btn light" data-act="modal-close">Seguir respondiendo</button><button class="btn" data-act="fc-close-ok">Salir sin guardar</button></div>`);
}
/* ---------- ficha de un registro guardado ---------- */
// Especie del registro en el formato que usan los alias.
const nvAliasSp = (n) => (n?.sel && n.mode !== 'later' ? { inatId: n.sel.taxon.id, id: String(n.sel.taxon.id), sci: n.sel.taxon.name, common: cap(n.sel.taxon.preferred_common_name), photo: photoUrl(n.sel.taxon.default_photo, 'square') } : null);
function rfAliasHtml(n) {
  const sp = nvAliasSp(n);
  return sp ? aliasRowHtml(sp) : '<span class="muted" style="font-size:13px">Identifica la especie para agregarle un alias.</span>';
}
// Familia y orden de la especie (desde iNaturalist; se guardan para no volver a pedirlos).
async function rfTaxonomy(n) {
  const id = n.sel?.taxon.id;
  if (!id || n.mode === 'later' || n.tax?.id === id) return;
  n.tax = { id, fam: '', ord: '' };
  try {
    const t = (await getJSON(`${INAT}/taxa/${id}?locale=es`)).results[0];
    const anc = t?.ancestors || [];
    Object.assign(n.tax, { fam: anc.find((a) => a.rank === 'family')?.name || '', ord: anc.find((a) => a.rank === 'order')?.name || '' });
  } catch { /* sin conexión: queda sin familia */ }
  const box = $('#rf-tax');
  if (box && S.nuevo === n && n.tax.id === n.sel?.taxon.id) box.textContent = rfTaxText(n);
}
const rfTaxText = (n) => (n.tax?.fam ? `Familia ${n.tax.fam}${n.tax.ord ? ` · Orden ${n.tax.ord}` : ''}` : '');
function renderRecFicha(el, n, { head, main, later, ready, why }) {
  const o = S.collection.find((c) => c.uid === n.edit) || n.orig;
  const t = !later && n.sel ? n.sel.taxon : null;
  const mapOn = !!n.mapOpen;
  const [locT, locS] = nvLocTexts(n);
  const up = n.uploading;
  el.innerHTML = `${head}<div class="flow nv rf">
    ${!main ? `<div class="rf-nophoto">${I.cam}<b>Registro sin foto</b><span>Toma una foto o adjúntala desde la galería para validar la observación.</span><div class="two"><label class="btn" data-cam="nuevo">${I.cam}Tomar foto<input type="file" accept="image/*" capture="environment" class="sr" data-photo-input="nuevo" data-src="cam"></label><label class="btn light">${I.img}Galería<input type="file" accept="image/*" multiple class="sr" data-photo-input="nuevo" data-src="gal"></label></div></div>` : `<div class="nv-hero" style="background-image:url('${main.preview}')"><button class="nv-gal" data-act="nv-gallery" title="Descargar foto" aria-label="Descargar esta foto">${I.dl}</button><button class="nv-edit nv-edit-del" data-nv-del="${n.main}" aria-label="Eliminar esta foto">${I.trash}</button><button class="nv-edit" data-act="nv-replace-photo" aria-label="Cambiar foto principal">${I.edit}</button></div>`}
    ${main ? `<div class="nv-strip">${n.photos.map((p, i) => `<div class="nv-th"><button class="${i === n.main ? 'on' : ''}" data-nv-main="${i}" aria-label="Foto ${i + 1}" style="background-image:url('${p.preview}')"></button><button class="nv-del" data-nv-del="${i}" aria-label="Eliminar la foto ${i + 1}">${I.x}</button></div>`).join('')}${n.photos.length < 9 ? '<button class="nv-add" data-act="nv-add-photo"><b>+</b><span>Agregar fotos</span></button>' : ''}</div>` : ''}
    <div class="rf-name">
      <h1>${esc(t ? cap(t.preferred_common_name) || t.name : 'Sin identificar')}</h1>
      ${t ? `<div class="sci">${esc(t.name)}</div>` : ''}
      <div class="al-row" id="rf-al-row">${rfAliasHtml(n)}</div>
      ${t ? `<div class="muted rf-tax" id="rf-tax">${esc(rfTaxText(n))}</div>` : ''}
    </div>
    ${rfIdentHtml(n, later)}
    <div class="nv-row ${n.lat == null ? 'need' : ''}">${I.pin}<span class="info"><b id="nv-loc-t">${esc(locT)}</b><span id="nv-loc-s">${esc(locS)}</span></span>${mapOn ? `<button class="chip-btn" data-act="nv-map-big" id="nv-map-big">${n.mapBig ? 'Reducir' : 'Cambiar'}</button><button class="chip-btn nv-map-tg" data-act="nv-map-toggle" aria-expanded="true">Ocultar</button>` : `<button class="chip-btn nv-map-tg" data-act="nv-map-toggle" aria-expanded="false">${I.pin}Mostrar mapa</button>`}</div>
    ${mapOn ? `<div id="nv-map-slot"></div><span class="nv-map-hint">Toca «Cambiar» para agrandar el mapa; toca el mapa o arrastra la foto para ajustar la ubicación.</span>` : ''}
    <div class="nv-row">${I.cal}<span class="info"><b>Fecha y hora</b><span>${esc(fmtWhen(n.when))}</span></span><button class="chip-btn" data-act="nv-edit-when">${n.editWhen ? 'Listo' : 'Editar'}</button></div>
    ${n.editWhen ? `<div class="nv-edit-box"><div class="field"><label for="nv-when">Fecha y hora de la observación</label><input id="nv-when" type="datetime-local" value="${esc(n.when)}"></div></div>` : ''}
    <div class="field"><div class="rf-notes-h"><label for="notas">Notas de campo</label><button class="chip-btn" data-act="rf-notes" aria-pressed="${!!n.notesEdit}">${n.notesEdit ? 'Listo' : 'Editar'}</button></div><textarea id="notas" rows="2" placeholder="${n.notesEdit ? 'Hábitat, número de individuos, fenología…' : 'Sin notas · toca «Editar» para escribir'}" ${n.notesEdit ? '' : 'readonly'} class="${n.notesEdit ? '' : 'locked'}">${esc(n.notes)}</textarea></div>
    ${fcLinkHtml(n)}
    <div class="rf-up">${o?.inatObs ? `<a class="btn outline done" href="https://www.inaturalist.org/observations/${encodeURIComponent(o.inatObs)}" target="_blank" rel="noopener">${I.check}En iNaturalist${I.ext}</a>` : `<button class="btn outline" data-act="rf-inat" ${up ? 'disabled' : ''}>${up ? '<i class="spin-s"></i>Subiendo…' : `Subir a iNaturalist${I.ext}`}</button>`}</div>
    ${o?.inatObs ? `<span class="muted rf-up-note">Subido a iNaturalist el ${esc(recDate({ when: o.inatAt }))} · observación n.º ${esc(o.inatObs)}</span>` : ''}
    <div class="nv-savebar">${why ? `<span>${why}</span>` : ''}<button class="btn nv-save" data-act="nv-save" ${ready ? '' : 'disabled'}>${I.check}Guardar observación</button></div></div>`;
  mountNvMap();
  if ($('#cat')) {
    $('#cat').addEventListener('input', (e) => { n.q = e.target.value; clearTimeout(n.qt); n.qt = setTimeout(catalogSearch, 300); });
    if (n.q) catalogSearch();
  }
  $('#notas').addEventListener('input', (e) => { n.notes = e.target.value; });
  $('#nv-when')?.addEventListener('change', (e) => { if (e.target.value) n.when = e.target.value; });
  if (n.notesEdit) { const ta = $('#notas'); ta.focus({ preventScroll: true }); ta.setSelectionRange(ta.value.length, ta.value.length); }
  rfTaxonomy(n);
}
// En la ficha de un registro guardado como «sin identificar»: buscador de especie y especies recientes.
// La especie elegida queda en el registro al tocar «Guardar observación».
function rfIdentHtml(n, later) {
  if (n.orig?.taxonId && n.orig.status !== 'sin_identificar') return '';
  const recent = (n.recent = recentTaxa()), isSel = (t) => n.sel && n.sel.taxon.id === t.id;
  if (!later && n.sel && !n.spEdit) {
    return `<div class="rf-ident"><span class="nv-chosen-k">Especie seleccionada</span><div class="nv-match on">${thumb(photoUrl(n.sel.taxon.default_photo, 'square'), 'sm')}<span class="info"><b>${esc(cap(n.sel.taxon.preferred_common_name) || n.sel.taxon.name)}</b><i class="sci">${esc(n.sel.taxon.name)}</i></span><button class="chip-btn" data-act="nv-sp-edit">Editar</button></div>
      ${n.classifying ? '<div class="state" style="padding:6px"><div class="spinner"></div>Comparando con registros de GBIF e iNaturalist…</div>' : ''}
      <button class="rf-link" data-act="rf-sp-undo">Dejar sin identificar</button></div>`;
  }
  return `<div class="rf-ident"><div class="rf-ident-h">${I.book}<span><b>Identificar especie</b><small>Busca la especie o elige una reciente; queda en el registro al tocar «Guardar observación».</small></span></div>
    <div class="nv-matches"><div class="search">${I.search}<label for="cat" class="sr">Nombre científico, común o alias</label><input id="cat" type="search" placeholder="Nombre científico, común o alias" value="${esc(n.q)}" autocomplete="off"></div>${n.sel ? `<button class="rf-link nv-sp-keep" data-act="nv-sp-keep">Cancelar · mantener ${esc(cap(n.sel.taxon.preferred_common_name) || n.sel.taxon.name)}</button>` : ''}<div id="cat-res"></div></div>
    ${recent.length ? `<div class="nv-recent"><span class="nv-recent-k">Registradas hace poco · toca para elegir</span><div class="nv-recent-row">${recent.map((t, i) => `<button class="${isSel(t) ? 'on' : ''}" data-nv-recent="${i}" aria-label="Elegir ${esc(cap(t.preferred_common_name) || t.name)}"><span class="ph" style="background-image:url('${esc(photoUrl(t.default_photo, 'square'))}')">${isSel(t) ? I.check : ''}</span><b>${esc(cap(t.preferred_common_name) || t.name)}</b><i class="sci">${esc(t.name)}</i></button>`).join('')}</div></div>` : ''}</div>`;
}
// Lista para guardar: con ubicación y, si tiene especie, ya validada.
const nvReady = (n) => n.lat != null && (n.mode === 'later' || (!!n.sel && !!n.result && !n.classifying));
// Subir a iNaturalist: se confirma lo que se enviará; antes de subir se guardan los cambios de la ficha.
function rfInatAsk() {
  const n = S.nuevo;
  if (!n?.edit) return;
  if (!settings.token) { closeModal(); toast('Para subir agrega tu token de iNaturalist en Ajustes.'); openSettings(); return; }
  if (!navigator.onLine) { toast('Sin conexión: conéctate para subir a iNaturalist.'); return; }
  if (n.lat == null) { closeModal(); toast('Marca la ubicación antes de subir.'); return; }
  if (!nvReady(n)) { closeModal(); toast(n.classifying ? 'Espera a que termine la validación.' : 'No se pudo validar la especie: revisa tu conexión e inténtalo de nuevo.'); return; }
  const later = n.mode === 'later', t = later ? null : n.sel.taxon, p = n.photos[n.main];
  const own = !!(p?.file || (p?.orig ? n.orig.userPhoto : p?.preview));
  const li = (k, v) => `<div class="rf-sum-i"><b>${k}</b><span>${v}</span></div>`;
  openModal(`<div class="top"><h2>Subir a iNaturalist</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="rf-sum">${li('Especie', t ? `${esc(cap(t.preferred_common_name) || t.name)} · <i>${esc(t.name)}</i>` : 'Sin identificar: la comunidad te ayudará a identificarla')}
    ${li('Fecha y hora', esc(fmtWhen(n.when)))}${li('Ubicación', `${esc(n.place || 'Sin nombre de lugar')}<br><small>${n.lat.toFixed(5)}, ${n.lng.toFixed(5)}</small>`)}
    ${li('Foto', own ? 'Tu foto principal' : '<span class="no">Sin foto propia: se sube sin foto y quedará como «casual»</span>')}${li('Notas', esc(n.notes || '—'))}</div>
    <p class="muted" style="margin:0;font-size:13px;line-height:1.45">Se publica en tu cuenta de iNaturalist con la licencia que tengas configurada allí (por defecto CC-BY-NC). Antes de subir se guardan los cambios de esta ficha.</p>
    <div class="two"><button class="btn light" data-act="modal-close">Cancelar</button><button class="btn" data-act="rf-inat-go">${I.up}Subir</button></div>`);
}
async function rfInatUpload() {
  closeModal();
  const n = S.nuevo;
  if (!n?.edit || n.uploading) return;
  if (!nvReady(n)) { toast('Completa la ficha antes de subir.'); return; }
  const p = n.photos[n.main];
  let blob = null;
  try { blob = !p ? null : p.file || (p.orig ? (await phHiBlob(n.orig.phHi)) || (n.orig.userPhoto ? await (await fetch(n.orig.userPhoto)).blob() : null) : await (await fetch(p.preview)).blob()); } catch { blob = null; }
  nuevoSaveEdit(true);
  const o = S.collection.find((c) => c.uid === n.edit);
  if (!o) return;
  n.uploading = true; renderNuevo();
  const auth = { Authorization: settings.token, Accept: 'application/json' };
  try {
    const obs = { observed_on_string: (o.when || `${o.date}T12:00`).replace('T', ' '), latitude: o.lat, longitude: o.lng, description: o.notes || '', place_guess: o.place || '' };
    if (o.taxonId) Object.assign(obs, { taxon_id: o.taxonId, species_guess: o.sci });
    const r = await fetch(`${INAT}/observations`, { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ observation: obs }) });
    if (r.status === 401) throw new Error('token');
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const j = await r.json(), id = j.id ?? j.results?.[0]?.id ?? j[0]?.id;
    if (!id) throw new Error('sin id');
    let photoOk = !blob;
    if (blob) {
      const fd = new FormData();
      fd.append('observation_photo[observation_id]', id);
      fd.append('file', blob, `${o.uid}.jpg`);
      try { photoOk = (await fetch(`${INAT}/observation_photos`, { method: 'POST', headers: auth, body: fd })).ok; } catch { photoOk = false; }
    }
    const cur = S.collection.find((c) => c.uid === o.uid) || o;
    const upd = { ...cur, inatObs: id, inatAt: new Date().toISOString() };
    addToCollection(upd);
    if (S.nuevo === n) n.orig = upd;
    sfx('pop');
    toast(photoOk ? '¡Subido a iNaturalist!' : 'Subido a iNaturalist, pero la foto no se pudo enviar: agrégala desde iNaturalist.');
  } catch (e) {
    toast(e.message === 'token' ? 'Tu token de iNaturalist venció: genera uno nuevo en Ajustes.' : 'No se pudo subir a iNaturalist. Inténtalo de nuevo.');
  }
  if (S.nuevo === n) { n.uploading = false; if (route().name === 'nuevo') renderNuevo(); }
}
// Coordenadas UTM (WGS84) con zona y banda de latitud, p. ej. 19H 346300 E 6299500 N.
function toUTM(lat, lng) {
  const a = 6378137, f = 1 / 298.257223563, k0 = 0.9996, e2 = f * (2 - f), ep2 = e2 / (1 - e2), r = Math.PI / 180;
  const zone = Math.min(60, Math.floor((lng + 180) / 6) + 1), l0 = ((zone - 1) * 6 - 177) * r;
  const fi = lat * r, sn = Math.sin(fi), cs = Math.cos(fi), tn = Math.tan(fi);
  const N = a / Math.sqrt(1 - e2 * sn * sn), T = tn * tn, C = ep2 * cs * cs, A = cs * (lng * r - l0);
  const M = a * ((1 - e2 / 4 - 3 * e2 ** 2 / 64 - 5 * e2 ** 3 / 256) * fi - (3 * e2 / 8 + 3 * e2 ** 2 / 32 + 45 * e2 ** 3 / 1024) * Math.sin(2 * fi)
    + (15 * e2 ** 2 / 256 + 45 * e2 ** 3 / 1024) * Math.sin(4 * fi) - (35 * e2 ** 3 / 3072) * Math.sin(6 * fi));
  const E = k0 * N * (A + (1 - T + C) * A ** 3 / 6 + (5 - 18 * T + T * T + 72 * C - 58 * ep2) * A ** 5 / 120) + 500000;
  const Nn = k0 * (M + N * tn * (A * A / 2 + (5 - T + 9 * C + 4 * C * C) * A ** 4 / 24 + (61 - 58 * T + T * T + 600 * C - 330 * ep2) * A ** 6 / 720)) + (lat < 0 ? 1e7 : 0);
  const band = 'CDEFGHJKLMNPQRSTUVWX'[Math.min(19, Math.max(0, Math.floor((lat + 80) / 8)))];
  return { zone, band, E: Math.round(E), N: Math.round(Nn) };
}
function updateNvUtm() {
  const n = S.nuevo, el = nvMapEl?.querySelector('.nv-utm');
  if (!el || !n) return;
  const u = n.lat != null ? toUTM(n.lat, n.lng) : null;
  el.hidden = !u;
  if (u) el.innerHTML = `<b>UTM ${u.zone}${u.band}</b> ${u.E} E · ${u.N} N`;
}
// Mapa del registro: queda en la pantalla (se reubica tras cada redibujo) para no perder zoom ni teselas.
let nvMap = null, nvMapEl = null, nvLayer = null, nvMe = null;
function mountNvMap() {
  const slot = $('#nv-map-slot'), n = S.nuevo;
  if (!slot || !n) return;
  if (!nvMapEl) {
    nvMapEl = document.createElement('div');
    nvMapEl.className = 'nv-map';
    nvMapEl.innerHTML = `<div class="nv-map-in"></div><div class="nv-utm" hidden title="Coordenadas UTM · WGS84"></div><button class="nv-map-me" data-act="nv-loc-me" aria-label="Usar mi ubicación actual para esta foto">${I.target}</button>`;
    slot.appendChild(nvMapEl);
    nvMap = L.map(nvMapEl.firstChild, { zoomControl: false, attributionControl: false, zoomSnap: 0.25 }).setView([S.pos.lat, S.pos.lng], 16);
    (settings.layer === 'topo' ? L.tileLayer(TILE_URLS.topo, { maxZoom: 19, crossOrigin: true }) : L.layerGroup([L.tileLayer(TILE_URLS.sat, { maxZoom: 19, crossOrigin: true }), L.tileLayer(TILE_URLS.lbl, { maxZoom: 19, opacity: 0.8, crossOrigin: true })])).addTo(nvMap);
    nvMe = L.marker([S.pos.lat, S.pos.lng], { icon: avatarIcon(), interactive: false, zIndexOffset: -100 }).addTo(nvMap);
    nvLayer = L.layerGroup().addTo(nvMap);
    nvMap.on('click', (e) => setNvPhotoLoc(e.latlng.lat, e.latlng.lng, 'mapa'));
  } else slot.appendChild(nvMapEl);
  nvMapEl.classList.toggle('big', !!n.mapBig);
  const center = nvMapEl.dataset.uid !== n.uid || nvMapEl.dataset.main !== String(n.main);
  nvMapEl.dataset.uid = n.uid; nvMapEl.dataset.main = n.main;
  setTimeout(() => { nvMap.invalidateSize(); refreshNvMap(center); }, 0);
}
function refreshNvMap(center) {
  const n = S.nuevo;
  if (!nvMap || !n) return;
  nvLayer.clearLayers();
  nvMe.setLatLng([S.pos.lat, S.pos.lng]).setIcon(avatarIcon());
  if (!n.photos.length && n.lat != null) {
    const m = L.marker([n.lat, n.lng], { draggable: true, autoPan: true, zIndexOffset: 1000, icon: L.divIcon({ className: '', html: '<div class="pin" style="--rc:#1F6B48"><div class="pm"></div></div>', iconSize: [40, 48], iconAnchor: [20, 48] }) });
    m.on('dragend', () => { const ll = m.getLatLng(); setNvPhotoLoc(ll.lat, ll.lng, 'mapa'); });
    nvLayer.addLayer(m);
  }
  n.photos.forEach((p, i) => {
    if (!hasLoc(p)) return;
    if (i === n.main) {
      // La foto elegida es un pin con su imagen que se puede arrastrar.
      const m = L.marker([p.lat, p.lng], { draggable: true, autoPan: true, zIndexOffset: 1000, icon: L.divIcon({ className: '', html: `<div class="pin" style="--rc:#1F6B48"><div class="pm" style="background-image:url('${p.preview}')"></div></div>`, iconSize: [40, 48], iconAnchor: [20, 48] }) });
      m.on('dragend', () => { const ll = m.getLatLng(); setNvPhotoLoc(ll.lat, ll.lng, 'mapa'); });
      nvLayer.addLayer(m);
    } else {
      const m = L.marker([p.lat, p.lng], { icon: L.divIcon({ className: '', html: `<div class="nv-dot">${i + 1}</div>`, iconSize: [24, 24], iconAnchor: [12, 12] }), title: `Foto ${i + 1}` });
      m.on('click', () => { n.main = i; nuevoLocChanged(true); });
      nvLayer.addLayer(m);
    }
  });
  const p = n.photos[n.main];
  updateNvUtm();
  if (center) nvMap.setView(hasLoc(p) ? [p.lat, p.lng] : n.lat != null ? [n.lat, n.lng] : [S.pos.lat, S.pos.lng], Math.max(nvMap.getZoom(), 16), { animate: false });
}
function setNvPhotoLoc(lat, lng, src) {
  const n = S.nuevo, p = n?.photos[n.main];
  if (!p) {
    // Sin fotos se mueve la ubicación del propio registro.
    if (!n?.edit || n.photos.length) return;
    n.lat = lat; n.lng = lng; n.place = '';
    sfx('pop'); nuevoPlace();
    if (n.sel && n.mode !== 'later') nuevoClassify(); else { refreshNvMap(false); updateNvLoc(); }
    return;
  }
  Object.assign(p, { lat, lng, src });
  sfx('pop');
  nuevoLocChanged(false);
}
// Recalcula la ubicación del registro, su nombre de lugar y la validación si cambió.
function nuevoLocChanged(render) {
  const n = S.nuevo;
  if (!n) return;
  const moved = syncNuevoLoc(n);
  if (moved) { n.place = ''; nuevoPlace(); }
  if (moved && n.sel && n.mode !== 'later') nuevoClassify();
  else if (render) renderNuevo();
  else { refreshNvMap(false); updateNvLoc(); }
}
function nuevoPlace() {
  const n = S.nuevo;
  if (!n || n.lat == null) return;
  const { lat, lng } = n;
  placeName(lat, lng).then((name) => { if (S.nuevo !== n || n.lat !== lat || n.lng !== lng) return; n.place = name; updateNvLoc(); });
}
// Nombre del lugar (comuna y región) para unas coordenadas; sin conexión queda vacío y se muestran las coordenadas.
const placeCache = new Map();
async function placeName(lat, lng) {
  const k = `${lat.toFixed(3)},${lng.toFixed(3)}`;
  if (placeCache.has(k)) return placeCache.get(k);
  let name = '';
  try {
    const r = await getJSON(`https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?f=json&langCode=es&location=${lng},${lat}`);
    const a = r.address || {};
    name = [...new Set([a.City || a.Subregion || a.Neighborhood, a.Region].filter(Boolean))].join(', ');
  } catch { /* sin conexión */ }
  if (name) placeCache.set(k, name);
  return name;
}
// Tu ubicación actual: GPS si está disponible (o la del avatar en modo prueba).
function currentLoc() {
  return new Promise((res) => {
    const fb = () => res({ lat: S.pos.lat, lng: S.pos.lng });
    if (settings.demo || !navigator.geolocation) { fb(); return; }
    navigator.geolocation.getCurrentPosition((p) => res({ lat: p.coords.latitude, lng: p.coords.longitude }), fb, { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 });
  });
}
// Lee del EXIF de la foto (JPEG) las coordenadas GPS y la fecha en que se tomó, si las trae.
async function photoMeta(file) {
  try {
    const v = new DataView(await file.slice(0, 256 * 1024).arrayBuffer());
    if (v.getUint16(0) !== 0xFFD8) return {};
    let o = 2;
    while (o + 10 < v.byteLength) {
      const mk = v.getUint16(o);
      if ((mk & 0xFF00) !== 0xFF00 || mk === 0xFFDA) break;
      if (mk === 0xFFE1 && v.getUint32(o + 4) === 0x45786966) return exifMeta(v, o + 10);
      o += 2 + v.getUint16(o + 2);
    }
  } catch { /* sin datos legibles */ }
  return {};
}
function exifMeta(v, t) {
  const le = v.getUint16(t) === 0x4949;
  const u16 = (q) => v.getUint16(t + q, le), u32 = (q) => v.getUint32(t + q, le);
  const ifd = (q) => { const out = {}; const k = u16(q); for (let i = 0; i < k; i++) { const e = q + 2 + i * 12; out[u16(e)] = { type: u16(e + 2), count: u32(e + 4), at: e + 8 }; } return out; };
  const rat = (q) => u32(q) / (u32(q + 4) || 1);
  const chr = (en) => String.fromCharCode(v.getUint8(t + en.at));
  const str = (en) => { const q = en.count > 4 ? u32(en.at) : en.at; let x = ''; for (let i = 0; i < en.count - 1; i++) x += String.fromCharCode(v.getUint8(t + q + i)); return x; };
  const out = {};
  const ifd0 = ifd(u32(4));
  if (ifd0[0x8769]) {
    const ex = ifd(u32(ifd0[0x8769].at));
    const d = ex[0x9003] || ex[0x9004];
    const m = d && str(d).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d)/);
    if (m) out.when = `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}`;
    const ms = d && str(d).match(/^(\d{4}):(\d\d):(\d\d) (\d\d):(\d\d):(\d\d)/);
    if (ms) out.shot = `${ms[1]}-${ms[2]}-${ms[3]}T${ms[4]}:${ms[5]}:${ms[6]}`;
  }
  if (ifd0[0x8825]) {
    const g = ifd(u32(ifd0[0x8825].at));
    const dms = (en) => { const q = u32(en.at); return rat(q) + rat(q + 8) / 60 + rat(q + 16) / 3600; };
    if (g[2] && g[4]) {
      let lat = dms(g[2]), lng = dms(g[4]);
      if (g[1] && chr(g[1]) === 'S') lat = -lat;
      if (g[3] && chr(g[3]) === 'W') lng = -lng;
      if (Number.isFinite(lat) && Number.isFinite(lng) && (lat || lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) Object.assign(out, { lat, lng });
    }
    if (g[6]) { const a = rat(u32(g[6].at)) * (g[5] && v.getUint8(t + g[5].at) === 1 ? -1 : 1); if (Number.isFinite(a)) out.alt = Math.round(a); }
    if (g[0x11]) { const h = rat(u32(g[0x11].at)); if (Number.isFinite(h) && h >= 0 && h <= 360) out.head = Math.round(h) % 360; }
  }
  return out;
}
// Especies de tus registros y capturas más recientes (sin repetir), para elegirlas con un toque.
function recentTaxa() {
  const seen = new Set(), out = [];
  for (const o of S.collection) {
    if (!o.taxonId || seen.has(o.taxonId)) continue;
    seen.add(o.taxonId);
    out.push({ id: o.taxonId, name: o.sci, preferred_common_name: o.common, default_photo: { square_url: o.photo || o.userPhoto } });
    if (out.length === recentN()) break;
  }
  return out;
}
function nuevoDelPhoto(i) {
  const n = S.nuevo;
  if (!n?.photos[i]) return;
  n.photos.splice(i, 1);
  if (n.main > i || n.main >= n.photos.length) n.main = Math.max(0, n.main - 1);
  sfx('pop');
  if (syncNuevoLoc(n) && n.sel) nuevoClassify(); else renderNuevo();
}
function nuevoDiscard(ask) {
  if (ask) {
    openModal(`<div class="top"><h2>¿Descartar este registro?</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
      <p style="margin:0;color:var(--ink2);line-height:1.5">Se borran las fotos, la ubicación, la especie y las notas. No queda nada guardado.</p>
      <div class="two"><button class="btn light" data-act="modal-close">Seguir editando</button><button class="btn" data-act="nv-discard-ok" style="background:#B3261E">${I.trash}Descartar</button></div>`);
    return;
  }
  closeModal();
  S.nuevo = null;
  renderNuevo();
  toast('Registro descartado. Puedes empezar uno nuevo.');
}
// Elegir si la foto viene de la cámara o de la galería (para agregar fotos o cambiar la principal).
function openPhotoSource(how) {
  const input = how === 'replace' ? 'nuevo-replace' : 'nuevo';
  openModal(`<div class="top"><h2>${how === 'replace' ? 'Cambiar foto principal' : 'Agregar fotos'}</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="two"><label class="btn" data-cam="${input}">${I.cam}Cámara<input type="file" accept="image/*" capture="environment" class="sr" data-photo-input="${input}" data-src="cam"></label><label class="btn light">${I.img}Galería<input type="file" accept="image/*" ${how === 'replace' ? '' : 'multiple'} class="sr" data-photo-input="${input}" data-src="gal"></label></div>
    <span class="muted" style="font-size:13px;line-height:1.45">Con la cámara se usa tu ubicación actual; desde la galería, la que trae la foto. Puedes ajustarla en el mapa.</span>`);
}
async function catalogSearch() {
  const n = S.nuevo, box = $('#cat-res');
  if (!box) return;
  const raw = n.q.trim();
  if (!raw) { box.innerHTML = ''; return; }
  // Tus alias van primero (funcionan sin conexión y desde la primera letra).
  const mine = aliases.filter((e) => e.inatId && e.names.some((a) => aliasMatch(a, raw)))
    .map((e) => ({ id: e.inatId, name: e.sci, preferred_common_name: e.common, default_photo: { square_url: e.photo }, alias: e.names.find((a) => aliasMatch(a, raw)) }));
  const ids = new Set(mine.map((t) => t.id));
  const row = (t, i) => `<button class="nv-match" data-cat="${i}">${thumb(photoUrl(t.default_photo, 'square'), 'sm')}<span class="info"><b class="sci">${esc(t.name)}</b><span>${esc(cap(t.preferred_common_name) || t.rank || '')}${t.alias ? ` <span class="al-tag">★ ${esc(t.alias)}</span>` : ''}</span></span></button>`;
  if (raw.length < 2) { n.catalog = mine; box.innerHTML = mine.map(row).join(''); return; }
  try {
    const r = await getJSON(`${INAT}/taxa/autocomplete?q=${encodeURIComponent(n.q)}&taxon_id=${PLANTAE}&locale=es&per_page=6`);
    n.catalog = [...mine, ...r.results.filter((t) => !ids.has(t.id))];
    box.innerHTML = n.catalog.map(row).join('') || '<div class="muted" style="font-size:14px">Sin coincidencias.</div>';
  } catch {
    // Sin conexión: busca entre las especies de la zona guardada.
    const q = fold(raw);
    const local = S.species.filter((s) => s.inatId && !ids.has(s.inatId) && (prefixAt(s.common || '', q) >= 0 || prefixAt(s.sci, q) >= 0 || initialsHit(s.common || '', raw))).sort(byName).slice(0, 8);
    n.catalog = [...mine, ...local.map(offlineTaxon)];
    box.innerHTML = n.catalog.length ? `<div class="muted" style="font-size:12px;margin-bottom:4px">Sin conexión · tus alias y especies de la zona guardada</div>` + n.catalog.map(row).join('') : '<div class="muted" style="font-size:13px">Sin conexión y sin coincidencias en la zona guardada.</div>';
  }
}
// Agrega fotos o reemplaza la principal; luego la persona marca en el mapa dónde las tomó.
async function onNuevoPhoto(files, how, src) {
  const n = nuevoState();
  const list = [...files].slice(0, 8);
  toast(list.length > 1 ? `Cargando ${list.length} fotos…` : 'Cargando la foto…');
  const hereP = currentLoc();
  const items = [];
  let noGps = 0, fromPhoto = 0;
  for (const f of list) {
    let preview;
    try { preview = await shrink(f); } catch { continue; }
    // Cámara: tu ubicación actual. Galería: la guardada en la foto (o la actual si no trae).
    const meta = src === 'cam' && f.nx ? {} : await photoMeta(f), nx = f.nx || {};
    const p = { file: f, preview, shot: nx.shot || meta.shot || (src === 'cam' ? localNowS() : undefined), head: nx.head ?? meta.head, alt: nx.alt ?? meta.alt ?? (src === 'cam' ? altNow() : undefined) };
    if (src !== 'cam' && hasLoc(meta)) { Object.assign(p, { lat: meta.lat, lng: meta.lng, src: 'foto' }); fromPhoto++; }
    else if (n.edit && !n.photos.length && n.lat != null) Object.assign(p, { lat: n.lat, lng: n.lng, src: 'registro' });
    else { Object.assign(p, await hereP, { src: src === 'cam' ? 'gps' : 'actual' }); if (src !== 'cam') noGps++; }
    const w0 = src === 'cam' ? p.shot?.slice(0, 16) : meta.when;
    if (w0 && !n.edit && !n.photos.length && !items.length) n.when = w0;
    items.push(p);
  }
  if (S.nuevo !== n) return;
  if (!items.length) { toast('No se pudo leer la imagen.'); return; }
  if (how === 'replace' && n.photos.length) n.photos[n.main] = items[0];
  else { n.photos.push(...items); n.main = n.photos.length - items.length; }
  if (noGps) toast(items.length === 1 ? 'La foto no trae ubicación: se usó tu ubicación actual. Ajústala en el mapa si hace falta.' : `${noGps} foto${noGps === 1 ? '' : 's'} sin ubicación: se usó tu ubicación actual.`);
  else if (fromPhoto) toast(fromPhoto === 1 ? 'Ubicación tomada de la foto' : 'Ubicaciones tomadas de las fotos');
  else if (src === 'cam') toast('Foto agregada. Toca el botón de descarga si la quieres en tu teléfono.');
  nuevoLocChanged(true);
}
async function nuevoClassify() {
  const n = S.nuevo;
  const m = n?.sel;
  if (!m || n.lat == null) { if (n) n.result = null; renderNuevo(); return; }
  const run = (n.crun = (n.crun || 0) + 1);
  n.classifying = true; n.result = null;
  if (route().name === 'nuevo') renderNuevo();
  try { n.result = await classify(m.taxon, n.lat, n.lng); } catch {
    if (n.edit && n.orig.taxonId === m.taxon.id && n.orig.status !== 'sin_identificar') n.result = { status: n.orig.status, offline: !!n.orig.pendingSync };
    else toast('No se pudo validar. Revisa tu conexión.');
  }
  if (S.nuevo !== n || n.crun !== run) return;
  n.classifying = false;
  if (route().name === 'nuevo') renderNuevo();
}
// Abre un registro o captura guardado en la vista de Nuevo Registro, con todas sus opciones, para revisarlo o corregirlo.
function openRecEdit(uid) {
  const o = S.collection.find((c) => c.uid === uid);
  if (!o) return;
  const loc = o.lat != null ? { lat: o.lat, lng: o.lng } : {};
  const sel = o.taxonId ? { taxon: { id: o.taxonId, name: o.sci, preferred_common_name: o.common, default_photo: { square_url: o.photo } }, pct: o.conf ?? null, note: 'Especie actual' } : null;
  S.misSel?.clear();
  // Desde Mis Registros se vuelve a esa lista (la pantalla es la misma: #nuevo).
  const fromMis = route().name === 'nuevo' && S.nvTab === 'mis';
  if (fromMis && S.nuevo && !S.nuevo.edit && !S.nuevo.saved && S.nuevo.photos.length) toast('Registro descartado: no se guardó.');
  S.nuevo = { edit: uid, orig: o, kind: o.kind, mapOpen: false, notesEdit: false, back: fromMis ? '#nuevo/mis' : location.hash || '#herbario', photos: o.userPhoto ? [{ preview: o.userPhoto, orig: true, ...loc }] : [], main: 0,
    mode: o.taxonId ? 'cat' : 'later', sel, result: null, q: '', catalog: [], notes: o.notes || '', place: o.place || '', uid: o.uid,
    when: o.when || `${o.date || today()}T12:00`, lat: o.lat ?? null, lng: o.lng ?? null };
  S.nvTab = 'nuevo';
  if (location.hash === '#nuevo') { renderNuevo(); $('#s-nuevo .flow').scrollTop = 0; } else location.hash = '#nuevo';
  if (!S.nuevo.place) nuevoPlace();
  if (sel) nuevoClassify();
}
function nuevoSaveEdit(stay) {
  const n = S.nuevo, o = S.collection.find((c) => c.uid === n.edit);
  if (!o) { toast('Este registro ya no existe.'); S.nuevo = null; location.hash = n.back; return; }
  const later = n.mode === 'later' || !n.sel || !n.result, mp = n.photos[n.main];
  const wasId = !!o.taxonId && o.status !== 'sin_identificar';
  // Con la misma foto se conservan las ubicaciones de las demás fotos del registro.
  const same = n.photos.length === 1 && mp.orig;
  const upd = { ...o, userPhoto: !mp ? '' : mp.orig ? o.userPhoto : mp.preview, notes: n.notes, date: n.when.slice(0, 10), when: n.when, lat: n.lat, lng: n.lng, place: n.place || '' };
  if (n.fc) upd.form = fcCopy(n.fc);
  if (!mp) { delete upd.ph; delete upd.phHi; } else if (!mp.orig) { phKeepHi(upd, mp.file); Object.assign(upd, photoInfo(mp)); }
  if (!same) Object.assign(upd, { photos: n.photos.length, photoLocs: n.photos.map((q) => (hasLoc(q) ? [q.lat, q.lng] : null)) });
  else if (o.photoLocs?.length) upd.photoLocs = o.photoLocs.map((q) => (q && o.lat != null && q[0] === o.lat && q[1] === o.lng ? [n.lat, n.lng] : q));
  if (later) {
    Object.assign(upd, { id: '', taxonId: null, sci: '', common: '', photo: '', status: 'sin_identificar', conf: null, idBy: null });
    delete upd.aiSug; delete upd.aiFail;
  } else {
    const t = n.sel.taxon, changed = t.id !== o.taxonId;
    Object.assign(upd, { id: String(t.id), taxonId: t.id, sci: t.name, common: cap(t.preferred_common_name), photo: photoUrl(t.default_photo, 'square') || o.photo, status: n.result.status, pendingSync: !!n.result.offline });
    if (changed) Object.assign(upd, { conf: n.sel.pct ?? null, idBy: 'catalogo' });
  }
  addToCollection(upd);
  if (!wasId && !later) addXP(STATUS_XP[upd.status] || 0, 'registro identificado');
  if (stay) { n.orig = upd; n.photos = mp ? [{ ...mp, orig: true }] : []; n.main = 0; return; }
  S.nuevo = null;
  location.hash = n.back;
  sfx('pop');
  toast(n.kind === 'nuevo' ? 'Cambios del registro guardados' : 'Cambios de la captura guardados');
}
function nuevoSave() {
  if (S.nuevo?.edit) { nuevoSaveEdit(); return; }
  const n = S.nuevo, later = n.mode === 'later' || !n.sel || !n.result;
  const base = { uid: n.uid, userPhoto: n.photos[n.main].preview, photos: n.photos.length, photoLocs: n.photos.map((p) => (hasLoc(p) ? [p.lat, p.lng] : null)), notes: n.notes, date: n.when.slice(0, 10), when: n.when, lat: n.lat, lng: n.lng, place: n.place || '', kind: 'nuevo', form: n.fc ? fcCopy(n.fc) : undefined, ...photoInfo(n.photos[n.main]) };
  if (later) {
    phKeepHi(base, n.photos[n.main].file);
    addToCollection(Object.assign(base, { id: '', taxonId: null, sci: '', common: '', photo: '', status: 'sin_identificar' }));
    n.result = null;
  } else {
    const t = n.sel.taxon;
    phKeepHi(base, n.photos[n.main].file);
    addToCollection(Object.assign(base, { id: String(t.id), taxonId: t.id, sci: t.name, common: cap(t.preferred_common_name), photo: photoUrl(t.default_photo, 'square'), status: n.result.status, conf: n.sel.pct, idBy: 'catalogo', pendingSync: !!n.result.offline }));
  }
  n.saved = true; renderNuevo();
  // Registrar algo tú mismo vale un extra de +20 XP sobre la recompensa por resultado.
  sfx('badge');
  setTimeout(() => addXP((later ? 0 : STATUS_XP[n.result.status] || 0) + 20, 'nuevo registro'), 500);
  checkBadges(null);
  if (later) setTimeout(autoIdentify, 800);
}

// Guarda una foto en el teléfono: en iPhone abre «Compartir» (opción «Guardar imagen» → Fotos);
// en Android y computador se descarga (queda en Descargas, que la galería muestra).
const isIOS = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
async function saveToGallery(src, name) {
  const blob = src instanceof Blob ? src : await (await fetch(src)).blob();
  const file = new File([blob], name, { type: blob.type || 'image/jpeg' });
  if (isIOS() && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  return true;
}
async function nuevoGallery() {
  const n = S.nuevo, p = n?.photos[n.main];
  if (!p) return;
  // Se descarga la foto original (resolución completa); si no está, la versión reducida.
  let blob = p.file || (p.orig ? await phHiBlob(n.orig?.phHi) : null), low = false;
  if (!blob) { low = true; try { blob = await (await fetch(p.orig && n.orig?.userPhoto ? n.orig.userPhoto : p.preview)).blob(); } catch { blob = null; } }
  const t = n.mode !== 'later' && n.sel ? n.sel.taxon : null, at = hasLoc(p) ? p : n, info = p.orig ? n.orig : p;
  // El botón mantiene siempre el ícono de descarga: se puede descargar las veces que se quiera.
  openPhotoDl({ blob, low, when: n.when, shot: info?.shot, head: info?.head, alt: info?.alt, common: t ? cap(t.preferred_common_name) : '', sci: t?.name || '', lat: at.lat, lng: at.lng, place: n.place });
}

/* ---------- foto original y descarga con sello ---------- */
// Además de la copia reducida (`ph`, 640 px) cada registro guarda la foto original tal como salió de la cámara (`phHi`).
// Se usa para descargar en calidad completa y para subir a iNaturalist.
function phKeepHi(rec, blob) {
  if (!(blob instanceof Blob)) { delete rec.phHi; return; }
  const key = `h${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  rec.phHi = key;
  phTx('readwrite', (st) => st.put(blob, key)).then(phAskPersist).catch(() => {
    // Sin espacio o sin IndexedDB: queda solo la copia reducida.
    const o = S.collection.find((c) => c.uid === rec.uid);
    if (o?.phHi === key) { delete o.phHi; writeCollection(); }
    delete rec.phHi;
  });
}
async function phHiBlob(key) {
  if (!key) return null;
  try { const b = await phTx('readonly', (st) => st.get(key)); return b instanceof Blob ? b : null; } catch { return null; }
}

// Momento exacto de la foto (con segundos) si coincide con la fecha y hora del registro; si no, la del registro.
function pdlTime(p) {
  const w = String(p.when || ''), s = String(p.shot || '');
  if (s.length >= 19 && (!w || s.slice(0, 16) === w.slice(0, 16) || (w.length === 10 && s.slice(0, 10) === w))) return s.slice(0, 19);
  return w.length > 10 ? `${w.slice(0, 16)}:00` : w.slice(0, 10);
}
// Nombre del archivo: NatureExplorer_AAAAMMDD_HHMMSS.jpg
const photoName = (t) => {
  const w = String(t || localNowS());
  return `NatureExplorer_${w.slice(0, 10).replace(/-/g, '')}${w.length > 10 ? `_${w.slice(11, 19).replace(/:/g, '').padEnd(6, '0')}` : ''}.jpg`;
};
const MES3 = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
const RUMBO = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO'];
const rumbo = (h) => `${Math.round(h) % 360}° ${RUMBO[Math.round(h / 45) % 8]}`;

// Datos que se pueden imprimir en la foto. Los de texto se ordenan; el mapa va aparte (abajo a la izquierda).
const PDL_ITEMS = { date: 'Fecha y hora', compass: 'Brújula', addr: 'Dirección', alt: 'Altitud', sp: 'Especie', coords: 'Coordenadas', tag: 'Etiqueta' };
const PDL_DEF = { on: true, map: true, tag: '', order: ['date', 'compass', 'addr', 'alt', 'sp', 'coords', 'tag'], it: { date: true, compass: true, addr: true, alt: true, sp: true, coords: false, tag: false } };
function pdlOpts() {
  const s = settings.stamp2 || {};
  const o = { ...PDL_DEF, ...s, it: { ...PDL_DEF.it, ...(s.it || {}) } };
  o.order = [...(s.order || []).filter((k) => PDL_ITEMS[k]), ...PDL_DEF.order.filter((k) => !(s.order || []).includes(k))];
  return o;
}
function pdlSave(o) { settings.stamp2 = o; saveSettings(); }

// d = { blob, low, when, shot, head, alt, common, sci, lat, lng, place, done }
async function openPhotoDl(d) {
  if (!d.blob) { toast('Esta foto no está disponible.'); return; }
  const p = (S.pdl = { ...d, img: null, addr: null, elev: d.alt ?? null, mapImg: null, wait: { addr: d.lat != null, alt: d.alt == null && d.lat != null, map: d.lat != null } });
  openModal(`<div class="top"><h2>Descargar foto</h2><button class="x" data-act="pdl-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="pdl-pv"><canvas id="pdl-cv" aria-label="Vista previa de la foto"></canvas></div>
    <div id="pdl-body"></div>`);
  pdlBody();
  const done = (k) => { if (S.pdl !== p) return; p.wait[k] = false; pdlBody(); pdlPreview(); };
  if (d.lat != null) {
    pdlAddress(d.lat, d.lng).then((a) => { p.addr = a.length ? a : d.place ? [d.place] : null; done('addr'); });
    if (p.wait.alt) pdlElevation(d.lat, d.lng).then((v) => { p.elev = v; done('alt'); });
    pdlMap(d.lat, d.lng).then((m) => { p.mapImg = m; done('map'); });
  }
  try { p.img = await pdlImage(d.blob); } catch { closeModal(); S.pdl = null; toast('No se pudo abrir la foto.'); return; }
  pdlPreview();
}
// Valor de cada dato (null si no está disponible).
function pdlVal(p, k) {
  const t = pdlTime(p);
  switch (k) {
    case 'date': {
      if (!t) return null;
      const [y, m, dd] = t.slice(0, 10).split('-');
      return `${+dd} ${MES3[+m - 1]} ${y}${t.length > 10 ? ` ${t.slice(11, 19)}` : ''}`;
    }
    case 'compass': return p.head != null ? rumbo(p.head) : null;
    case 'addr': return p.addr?.length ? p.addr : null;
    case 'alt': return p.elev != null ? `Altitud: ${Math.round(p.elev)} msnm` : null;
    case 'sp': return p.sci ? (p.common ? [{ t: `${p.common} · ` }, { t: p.sci, i: true }] : [{ t: p.sci, i: true }]) : null;
    case 'coords': return p.lat != null ? `${p.lat.toFixed(5)}, ${p.lng.toFixed(5)}` : null;
    case 'tag': { const s = pdlOpts().tag.trim(); return s || null; }
  }
  return null;
}
function pdlBody() {
  const b = $('#pdl-body'), p = S.pdl;
  if (!b || !p) return;
  const o = pdlOpts();
  const why = (k) => (p.wait[k] ? 'Cargando…' : k === 'compass' ? 'La foto no tiene dato de brújula' : k === 'tag' ? '' : 'Sin dato');
  const prev = (v) => (Array.isArray(v) ? v.map((s) => (typeof s === 'string' ? s : s.t)).join(Array.isArray(v) && typeof v[0] === 'string' ? ', ' : '') : v);
  const rows = o.order.map((k, i) => {
    const v = pdlVal(p, k), dis = k !== 'tag' && v == null;
    return `<div class="pdl-it ${dis ? 'dis' : ''}"><label class="fc-check"><input type="checkbox" data-pdl-opt="${k}" ${o.it[k] && !dis ? 'checked' : ''} ${dis ? 'disabled' : ''}><span><b>${PDL_ITEMS[k]}</b><small>${esc(v != null ? prev(v) : why(k))}</small></span></label>
      <div class="pdl-mv"><button data-pdl-mv="${k}:-1" aria-label="Subir ${PDL_ITEMS[k]}" ${i ? '' : 'disabled'}>${I.up}</button><button data-pdl-mv="${k}:1" aria-label="Bajar ${PDL_ITEMS[k]}" ${i < o.order.length - 1 ? '' : 'disabled'}>${I.up}</button></div>
      ${k === 'tag' && o.it.tag ? `<input class="pdl-tag" data-pdl-tag type="text" maxlength="40" placeholder="Escribe tu etiqueta, p. ej. #miguel" value="${esc(o.tag)}">` : ''}</div>`;
  }).join('');
  const mapDis = !p.wait.map && !p.mapImg;
  b.innerHTML = `<div class="seg pdl-mode" role="group" aria-label="Tipo de descarga"><button class="${o.on ? '' : 'on'}" data-pdl-mode="0" aria-pressed="${!o.on}">Original</button><button class="${o.on ? 'on' : ''}" data-pdl-mode="1" aria-pressed="${o.on}">Con sello</button></div>
    ${o.on ? `<div class="pdl-sec"><span class="ff-lbl">Datos en la foto</span><small class="muted">Las flechas cambian el orden del texto, de arriba hacia abajo.</small></div>
    <div class="pdl-list">${rows}</div>
    <div class="pdl-it pdl-map ${mapDis ? 'dis' : ''}"><label class="fc-check"><input type="checkbox" data-pdl-opt="map" ${o.map && !mapDis ? 'checked' : ''} ${mapDis ? 'disabled' : ''}><span><b>Mapa</b><small>${p.wait.map ? 'Cargando…' : mapDis ? 'Sin conexión o sin ubicación' : 'Abajo a la izquierda, con la ubicación marcada'}</small></span></label></div>` : '<p class="muted pdl-note">La foto se descarga tal como se tomó, sin marcas.</p>'}
    ${p.count ? `<p class="pdl-ok">${I.check}<span>Foto descargada${p.count > 1 ? ` (${p.count} veces)` : ''}. Puedes cambiar los datos y descargar otra versión.</span></p>` : ''}
    ${p.low ? '<p class="pdl-low">Este registro solo tiene la foto en calidad reducida (640 px). Los registros nuevos guardan la foto original.</p>' : ''}
    <div class="two"><button class="btn light" data-act="pdl-close">${p.count ? 'Cerrar' : 'Cancelar'}</button><button class="btn" data-act="pdl-go">${I.dl}Descargar</button></div>`;
}
async function pdlImage(blob) {
  if (window.createImageBitmap) {
    try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch { /* se intenta con <img> */ }
  }
  const url = URL.createObjectURL(blob);
  try { return await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
// Dirección en líneas (calle y número, comuna, ciudad, región).
async function pdlAddress(lat, lng) {
  try {
    const r = await getJSON(`https://geocode.arcgis.com/arcgis/rest/services/World/GeocodeServer/reverseGeocode?f=json&langCode=es&location=${lng},${lat}`);
    const a = r.address || {};
    return [...new Set([a.Address, a.City || a.Neighborhood, a.Subregion, a.Region].map((s) => String(s || '').trim()).filter(Boolean))];
  } catch { return []; }
}
// Altura sobre el nivel del mar del terreno, si la foto no la trae.
async function pdlElevation(lat, lng) {
  try { const r = await getJSON(`https://api.open-meteo.com/v1/elevation?latitude=${lat.toFixed(5)}&longitude=${lng.toFixed(5)}`); const v = r.elevation?.[0]; return Number.isFinite(v) ? v : null; } catch { return null; }
}
// Mapa de calles alrededor del punto, estilo Google Maps: OpenFreeMap (estilo «Liberty», gratis y sin clave)
// dibujado con MapLibre, que se carga solo al usarlo. Si no se puede (sin WebGL o sin conexión), mapa de calles de Esri.
let mlP = null;
function loadMapLibre() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  mlP ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/maplibre-gl/4.7.1/maplibre-gl.min.js';
    s.onload = () => (window.maplibregl ? res(window.maplibregl) : rej(new Error('maplibre')));
    s.onerror = () => { mlP = null; rej(new Error('maplibre')); };
    document.head.appendChild(s);
  });
  return mlP;
}
async function pdlMapGL(lat, lng) {
  const ml = await loadMapLibre();
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:-10000px;top:0;width:400px;height:400px;pointer-events:none';
  document.body.appendChild(box);
  let map = null;
  try {
    map = new ml.Map({ container: box, style: 'https://tiles.openfreemap.org/styles/liberty', center: [lng, lat], zoom: 15.6, interactive: false, attributionControl: false, preserveDrawingBuffer: true, pixelRatio: 2, fadeDuration: 0 });
    await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error('mapa')), 15000); map.once('idle', () => { clearTimeout(t); res(); }); });
    const src = map.getCanvas(), cv = document.createElement('canvas');
    cv.width = src.width; cv.height = src.height;
    cv.getContext('2d').drawImage(src, 0, 0);
    cv.attr = '© OpenFreeMap © OpenStreetMap';
    return cv;
  } finally { try { map?.remove(); } catch { /* nada */ } box.remove(); }
}
async function pdlMapRaster(lat, lng) {
  const z = 16, N = 256 * 2 ** z, R = 300;
  const x = ((lng + 180) / 360) * N, s = Math.sin((lat * Math.PI) / 180), y = (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * N;
  const cv = document.createElement('canvas'); cv.width = cv.height = R * 2;
  const g = cv.getContext('2d'); g.fillStyle = '#E8EAE6'; g.fillRect(0, 0, R * 2, R * 2);
  const jobs = [];
  for (let tx = Math.floor((x - R) / 256); tx <= Math.floor((x + R) / 256); tx++) {
    for (let ty = Math.floor((y - R) / 256); ty <= Math.floor((y + R) / 256); ty++) {
      jobs.push(fetch(`https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/${z}/${ty}/${tx}`).then((r) => (r.ok ? r.blob() : Promise.reject())).then(createImageBitmap).then((im) => { g.drawImage(im, tx * 256 - (x - R), ty * 256 - (y - R)); im.close?.(); }));
    }
  }
  const res = await Promise.allSettled(jobs);
  if (!res.some((r) => r.status === 'fulfilled')) return null;
  cv.attr = '© Esri';
  return cv;
}
async function pdlMap(lat, lng) {
  try { return await pdlMapGL(lat, lng); } catch { /* se usa el mapa de Esri */ }
  try { return await pdlMapRaster(lat, lng); } catch { return null; }
}
// Dibuja la foto y el sello estilo «cámara con datos»: brújula arriba a la izquierda, mapa abajo a la izquierda
// y el texto alineado a la derecha, abajo.
function pdlDraw(cv, w) {
  const p = S.pdl, img = p.img, o = pdlOpts();
  const k = w / img.width, W = Math.round(w), H = Math.round(img.height * k);
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');
  x.drawImage(img, 0, 0, W, H);
  if (!o.on) return;
  const B = Math.min(W, H), m = B * 0.045;
  const shadow = (on) => { x.shadowColor = on ? 'rgba(0,0,0,.6)' : 'transparent'; x.shadowBlur = on ? B * 0.008 : 0; x.shadowOffsetX = x.shadowOffsetY = on ? B * 0.0015 : 0; };
  // Brújula: el anillo gira para que la N apunte al norte; la aguja azul es hacia donde mira la cámara.
  if (o.it.compass && p.head != null) {
    const D = B * 0.2, r = D / 2, cx = m + r, cy = m + r, sw = D * 0.13, rr = r - sw / 2;
    x.save(); shadow(true);
    x.lineWidth = sw; x.strokeStyle = 'rgba(64,64,64,.88)'; x.beginPath(); x.arc(cx, cy, rr, 0, Math.PI * 2); x.stroke();
    shadow(false);
    x.fillStyle = '#fff'; x.font = `700 ${sw * 0.72}px system-ui, -apple-system, Roboto, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle';
    [['N', 0], ['E', 90], ['S', 180], ['O', 270]].forEach(([l, a]) => {
      const t = ((a - p.head) * Math.PI) / 180;
      x.save(); x.translate(cx + Math.sin(t) * rr, cy - Math.cos(t) * rr); x.rotate(t); x.fillText(l, 0, 0); x.restore();
    });
    shadow(true);
    x.fillStyle = '#1FA3DC'; x.beginPath(); x.moveTo(cx, cy - rr * 0.82); x.lineTo(cx - D * 0.045, cy + rr * 0.55); x.lineTo(cx + D * 0.045, cy + rr * 0.55); x.closePath(); x.fill();
    x.restore();
  }
  // Mapa con la ubicación marcada.
  let mapTop = H, mapRight = 0;
  if (o.map && p.mapImg) {
    const S2 = B * 0.3, mx = m, my = H - m - S2;
    x.save(); shadow(true); x.fillStyle = '#fff'; x.fillRect(mx - B * 0.003, my - B * 0.003, S2 + B * 0.006, S2 + B * 0.006); shadow(false);
    x.drawImage(p.mapImg, mx, my, S2, S2);
    const px = mx + S2 / 2, py = my + S2 / 2, pr = S2 * 0.055;
    shadow(true); x.fillStyle = '#D93025'; x.beginPath(); x.arc(px, py - pr * 1.9, pr, Math.PI * 0.85, Math.PI * 2.15); x.lineTo(px, py); x.closePath(); x.fill();
    shadow(false); x.fillStyle = '#8A1C14'; x.beginPath(); x.arc(px, py - pr * 1.9, pr * 0.38, 0, Math.PI * 2); x.fill();
    x.fillStyle = 'rgba(40,40,40,.75)'; x.font = `500 ${S2 * 0.036}px system-ui, sans-serif`; x.textAlign = 'right'; x.textBaseline = 'bottom'; x.fillText(p.mapImg.attr || '', mx + S2 - S2 * 0.02, my + S2 - S2 * 0.01);
    x.restore();
    mapTop = my - m * 0.5; mapRight = mx + S2 + m * 0.6;
  }
  // Texto en el orden elegido, alineado a la derecha y apilado desde abajo. Lo que no cabe en una línea
  // sigue en la siguiente (nunca se corta); junto al mapa el ancho disponible es menor.
  const blocks = [];
  o.order.forEach((k) => {
    if (!o.it[k]) return;
    const v = pdlVal(p, k);
    if (v == null) return;
    if (k === 'addr') v.forEach((t) => blocks.push([{ t }]));
    else blocks.push(typeof v === 'string' ? [{ t: v }] : v);
  });
  if (!blocks.length) return;
  const fs = B * 0.042, lh = fs * 1.22, fam = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif', right = W - m;
  const font = (it) => `${it ? 'italic ' : ''}500 ${fs}px ${fam}`;
  const tw = (t, it) => { x.font = font(it); return x.measureText(t).width; };
  // Parte un dato en líneas de ancho máximo maxW (por palabras; una palabra más larga que la línea se parte por letras).
  const wrap = (segs, maxW) => {
    const words = [];
    segs.forEach((sg) => String(sg.t).split(/(\s+)/).forEach((w) => { if (w) words.push({ t: w, i: !!sg.i, sp: /^\s+$/.test(w) }); }));
    const out = []; let cur = [], cw = 0;
    const push = () => { while (cur.length && cur[cur.length - 1].sp) cw -= tw(cur.pop().t, false); if (cur.length) out.push({ segs: cur, w: cw }); cur = []; cw = 0; };
    for (const w of words) {
      if (w.sp && !cur.length) continue;
      let ww = tw(w.t, w.i);
      if (cw + ww <= maxW) { cur.push(w); cw += ww; continue; }
      if (w.sp) { push(); continue; }
      if (cur.length) push();
      let t = w.t;
      while (tw(t, w.i) > maxW && t.length > 1) {
        let n = t.length - 1;
        while (n > 1 && tw(t.slice(0, n), w.i) > maxW) n--;
        cur.push({ t: t.slice(0, n), i: w.i }); cw = tw(t.slice(0, n), w.i); push();
        t = t.slice(n);
      }
      cur.push({ t, i: w.i }); cw = tw(t, w.i);
    }
    push();
    return out;
  };
  const rows = [];
  let y = H - m;
  for (let b = blocks.length - 1; b >= 0; b--) {
    const left = mapRight && y - fs > mapTop ? mapRight : m;
    const ls = wrap(blocks[b], right - left);
    for (let r = ls.length - 1; r >= 0; r--) { rows.push({ ...ls[r], y }); y -= lh; }
  }
  x.save(); shadow(true); x.fillStyle = '#fff'; x.textAlign = 'left'; x.textBaseline = 'alphabetic';
  rows.forEach((row) => {
    let cx = right - row.w;
    row.segs.forEach((sg) => { x.font = font(sg.i); x.fillText(sg.t, cx, row.y); cx += x.measureText(sg.t).width; });
  });
  x.restore();
}
function pdlPreview() {
  const cv = $('#pdl-cv'), p = S.pdl;
  if (!cv || !p?.img) return;
  const w = Math.min(p.img.width, (cv.parentElement.clientWidth || 320) * Math.min(2, window.devicePixelRatio || 1));
  pdlDraw(cv, w);
}
function pdlSet(k, v) {
  const o = pdlOpts();
  if (k === 'on' || k === 'map') o[k] = v; else if (PDL_ITEMS[k]) o.it[k] = v;
  pdlSave(o);
  if (k !== 'map') pdlBody();
  pdlPreview();
  if (k === 'tag' && v) setTimeout(() => $('[data-pdl-tag]')?.focus(), 0);
}
function pdlMove(k, dir) {
  const o = pdlOpts(), i = o.order.indexOf(k), j = i + dir;
  if (i < 0 || j < 0 || j >= o.order.length) return;
  [o.order[i], o.order[j]] = [o.order[j], o.order[i]];
  pdlSave(o); pdlBody(); pdlPreview();
}
let pdlTagT = 0;
document.addEventListener('input', (e) => {
  if (e.target.dataset?.pdlTag == null || !S.pdl) return;
  const o = pdlOpts(); o.tag = e.target.value; pdlSave(o);
  clearTimeout(pdlTagT); pdlTagT = setTimeout(pdlPreview, 120);
});
// Fecha, GPS, altitud y rumbo dentro del archivo (EXIF) para que la galería ordene y ubique la foto con sello.
let piexifP = null;
function loadPiexif() {
  if (window.piexif) return Promise.resolve(window.piexif);
  piexifP ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/piexifjs/1.0.6/piexif.min.js';
    s.onload = () => (window.piexif ? res(window.piexif) : rej(new Error('piexif')));
    s.onerror = () => { piexifP = null; rej(new Error('piexif')); };
    document.head.appendChild(s);
  });
  return piexifP;
}
async function pdlExif(dataUrl, p) {
  try {
    const px = await loadPiexif();
    const t = pdlTime(p), ex = {}, gps = {};
    if (t) ex[px.ExifIFD.DateTimeOriginal] = `${t.slice(0, 10).replace(/-/g, ':')} ${t.length > 10 ? t.slice(11, 19) : '12:00:00'}`;
    if (p.lat != null) {
      const dms = (v) => { v = Math.abs(v); const d = Math.floor(v), m = Math.floor((v - d) * 60), s = Math.round(((v - d) * 60 - m) * 60 * 100); return [[d, 1], [m, 1], [s, 100]]; };
      Object.assign(gps, { [px.GPSIFD.GPSLatitudeRef]: p.lat < 0 ? 'S' : 'N', [px.GPSIFD.GPSLatitude]: dms(p.lat), [px.GPSIFD.GPSLongitudeRef]: p.lng < 0 ? 'W' : 'E', [px.GPSIFD.GPSLongitude]: dms(p.lng) });
    }
    if (p.elev != null) Object.assign(gps, { [px.GPSIFD.GPSAltitudeRef]: p.elev < 0 ? 1 : 0, [px.GPSIFD.GPSAltitude]: [Math.round(Math.abs(p.elev) * 10), 10] });
    if (p.head != null) Object.assign(gps, { [px.GPSIFD.GPSImgDirectionRef]: 'T', [px.GPSIFD.GPSImgDirection]: [Math.round(p.head * 100), 100] });
    return px.insert(px.dump({ '0th': { [px.ImageIFD.Software]: 'Nature Explorer' }, Exif: ex, GPS: gps }), dataUrl);
  } catch { return dataUrl; } // sin conexión la primera vez: se descarga sin EXIF
}
async function pdlGo() {
  const p = S.pdl;
  if (!p?.img || p.busy) return;
  const o = pdlOpts(), name = photoName(pdlTime(p));
  let out = p.blob;
  if (o.on) {
    p.busy = true;
    const b = $('[data-act="pdl-go"]'); if (b) { b.disabled = true; b.textContent = 'Preparando…'; }
    try {
      const cv = document.createElement('canvas');
      pdlDraw(cv, p.img.width);
      const data = await pdlExif(cv.toDataURL('image/jpeg', 0.92), p);
      cv.width = cv.height = 0;
      out = dataToBlob(data);
    } catch (e) { console.error(e); p.busy = false; toast('No se pudo preparar la foto con sello.'); pdlBody(); return; }
  }
  // El panel queda abierto: se puede cambiar lo que se muestra y descargar otra versión las veces que se quiera.
  p.busy = true;
  const ok = await saveToGallery(out, name).catch(() => false);
  p.busy = false;
  if (ok) { p.count = (p.count || 0) + 1; p.done?.(); toast(isIOS() ? 'Elige «Guardar imagen» para dejarla en Fotos' : 'Foto guardada en Descargas: la verás en la galería'); }
  if (S.pdl === p) pdlBody();
}
function pdlFree() { S.pdl?.img?.close?.(); S.pdl = null; }

// Descargar la foto de un registro guardado.
async function recPhotoDl(o) {
  const hi = await phHiBlob(o.phHi);
  let blob = hi;
  if (!blob && o.userPhoto) try { blob = await (await fetch(o.userPhoto)).blob(); } catch { blob = null; }
  openPhotoDl({ blob, low: !hi, when: o.when || o.date, shot: o.shot, head: o.head, alt: o.alt, common: o.taxonId ? o.common : '', sci: o.taxonId ? o.sci : '', lat: o.lat, lng: o.lng, place: o.place });
}

/* ---------- brújula y altitud al tomar la foto ---------- */
// Rumbo hacia donde mira la cámara trasera (grados desde el norte), con el teléfono vertical o inclinado.
let headV = null, headAt = 0, headOn = false;
function headFrom(e) {
  if (e.webkitCompassHeading != null && e.webkitCompassHeading >= 0) return e.webkitCompassHeading;
  if (e.alpha == null || (!e.absolute && e.type !== 'deviceorientationabsolute')) return null;
  const r = Math.PI / 180, a = e.alpha * r, b = (e.beta || 0) * r, g = (e.gamma || 0) * r;
  const ca = Math.cos(a), sa = Math.sin(a), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g);
  const vx = -(ca * sg + sa * sb * cg), vy = -(sa * sg - ca * sb * cg);
  const h = Math.hypot(vx, vy) < 0.3 ? 360 - e.alpha : Math.atan2(vx, vy) / r;
  return ((h % 360) + 360) % 360;
}
function onHead(e) { const h = headFrom(e); if (h != null && Number.isFinite(h)) { headV = h; headAt = Date.now(); } }
function headStart() {
  if (headOn) return;
  headOn = true;
  const go = () => { window.addEventListener('deviceorientationabsolute', onHead); window.addEventListener('deviceorientation', onHead); };
  // iPhone pide permiso, y solo desde un toque.
  if (typeof DeviceOrientationEvent !== 'undefined' && DeviceOrientationEvent.requestPermission) DeviceOrientationEvent.requestPermission().then((s) => { if (s === 'granted' && headOn) go(); }).catch(() => {});
  else go();
}
function headStop() { headOn = false; window.removeEventListener('deviceorientationabsolute', onHead); window.removeEventListener('deviceorientation', onHead); }
const headNow = () => (headV != null && Date.now() - headAt < 3000 ? Math.round(headV) : null);
const altNow = () => (S.gps?.alt != null && Date.now() - (S.gps.altAt || 0) < 120000 ? Math.round(S.gps.alt) : null);
function localNowS() { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 19); }
const photoInfo = (p) => ({ shot: p?.shot || undefined, head: p?.head ?? undefined, alt: p?.alt ?? undefined });

/* ---------- mis registros ---------- */
// Lista de tus nuevos registros: filtros, orden, selección para eliminar o exportar, e identificación con IA.
const aiNow = new Set(), aiTried = new Set(), placeTried = new Set();
let aiBusy = false, placeBusy = false;
const recDate = (o) => (o.when || o.date ? new Date(o.when || `${o.date}T12:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
const recName = (o) => (o.taxonId ? o.common || o.sci : 'Sin identificar');
// Vuelve a dibujar las listas de registros visibles: Mis Registros o el detalle de una especie en Mi Herbario.
const hbDetail = () => route().name === 'herbario' && (route().arg || '').split('~').length > 2;
const refreshMis = () => {
  if (route().name === 'nuevo' && S.nvTab === 'mis') renderMisRegistros();
  else if (hbDetail()) renderHerbario(route().arg);
};
const recSt = (o) => aiNow.has(o.uid) ? '<span class="mr-st ai"><i class="spin-s"></i>IA…</span>'
  : o.taxonId ? `<span class="mr-st ok" title="Identificada">${I.check}${o.idBy === 'ia' && o.conf != null ? `IA ${o.conf}%` : 'Identificada'}</span>` : '<span class="mr-st no">Sin identificar</span>';
const recKind = (o) => `<span class="mr-kind ${o.kind === 'nuevo' ? 'reg' : 'cap'}">${o.kind === 'nuevo' ? 'Registro' : 'Captura'}</span>`;
const recWhere = (o) => o.place || (o.lat != null ? `${o.lat.toFixed(4)}, ${o.lng.toFixed(4)}` : 'Sin ubicación');
// En modo selección la fila completa es un <label>: tocarla marca su círculo (como la galería del teléfono).
const recRow = (o, sel, open, menu = true) => {
  const on = sel.has(o.uid), tag = S.selMode ? 'label' : 'div';
  return `<${tag} class="mr-row ${on ? 'on' : ''} ${S.selMode ? 'selecting' : ''}">${S.selMode ? `<span class="mr-ck"><input type="checkbox" class="sr" data-mr-ck="${esc(o.uid)}" ${on ? 'checked' : ''} aria-label="Seleccionar ${esc(recName(o))}"><i class="circ" aria-hidden="true">${I.check}</i></span>` : ''}
    <span class="mr-ph" style="${o.userPhoto || o.photo ? `background-image:url('${esc(o.userPhoto || o.photo)}')` : ''}">${o.userPhoto || o.photo ? '' : I.leaf}</span>
    <div class="info"><div class="l1"><b>${esc(recName(o))}</b>${recKind(o)}</div>${o.taxonId && o.common ? `<i class="sci">${esc(o.sci)}</i>` : ''}<span class="l3">${I.cal}${esc(recDate(o))}<em>·</em>${I.pin}<span>${esc(recWhere(o))}</span></span>${o.taxonId || aiNow.has(o.uid) ? `<span class="l4">${recSt(o)}</span>` : '<span class="l4"><span class="mr-st no">Sin identificar</span></span>'}</div>
    ${!S.selMode && menu ? `<button class="mr-more" data-mr-more="${esc(o.uid)}" aria-label="Opciones de ${esc(recName(o))}">⋮</button>` : ''}${!S.selMode && open ? `<button class="mr-open" data-mr-open="${esc(o.uid)}" aria-label="Ver el detalle de ${esc(recName(o))}" title="Ver detalle">${I.right}</button>` : ''}</${tag}>`;
};
// Vista de los registros: lista o cuadrícula (dos columnas). Se recuerda en el teléfono.
const recView = () => (settings.recView === 'gal' ? 'gal' : 'list');
const IC_LIST = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M8 6h13M8 12h13M8 18h13M3.5 6h.01M3.5 12h.01M3.5 18h.01"/></svg>';
const IC_GRID = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.5"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.5"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.5"/></svg>';
// Barra bajo «Filtrar y ordenar»: «Seleccionar» a la izquierda y Lista / Cuadrícula a la derecha.
// En selección: círculo «Todos» (los visibles), Cancelar y el contador, que solo aparece en este modo.
function recToolsHtml(rows, sel) {
  S.recVisible = rows.map((o) => o.uid);
  const v = recView(), on = !!S.selMode, every = rows.length > 0 && rows.every((o) => sel.has(o.uid));
  const left = on ? `<div class="rv-selbox"><button class="rv-all ${every ? 'on' : ''}" data-act="sel-all" aria-pressed="${every}" aria-label="${every ? 'Quitar todos' : 'Seleccionar todos'}"><i class="circ" aria-hidden="true">${I.check}</i><span>Todos</span></button><button class="chip-btn rv-cancel" data-act="sel-cancel">Cancelar</button><b class="rv-count" aria-live="polite">${nf(sel.size)} seleccionado${sel.size === 1 ? '' : 's'}</b></div>`
    : `<button class="chip-btn rv-selbtn" data-act="sel-on" ${rows.length ? '' : 'disabled'}>${I.check}Seleccionar</button>`;
  return `<div class="rv-bar ${on ? 'on' : ''}">${left}<div class="rv-view" role="group" aria-label="Vista"><button class="${v === 'list' ? 'on' : ''}" data-recview="list" aria-pressed="${v === 'list'}" aria-label="Lista">${IC_LIST}<span>Lista</span></button><button class="${v === 'gal' ? 'on' : ''}" data-recview="gal" aria-pressed="${v === 'gal'}" aria-label="Cuadrícula">${IC_GRID}<span>Cuadrícula</span></button></div></div>`;
}
// Registros en la vista elegida; en cuadrícula, tocar abre el detalle y mantener presionado selecciona (como la galería de Android).
function recItemsHtml(rows, sel, menu) {
  if (recView() !== 'gal') return rows.map((o) => recRow(o, sel, true, menu)).join('');
  return `<div class="rv-gal ${S.selMode ? 'selecting' : ''}">${rows.map((o) => { const img = o.userPhoto || o.photo, on = sel.has(o.uid);
    return `<button class="rv-g ${on ? 'on' : ''}" data-rg="${esc(o.uid)}" ${S.selMode ? `aria-pressed="${on}"` : ''} aria-label="${esc(recName(o))} · ${esc(recDate(o))}${S.selMode ? '' : '. Mantén presionado para seleccionar'}"><span class="ph" style="${img ? `background-image:url('${esc(img)}')` : ''}">${img ? '' : I.leaf}</span><i class="ck" aria-hidden="true">${I.check}</i><b class="${o.taxonId ? '' : 'no'}">${esc(recName(o))}</b><small>${esc(recDate(o))} · ${o.kind === 'nuevo' ? 'Registro' : 'Captura'}</small></button>`; }).join('')}</div>`;
}
function recSelToggle(uid, add) {
  const sel = S.misSel || (S.misSel = new Set());
  if (add === true || (add == null && !sel.has(uid))) sel.add(uid); else sel.delete(uid);
}
// Versión compacta (detalle de especie del herbario): una línea y la cantidad seleccionada en un círculo.
const recBar = (nSel, compact) => compact ? `<div class="mr-bar mini" role="group" aria-label="Acciones con los seleccionados"><button data-act="mr-del" ${nSel ? '' : 'disabled'} aria-label="Eliminar ${nSel} seleccionado${nSel === 1 ? '' : 's'}">${I.trash}<span>Eliminar</span><em>${nSel}</em></button><i></i><button data-act="mr-exp" ${nSel ? '' : 'disabled'} aria-label="Exportar ${nSel} seleccionado${nSel === 1 ? '' : 's'}">${I.dl}<span>Exportar</span><em>${nSel}</em></button></div>`
  : `<div class="mr-bar"><button data-act="mr-del" ${nSel ? '' : 'disabled'}>${I.trash}<span>Eliminar<small>(${nSel} seleccionado${nSel === 1 ? '' : 's'})</small></span></button><i></i><button data-act="mr-exp" ${nSel ? '' : 'disabled'}>${I.dl}<span>Exportar<small>(${nSel} seleccionado${nSel === 1 ? '' : 's'})</small></span></button></div>`;
/* ---------- filtrar y ordenar (componente compartido) ---------- */
// Barra delgada «Filtrar y ordenar» que abre un panel flotante anclado hacia abajo, sobre los registros (no los empuja).
// Mi Herbario (detalle de especie) y Mis Registros lo usan con sus propias categorías, sobre la misma colección S.collection.
// Los cambios del panel quedan en borrador hasta «Aplicar»; la X o tocar fuera lo cierran sin aplicar.
const FF = {
  herb: { what: 'elementos', show: [['todas', 'Todas'], ['cap', 'Capturas'], ['reg', 'Registros']], match: { cap: (o) => o.kind !== 'nuevo', reg: (o) => o.kind === 'nuevo' } },
  mis: { what: 'registros', show: [['todas', 'Todas'], ['ident', 'Identificadas'], ['sin', 'Sin identificar']], match: { ident: (o) => !!o.taxonId, sin: (o) => !o.taxonId } }
};
const FF_ORD = [['rec', 'Más reciente'], ['old', 'Más antiguo'], ['az', 'Alfabético A–Z'], ['za', 'Alfabético Z–A']];
const ffDef = () => ({ show: 'todas', ord: 'rec', from: '', to: '' });
const ffGet = (k) => ((S.ff ||= {})[k] ||= ffDef());
const ffActive = (f) => f.show !== 'todas' || !!f.from || !!f.to;
const ffTm = (o) => o.when || o.date || '';
const ffAlpha = (o) => `${recName(o)} ${o.place || ''}`;
// Aplica rango de fechas, categoría y orden; entrega también las cantidades reales de cada categoría en el rango.
function ffFilter(k, list, f = ffGet(k)) {
  const cfg = FF[k];
  const inR = list.filter((o) => { const d = ffTm(o).slice(0, 10); return (!f.from || d >= f.from) && (!f.to || d <= f.to); });
  const counts = Object.fromEntries(cfg.show.map(([id]) => [id, id === 'todas' ? inR.length : inR.filter(cfg.match[id]).length]));
  const rows = inR.filter((o) => f.show === 'todas' || cfg.match[f.show](o));
  const byT = (a, b) => ffTm(b).localeCompare(ffTm(a));
  rows.sort(f.ord === 'old' ? (a, b) => byT(b, a) : f.ord === 'az' ? (a, b) => ffAlpha(a).localeCompare(ffAlpha(b), 'es') || byT(a, b)
    : f.ord === 'za' ? (a, b) => ffAlpha(b).localeCompare(ffAlpha(a), 'es') || byT(a, b) : byT);
  return { rows, counts };
}
function ffPanelHtml(k) {
  const cfg = FF[k], d = S.ffDraft || ffGet(k);
  const { counts } = ffFilter(k, S.ffList || [], d);
  const chip = (attr, id, l, on, n) => `<button class="${on ? 'on' : ''}" data-${attr}="${id}" aria-pressed="${on}">${l}${n != null ? ` <small>${nf(n)}</small>` : ''}</button>`;
  return `<div class="ff-panel" role="dialog" aria-label="Filtrar y ordenar">
    <div class="ff-h"><b>Filtrar y ordenar</b><button class="ff-x" data-act="ff-close" aria-label="Cerrar sin aplicar">${I.x}</button></div>
    <div class="ff-scroll">
      <span class="ff-lbl">Mostrar</span><div class="ff-chips">${cfg.show.map(([id, l]) => chip('ffshow', id, l, d.show === id, counts[id])).join('')}</div>
      <span class="ff-lbl">Ordenar</span><div class="ff-chips">${FF_ORD.map(([id, l]) => chip('fford', id, l, d.ord === id)).join('')}</div>
      <span class="ff-lbl">Rango de fechas</span><div class="ff-dates"><label>Desde<input type="date" data-ffdate="from" value="${esc(d.from)}" max="${esc(d.to || today())}"></label><label>Hasta<input type="date" data-ffdate="to" value="${esc(d.to)}" min="${esc(d.from)}" max="${today()}"></label></div>
    </div>
    <div class="ff-foot"><button class="btn light" data-act="ff-reset">Restablecer</button><button class="btn" data-act="ff-apply">Aplicar</button></div></div>`;
}
// Barra + panel. list: los elementos base de la sección (antes de filtrar); n: cuántos se ven.
function ffHtml(k, list, n) {
  S.ffList = list; S.ffKey = k;
  const f = ffGet(k), open = S.ffOpen === k;
  const sum = [f.show !== 'todas' ? FF[k].show.find(([id]) => id === f.show)[1] : '', f.ord !== 'rec' ? FF_ORD.find(([id]) => id === f.ord)[1] : '', f.from || f.to ? 'fechas' : ''].filter(Boolean).join(' · ');
  return `<div class="ff ${open ? 'open' : ''}"><button class="ff-bar" data-act="ff-toggle" aria-expanded="${open}" aria-haspopup="dialog">${I.filter}<span>Filtrar y ordenar</span>${ffActive(f) ? '<i class="ff-dot" aria-label="Filtros activos"></i>' : ''}<small>${sum ? `${esc(sum)} · ` : ''}${nf(n)}</small>${I.down}</button>${open ? ffPanelHtml(k) : ''}</div>`;
}
const ffRedraw = () => (S.ffKey === 'mis' ? renderMisRegistros() : renderHerbario(route().arg));
// Ajusta el alto del panel al espacio que queda bajo la barra (con desplazamiento interno si no cabe).
function ffFit() {
  const p = $('.ff-panel');
  if (!p) return;
  const bottom = ($('#tabbar')?.getBoundingClientRect().top || innerHeight) - 40;
  p.style.maxHeight = `${Math.max(220, bottom - p.getBoundingClientRect().top)}px`;
}
function ffRefreshPanel() { const p = $('.ff-panel'); if (p) { p.outerHTML = ffPanelHtml(S.ffKey); ffFit(); } }
function ffOpen() { S.ffOpen = S.ffKey; S.ffDraft = { ...ffGet(S.ffKey) }; ffRedraw(); ffFit(); }
function ffClose() { if (!S.ffOpen) return; S.ffOpen = null; S.ffDraft = null; ffRedraw(); }
function ffApplyDraft() {
  const k = S.ffKey;
  if (S.ffDraft) S.ff[k] = { ...S.ffDraft };
  S.ffOpen = null; S.ffDraft = null;
  ffRedraw();
}
// Tocar fuera del panel lo cierra sin aplicar (y ese toque no hace nada más).
document.addEventListener('click', (e) => {
  if (!S.ffOpen || e.target.closest?.('.ff')) return;
  e.preventDefault(); e.stopPropagation();
  ffClose();
}, true);
window.addEventListener('hashchange', () => { S.ffOpen = null; S.ffDraft = null; });
function renderMisRegistros() { keepScroll($('#s-nuevo'), 'mis', drawMisRegistros); }
function drawMisRegistros() {
  const el = $('#s-nuevo');
  const sel = S.misSel || (S.misSel = new Set());
  // Misma colección que Mi Herbario: nuevos registros y capturas, sin copias.
  const all = S.collection;
  const { rows } = ffFilter('mis', all);
  for (const u of [...sel]) if (!rows.some((o) => o.uid === u)) sel.delete(u);
  const pending = all.filter((o) => !o.taxonId).length;
  const f = ffGet('mis');
  el.innerHTML = `<header class="head"><div class="title-row"><a href="#mapa" class="icon-btn" aria-label="Volver al mapa">${I.back}</a><div style="flex:1;min-width:0"><h1>Mis Registros</h1><span class="muted" style="font-size:12px">${nf(all.length)} elemento${all.length === 1 ? '' : 's'}${pending ? ` · ${nf(pending)} sin identificar` : ''}</span></div></div>${nvTabs('mis')}
    ${ffHtml('mis', all, rows.length)}${recToolsHtml(rows, sel)}</header>
    <div class="flow mr">${rows.length ? recItemsHtml(rows, sel, false) : `<div class="state">${all.length ? (ffActive(f) ? 'No hay registros con estos filtros.' : 'No hay registros.') : 'Aún no tienes registros. Toca «Nuevo Registro» para empezar.'}</div>`}
    ${S.selMode ? recBar(sel.size) : ''}</div>`;
  autoIdentify();
  fillPlaces();
}
// La IA de iNaturalist identifica por defecto los registros guardados sin especie.
async function autoIdentify(force) {
  if (aiBusy || !settings.token || !navigator.onLine) return;
  const todo = force ? [force] : S.collection.filter((o) => o.kind === 'nuevo' && !o.taxonId && !o.aiFail && o.userPhoto && !aiTried.has(o.uid));
  if (!todo.length) return;
  aiBusy = true;
  let ok = 0;
  for (const o of todo) {
    aiTried.add(o.uid); aiNow.add(o.uid); refreshMis();
    try {
      const blob = await (await fetch(o.userPhoto)).blob();
      const m = await computerVision(new File([blob], 'foto.jpg', { type: 'image/jpeg' }), o.lat ?? S.pos.lat, o.lng ?? S.pos.lng);
      if (m?.length) { await setRecordTaxon(o, m[0].taxon, m[0].pct, 'ia', m); ok++; } else o.aiFail = 1;
    } catch {
      aiNow.delete(o.uid);
      toast('La IA de iNaturalist no respondió (¿token vencido?).');
      break;
    }
    aiNow.delete(o.uid);
    saveCollection(); refreshMis();
  }
  aiBusy = false;
  refreshMis();
  if (ok) toast(`La IA identificó ${ok} registro${ok === 1 ? '' : 's'}. Si no es la especie, cámbiala con ⋮.`);
  else if (force && force.aiFail) toast('La IA no encontró coincidencias. Búscala en el catálogo.');
}
async function setRecordTaxon(o, t, pct, by, sugs) {
  Object.assign(o, { id: String(t.id), taxonId: t.id, sci: t.name, common: cap(t.preferred_common_name), photo: photoUrl(t.default_photo, 'square'), conf: pct ?? null, idBy: by });
  if (sugs) o.aiSug = sugs.slice(0, 4).map((x) => ({ id: x.taxon.id, name: x.taxon.name, common: cap(x.taxon.preferred_common_name), photo: photoUrl(x.taxon.default_photo, 'square'), pct: x.pct }));
  delete o.aiFail;
  const was = o.status;
  try { const r = await classify(t, o.lat, o.lng); o.status = r.status; o.pendingSync = !!r.offline; }
  catch { o.status = 'nuevo_local'; o.pendingSync = true; }
  saveCollection();
  renderPhotoPins();
  if (was === 'sin_identificar') addXP(STATUS_XP[o.status] || 0, 'registro identificado');
}
async function fillPlaces() {
  if (placeBusy || !navigator.onLine) return;
  const todo = S.collection.filter((o) => !o.place && o.lat != null && o.kind === 'nuevo' && !placeTried.has(o.uid));
  if (!todo.length) return;
  placeBusy = true;
  for (const o of todo) { placeTried.add(o.uid); const nm = await placeName(o.lat, o.lng); if (nm) o.place = nm; }
  placeBusy = false;
  saveCollection(); refreshMis();
}
function openRecMenu(uid) {
  const o = S.collection.find((c) => c.uid === uid);
  if (!o) return;
  const sugs = (o.aiSug || []).map((x, i) => `<button class="nv-match ${x.id === o.taxonId ? 'on' : ''}" data-mr-sug="${esc(uid)}:${i}">${thumb(x.photo, 'sm')}<span class="info"><b class="sci">${esc(x.name)}</b><span>${esc(x.common || '')}</span></span><b class="pct">${x.pct}%</b></button>`).join('');
  openModal(`<div class="top"><h2>${esc(recName(o))}</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="mini"><span class="mr-ph" style="background-image:url('${esc(o.userPhoto || o.photo)}')"></span><div class="info"><b style="font-size:14px">${esc(recDate(o))}</b><span class="muted" style="font-size:13px">${esc(o.place || '')}</span></div></div>
    ${sugs ? `<span class="muted" style="font-size:12px;font-weight:700">Sugerencias de la IA · toca para elegir</span><div class="nv-matches">${sugs}</div>` : ''}
    <div class="menu">
      <button data-mr-act="cat:${esc(uid)}">${I.book}<span>${o.taxonId ? 'Cambiar especie (catálogo)' : 'Buscar especie en el catálogo'}</span>${I.right}</button>
      ${settings.token ? `<button data-mr-act="ia:${esc(uid)}">${I.ai}<span>${o.taxonId ? 'Volver a identificar con IA' : 'Identificar con IA ahora'}</span>${I.right}</button>` : ''}
      ${o.lat != null ? `<button data-mr-act="map:${esc(uid)}">${I.pin}<span>Ver en el mapa</span>${I.right}</button>` : ''}
      ${o.userPhoto ? `<button data-mr-act="gal:${esc(uid)}">${I.dl}<span>Guardar la foto en la galería</span>${I.right}</button>` : ''}
      <button data-mr-act="del:${esc(uid)}" style="color:#B3261E">${I.trash}<span>Eliminar registro</span></button>
    </div>`);
}
function openRecCatalog(uid) {
  S.mrUid = uid; S.mrCat = [];
  openModal(`<div class="top"><h2>Elegir especie</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="search">${I.search}<label for="mr-q" class="sr">Buscar especie</label><input id="mr-q" type="search" placeholder="Nombre común, científico o alias" autocomplete="off"></div><div id="mr-res" class="nv-matches"></div>`);
  let qt;
  const inp = $('#mr-q');
  inp.focus();
  inp.addEventListener('input', () => { clearTimeout(qt); qt = setTimeout(async () => {
    const raw = inp.value.trim(), box = $('#mr-res');
    if (!box) return;
    const mine = aliases.filter((e) => e.inatId && raw && e.names.some((a) => aliasMatch(a, raw))).map((e) => ({ id: e.inatId, name: e.sci, preferred_common_name: e.common, default_photo: { square_url: e.photo } }));
    let more = [];
    if (raw.length >= 2) { try { more = (await getJSON(`${INAT}/taxa/autocomplete?q=${encodeURIComponent(raw)}&taxon_id=${PLANTAE}&locale=es&per_page=6`)).results; } catch { more = S.species.filter((s) => s.inatId && (prefixAt(s.common || '', fold(raw)) >= 0 || prefixAt(s.sci, fold(raw)) >= 0)).slice(0, 8).map(offlineTaxon); } }
    const ids = new Set(mine.map((t) => t.id));
    S.mrCat = [...mine, ...more.filter((t) => !ids.has(t.id))];
    box.innerHTML = S.mrCat.map((t, i) => `<button class="nv-match" data-mr-pick="${i}">${thumb(photoUrl(t.default_photo, 'square'), 'sm')}<span class="info"><b class="sci">${esc(t.name)}</b><span>${esc(cap(t.preferred_common_name) || t.rank || '')}</span></span></button>`).join('') || (raw ? '<div class="muted" style="font-size:14px">Sin coincidencias.</div>' : '');
  }, 300); });
}
function confirmRecDelete(uids) {
  S.mrDel = uids;
  openModal(`<div class="top"><h2>¿Eliminar ${uids.length === 1 ? 'este registro' : `${uids.length} registros`}?</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <p style="margin:0;color:var(--ink2);line-height:1.5">Se borran de tu teléfono con sus fotos y notas. No se puede deshacer.</p>
    <div class="two"><button class="btn light" data-act="modal-close">Cancelar</button><button class="btn" data-act="mr-del-ok" style="background:#B3261E">${I.trash}Eliminar</button></div>`);
}
// Planilla A-40: hojas «Individuos» (columnas A a X) y «Parches» con los registros que tienen el formulario.
function exportA40(list) {
  const rows = list.filter((o) => o.planilla);
  if (!rows.length) { toast('Ninguno de estos registros tiene el formulario A-40 completado.'); return; }
  const fecha = (v) => (v ? v.split('-').reverse().join('-') : '');
  // Preguntas agregadas: una columna por pregunta (con su texto como encabezado).
  const extra = new Map(), used = new Set([...PL_F.map((f) => f.col), 'En_bosque', 'Radio_copa_m', 'Maduro', 'Estado_fito', 'Completo', 'Latitud', 'Longitud', 'Registro_app']);
  for (const o of rows) for (const f of plActive(o.planilla)) {
    if (PL_BASE.includes(f.k) || extra.has(f.k)) continue;
    let col = f.l, i = 2;
    while (used.has(col)) col = `${f.l} (${i++})`;
    used.add(col); extra.set(f.k, { ...f, col });
  }
  const val = (f, v) => (f.t === 'num' && !plEmpty(v) && !isNaN(+v) ? +v : f.t === 'date' ? fecha(v) : v ?? '');
  const data = rows.map((o) => {
    const p = o.planilla, c = plCalc(p), r = {}, on = new Set(p.fields || PL_BASE);
    for (const f of PL_F) r[f.col] = on.has(f.k) ? val(f, p[f.k]) : '';
    for (const [k, f] of extra) r[f.col] = on.has(k) ? val(f, p[k]) : '';
    // Los cálculos quedan vacíos si al formulario se le quitó alguna de sus preguntas.
    const h = (...ks) => plHas(p, ...ks);
    return Object.assign(r, { En_bosque: h('parche') ? c.cond : '', Radio_copa_m: h('copaNS', 'copaEO') ? c.radio ?? '' : '', Maduro: h('altura', 'diam', 'tipoDiam', 'repro') ? c.maduro : '', Estado_fito: h('fFuste', 'fHojas') ? c.fito : '', Completo: c.completo, Latitud: o.lat ?? '', Longitud: o.lng ?? '', Registro_app: recName(o) });
  });
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(data, { header: [...PL_F.map((f) => f.col), ...[...extra.values()].map((f) => f.col), 'En_bosque', 'Radio_copa_m', 'Maduro', 'Estado_fito', 'Completo', 'Latitud', 'Longitud', 'Registro_app'] }), 'Individuos');
  const parches = [...new Set(rows.map((o) => plKey(o.planilla.parche)).filter(Boolean))];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(parches.map((k) => ({ Parche: k, Condicion_bosque: plParcheCond(k), N_individuos: rows.filter((o) => plKey(o.planilla.parche) === k).length })), { header: ['Parche', 'Condicion_bosque', 'N_individuos'] }), 'Parches');
  XLSX.writeFile(wb, `A40_${today().replace(/-/g, '')}.xlsx`);
  closeModal();
  toast(`${rows.length} individuo${rows.length === 1 ? '' : 's'} exportado${rows.length === 1 ? '' : 's'} a la planilla A-40${rows.length < list.length ? ` (${list.length - rows.length} sin formulario)` : ''}`);
}
function exportRecords(fmt, list = S.collection.filter((o) => S.misSel?.has(o.uid)), name = `mis-registros-${today()}`, title = 'Mis registros') {
  if (!list.length) return;
  if (fmt === 'a40') { exportA40(list); return; }
  let blob;
  if (fmt === 'kml') {
    const x = (v) => esc(v ?? '');
    const pm = list.filter((o) => o.lat != null).map((o) => `<Placemark><name>${x(recName(o))}</name><description>${x([o.sci, recDate(o), o.place, o.notes].filter(Boolean).join(' · '))}</description><Point><coordinates>${o.lng},${o.lat},0</coordinates></Point></Placemark>`).join('');
    blob = new Blob([`<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document><name>${x(title)} · Nature Explorer</name>${pm}</Document></kml>`], { type: 'application/vnd.google-earth.kml+xml' });
  } else {
    const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const head = ['Nombre común', 'Nombre científico', 'Familia', 'Género', 'Tipo', 'Identificada por', 'Confianza IA (%)', 'Resultado', 'Fecha y hora', 'Latitud', 'Longitud', 'Lugar', 'Fotos', 'Notas'];
    const lines = list.map((o) => { const t = taxa[o.taxonId]; return [o.taxonId ? o.common : '', o.sci, t?.f || '', t?.g || (o.taxonId ? String(o.sci || '').split(' ')[0] : ''), o.kind === 'nuevo' ? 'Nuevo registro' : 'Captura', !o.taxonId ? 'Sin identificar' : o.kind !== 'nuevo' ? 'Captura' : o.idBy === 'ia' ? 'IA' : 'Catálogo', o.conf ?? '', o.taxonId ? RES[o.status]?.tag || o.status : '', o.when || o.date, o.lat, o.lng, o.place, o.photos, o.notes].map(q).join(','); });
    blob = new Blob(['﻿' + [head.map(q).join(','), ...lines].join('\r\n')], { type: 'text/csv;charset=utf-8' });
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${name}.${fmt}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  closeModal();
  toast(`${list.length} registro${list.length === 1 ? '' : 's'} exportado${list.length === 1 ? '' : 's'} (${fmt.toUpperCase()})`);
}

/* ---------- tus fotos en el mapa ---------- */
// Cada captura y nuevo registro queda marcado en el mapa principal donde tomaste sus fotos.
let photoLayer = null;
const photoPins = new Map();
function renderPhotoPins() {
  if (!map) return;
  if (!photoLayer) photoLayer = L.layerGroup().addTo(map);
  photoLayer.clearLayers();
  photoPins.clear();
  for (const o of S.collection) {
    const locs = o.photoLocs?.some(Boolean) ? o.photoLocs.filter(Boolean) : o.lat != null ? [[o.lat, o.lng]] : [];
    const img = o.userPhoto || o.photo;
    locs.forEach(([lat, lng], i) => {
      const m = L.marker([lat, lng], { icon: L.divIcon({ className: '', html: `<div class="ph-pin ${o.kind === 'nuevo' ? 'nuevo' : ''}" style="${img ? `background-image:url('${esc(img)}')` : ''}">${img ? '' : I.cam}</div>`, iconSize: [30, 30], iconAnchor: [15, 15] }), zIndexOffset: 1200, title: recName(o) });
      m.bindPopup(`<b>${esc(recName(o))}</b><br>${esc(recDate(o))}${o.place ? ` · ${esc(o.place)}` : ''}<br><span style="color:#5B6B64">${o.kind === 'nuevo' ? 'Nuevo registro' : 'Captura'}${locs.length > 1 ? ` · foto ${i + 1} de ${locs.length}` : ''}</span>`, { closeButton: false });
      if (!i) photoPins.set(o.uid, m);
      photoLayer.addLayer(m);
    });
  }
}
// Mantener presionado un punto del mapa (o clic derecho) lleva el avatar ahí.
function moveAvatarTo(lat, lng) {
  const wasGps = !settings.demo;
  if (wasGps) { stopWatch(); settings.demo = true; refreshAvatar(); }
  selectPoint(null);
  vibrate(30); sfx('pop');
  setPos(lat, lng, `${lat.toFixed(4)}, ${lng.toFixed(4)}`, true);
  toast(wasGps ? 'Avatar movido aquí. Para volver al GPS: Ajustes › GPS real.' : 'Avatar movido aquí');
}

/* ---------- colección ---------- */
function renderColeccion() {
  const el = $('#s-coleccion');
  const col = S.collection;
  const by = (st) => col.filter((c) => c.status === st);
  const got = new Set(col.filter((c) => c.status !== 'pendiente' || c.kind === 'captura').map((c) => c.taxonId));
  const mine = S.species.filter((s) => got.has(s.inatId));
  const common = S.species.filter((s) => s.inatId && s.photo && !got.has(s.inatId)).sort((a, b) => b.inatCount - a.inatCount);
  const targets = [...mine, ...common].slice(0, Math.max(12, mine.length));
  const have = targets.filter((s) => got.has(s.inatId)).length;
  const groups = [
    ['validada', 'Observaciones validadas', 'var(--g700)'], ['nuevo_local', 'Posibles nuevos registros locales', '#C98A12'],
    ['ampliacion', 'Posibles ampliaciones de distribución', 'var(--blue)'], ['pendiente', 'Pendientes de validar', '#A8460A'], ['sin_identificar', 'Sin identificar (la IA las identifica en Mis Registros)', '#8A948F']
  ];
  const L = levelInfo();
  el.innerHTML = `<header class="head" style="border:none">
    <div class="title-row"><a href="#mapa" class="icon-btn" aria-label="Volver al mapa">${I.back}</a><h1 style="flex:1">Mis Observaciones</h1></div>
    <button class="hud" data-act="profile" style="flex:none" aria-label="Ver tu perfil y logros"><span class="av">${avHtml()}</span><span class="meta"><b>Nivel ${L.lv} · ${L.title}</b><span class="xpbar"><i style="width:${L.pct}%"></i></span></span><small>${game.badges.length}/${BADGES.length} logros</small></button>
    <div class="sumrow"><div style="background:var(--g50)"><b style="color:var(--g900)">${col.filter((c) => c.kind === 'captura').length}</b>Capturadas</div><div style="background:var(--g50)"><b style="color:var(--g900)">${by('validada').length}</b>Validadas</div><div style="background:var(--amber50)"><b style="color:var(--amber)">${by('nuevo_local').length + by('ampliacion').length}</b>Nuevos reg.</div><div style="background:var(--orange50)"><b style="color:var(--orange)">${by('pendiente').length}</b>Pendientes</div></div>
    <div class="seg" role="tablist"><button role="tab" class="${S.colTab === 'coleccion' ? 'on' : ''}" aria-selected="${S.colTab === 'coleccion'}" data-coltab="coleccion">Colección</button><button role="tab" class="${S.colTab === 'obs' ? 'on' : ''}" aria-selected="${S.colTab === 'obs'}" data-coltab="obs">Observaciones</button></div></header>
    <div class="scrollarea">${S.colTab === 'coleccion' ? `
      <div style="display:flex;flex-direction:column;gap:6px;margin-bottom:12px"><div style="display:flex;justify-content:space-between"><b style="font-family:var(--display)">Álbum de tu zona</b><b style="color:var(--g900);font-family:var(--display)">${have} de ${targets.length}</b></div><div class="xpbar" style="height:12px"><i style="width:${targets.length ? (have / targets.length) * 100 : 0}%"></i></div><span class="muted" style="font-size:13px;font-weight:700">Las que faltan están cerca: el radar te ayuda a encontrarlas.</span></div>
      <div class="badges" style="margin-bottom:14px">${BADGES.slice(0, 6).map((b) => `<div class="badge ${game.badges.includes(b.id) ? '' : 'off'}"><i>${b.icon}</i><b>${b.name}</b></div>`).join('')}</div>
      ${S.loading ? '<div class="state"><div class="spinner"></div></div>' : `<div class="grid3">${targets.map((s) => got.has(s.inatId)
        ? `<a class="cc" href="#ficha/${esc(s.id)}" style="--rc:${rarity(s).color}"><div class="ph" style="background-image:url('${esc(s.photoM)}')"><span class="ok">${I.check}</span></div><div class="t"><b>${esc(s.common || s.sci)}</b><span style="font-size:11px;font-weight:800;color:var(--ink2)">${stars(rarity(s))}</span></div></a>`
        : `<a class="cc lock" href="#ficha/${esc(s.id)}"><div class="ph" style="background-image:url('${esc(s.photo)}')"><span class="lk">❓</span></div><div class="t"><b style="color:var(--muted)">${esc(s.common || s.sci)}</b><span class="muted" style="font-size:11px;font-weight:700">a ${fmtDist(s.dist)}</span></div></a>`).join('')}</div>`}`
    : (col.length ? groups.map(([st, title, color]) => { const items = by(st); return items.length ? `<section style="margin-bottom:16px"><div style="display:flex;align-items:center;gap:8px"><span class="dot" style="background:${color}"></span><b>${title}</b><span class="muted">${items.length}</span></div>${items.map((o) => `<div class="sp">${thumb(o.userPhoto || o.photo, 'sm')}<div class="info"><span style="font-weight:600">${esc(o.common || o.sci || 'Sin identificar')}</span><span class="sci">${esc(o.sci)}</span><span class="muted" style="font-size:12px">${esc(o.date)}${o.conf != null ? ` · ${o.conf} % IA` : ''} · ${o.kind === 'nuevo' ? 'nuevo registro' : 'captura'}${o.pendingSync ? ' · por verificar' : ''}${o.sim ? ' · DEMO' : ''}</span></div>${st === 'pendiente' ? `<button class="btn" style="height:36px;width:auto;font-size:13px;border-radius:999px" data-revalidate="${esc(o.uid)}">Validar</button>` : `<button class="x" aria-label="Eliminar" data-del="${esc(o.uid)}">${I.x}</button>`}</div>`).join('')}</section>` : ''; }).join('')
      : '<div class="state">Aún no tienes observaciones. Captura una especie desde el mapa.</div>')}</div>`;
}

/* ---------- mi herbario ---------- */
// Álbum de lo que has capturado e identificado, agrupado por familia › género › especie (taxonomía de iNaturalist).
// La familia y el género de cada especie se guardan en el teléfono (nx4.taxa) para que funcione sin conexión.
const taxa = ls.get('nx4.taxa', {});
let taxaBusy = false;
async function loadTaxa(ids) {
  const need = [...new Set(ids)].filter((id) => !taxa[id]);
  if (!need.length || taxaBusy || !navigator.onLine) return false;
  taxaBusy = true;
  let got = false;
  for (let i = 0; i < need.length; i += 30) {
    try {
      const res = await getJSON(`${INAT}/taxa/${need.slice(i, i + 30).join(',')}?locale=es`);
      for (const t of res.results) {
        const anc = t.ancestors || [];
        const fam = anc.find((a) => a.rank === 'family'), gen = t.rank === 'genus' ? t : anc.find((a) => a.rank === 'genus');
        taxa[t.id] = { f: fam?.name || '', fc: cap(fam?.preferred_common_name), g: gen?.name || t.name.split(' ')[0], gc: cap(gen?.preferred_common_name) };
        got = true;
      }
    } catch { /* se reintenta con conexión */ }
  }
  taxaBusy = false;
  if (got) ls.set('nx4.taxa', taxa);
  return got;
}
// Especies descubiertas: una por taxón, con cuántas veces la registraste y cuándo.
const recDay = (o) => String(o.when || o.date || '').slice(0, 10);
const herbRanged = () => (S.hbSort === 'fecha' && (S.hbFrom || S.hbTo));
// Registros con especie que entran en el herbario; con «Por fecha» se limitan al rango elegido.
function herbRecords() {
  const from = herbRanged() ? S.hbFrom : '', to = herbRanged() ? S.hbTo : '';
  return S.collection.filter((o) => o.taxonId && (!from || recDay(o) >= from) && (!to || recDay(o) <= to));
}
const recFam = (o) => taxa[o.taxonId]?.f || S.species.find((x) => x.inatId === o.taxonId)?.family || 'Sin clasificar';
const recGen = (o) => taxa[o.taxonId]?.g || String(o.sci || '').split(' ')[0] || 'Sin clasificar';
function herbSpecies() {
  const by = new Map();
  for (const o of herbRecords()) {
    const t = taxa[o.taxonId];
    const zone = S.species.find((x) => x.inatId === o.taxonId);
    const when = o.when || o.date || '';
    let e = by.get(o.taxonId);
    if (!e) {
      e = { id: o.taxonId, sci: o.sci, common: o.common, photo: o.photo || zone?.photo || '', user: o.userPhoto || '', obs: 0, nReg: 0, nCap: 0, last: '', first: when,
        f: t?.f || zone?.family || '', fc: t?.fc || '', g: t?.g || String(o.sci || '').split(' ')[0] };
      by.set(o.taxonId, e);
    }
    e.obs++;
    if (o.kind === 'nuevo') e.nReg++; else e.nCap++;
    if (when > e.last) { e.last = when; if (o.userPhoto) e.user = o.userPhoto; }
    if (when && when < e.first) e.first = when;
  }
  return [...by.values()];
}
const herbCover = (list) => { const x = list.find((e) => e.photo) || list[0]; return x ? (x.photo ? x.photo.replace('square', 'medium') : x.user) : ''; };
const herbDate = (v) => (v ? new Date(v.length > 10 ? v : `${v}T12:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' }) : '');
function herbGroups(list, key) {
  const m = new Map();
  for (const e of list) { const k = e[key] || 'Sin clasificar'; if (!m.has(k)) m.set(k, []); m.get(k).push(e); }
  return [...m.entries()].map(([name, items]) => ({ name, items, n: items.length, last: items.reduce((a, e) => (e.last > a ? e.last : a), ''), first: items.reduce((a, e) => (!a || (e.first && e.first < a) ? e.first : a), ''), common: items[0].fc }));
}
const HERB_SORTS = [['completos', 'Más completados'], ['recientes', 'Recientes'], ['fecha', 'Por fecha']];
function herbSort(list, mode, cnt) {
  return list.sort(mode === 'recientes' ? (a, b) => b.last.localeCompare(a.last) : mode === 'fecha' ? (a, b) => (a.first || '').localeCompare(b.first || '')
    : (a, b) => cnt(b) - cnt(a) || a.name.localeCompare(b.name));
}
const fmtDay = (d) => new Date(`${d}T12:00`).toLocaleDateString('es-CL', { day: 'numeric', month: 'short', year: 'numeric' });
const rangeText = () => (S.hbFrom && S.hbTo ? `del ${fmtDay(S.hbFrom)} al ${fmtDay(S.hbTo)}` : S.hbFrom ? `desde el ${fmtDay(S.hbFrom)}` : `hasta el ${fmtDay(S.hbTo)}`);
// Orden, rango de fechas (con «Por fecha») y exportar lo que se está viendo.
const herbChips = (cur) => `<div class="hb-sort">${HERB_SORTS.map(([id, l]) => `<button class="${cur === id ? 'on' : ''}" data-hbsort="${id}" aria-pressed="${cur === id}">${l}</button>`).join('')}</div>
  ${cur === 'fecha' ? `<div class="hb-range"><label>Desde<input type="date" id="hb-from" value="${esc(S.hbFrom || '')}" max="${esc(S.hbTo || today())}"></label><label>Hasta<input type="date" id="hb-to" value="${esc(S.hbTo || '')}" min="${esc(S.hbFrom || '')}" max="${today()}"></label>${S.hbFrom || S.hbTo ? '<button data-act="hb-range-clear" aria-label="Quitar el rango de fechas">' + I.x + '</button>' : ''}</div>` : ''}
  <div class="hb-tools"><span>${herbRanged() ? `Registros ${esc(rangeText())}` : 'Todos tus registros'}</span><button class="dl-mini" data-act="hb-export" aria-label="Exportar los registros de esta vista">${I.dl}<span>Exportar</span></button></div>`;
// Registros de la vista actual (nivel, rango, búsqueda), en el orden elegido.
function herbViewRecords() {
  const [fam, gen] = (route().arg || '').split('~');
  const q = fold(S.hbQ || '');
  const list = herbRecords().filter((o) => (!fam || recFam(o) === fam) && (!gen || recGen(o) === gen)
    && (!gen || !q || fold(`${o.common} ${o.sci}`).includes(q) || aliasHit({ inatId: o.taxonId, sci: o.sci }, S.hbQ)));
  const cnt = new Map();
  for (const o of list) cnt.set(o.taxonId, (cnt.get(o.taxonId) || 0) + 1);
  const sort = S.hbSort || 'completos';
  return list.sort(sort === 'fecha' ? (a, b) => (a.when || a.date || '').localeCompare(b.when || b.date || '')
    : sort === 'recientes' ? (a, b) => (b.when || b.date || '').localeCompare(a.when || a.date || '')
      : (a, b) => cnt.get(b.taxonId) - cnt.get(a.taxonId) || recFam(a).localeCompare(recFam(b)) || a.sci.localeCompare(b.sci));
}
function openHerbExport() {
  const list = herbViewRecords();
  const [fam, gen] = (route().arg || '').split('~');
  const where = gen ? `${fam} › ${gen}` : fam || 'Todo el herbario';
  const sortL = HERB_SORTS.find(([id]) => id === (S.hbSort || 'completos'))[1];
  S.hbExp = { list, name: `herbario-${(gen || fam || 'completo').toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${today()}`, title: `Mi Herbario · ${where}` };
  openModal(`<div class="top"><h2>Exportar registros</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="hb-exp-sum"><span><b>Vista</b>${esc(where)}</span><span><b>Orden</b>${esc(sortL)}</span><span><b>Fechas</b>${herbRanged() ? esc(rangeText()) : 'Todas'}</span>${S.hbQ && gen ? `<span><b>Búsqueda</b>«${esc(S.hbQ)}»</span>` : ''}<span><b>Registros</b>${nf(list.length)}</span></div>
    ${list.length ? `<div class="two"><button class="btn" data-hb-exp="csv">${I.dl}CSV (Excel)</button><button class="btn light" data-hb-exp="kml">${I.pin}KML (mapa)</button></div><button class="btn outline" data-hb-exp="a40">${I.book}Planilla A-40 (Excel)</button>` : '<p class="muted" style="margin:0">No hay registros con estos filtros.</p>'}`);
}
// Detalle de una especie del herbario: «Registros y capturas» de esa especie, con Filtrar y ordenar.
function renderHerbSpecies(famName, genName, e) {
  const el = $('#s-herbario'), back = `#herbario/${encodeURIComponent(`${famName}~${genName}`)}`;
  if (!e) { el.innerHTML = `<div class="state">Ya no tienes registros de esta especie. <a href="${back}">Volver a ${esc(genName)}</a></div>`; return; }
  const tm = (o) => o.when || o.date || '';
  const recs = herbRecords().filter((o) => o.taxonId === e.id).sort((a, b) => tm(b).localeCompare(tm(a)));
  // Al entrar a otra especie: filtros por defecto, sin selección.
  if (S.hbTabFor !== e.id) { S.hbTabFor = e.id; (S.ff ||= {}).herb = ffDef(); S.misSel?.clear(); S.selMode = false; }
  const { rows } = ffFilter('herb', recs);
  const sel = S.misSel || (S.misSel = new Set());
  for (const u of [...sel]) if (!rows.some((o) => o.uid === u)) sel.delete(u);
  const nReg = recs.filter((o) => o.kind === 'nuevo').length, nCap = recs.length - nReg;
  const hbTop = S.hbKeepTop || 0;
  el.innerHTML = `<header class="hb-hero" style="background-image:url('${esc((e.photo || '').replace('square', 'medium') || e.user)}')"><a class="fab round back" href="${back}" aria-label="Volver a ${esc(genName)}">${I.back}</a><div><h1>${esc(e.common || e.sci)}</h1><span>${e.common ? `<i>${esc(e.sci)}</i> · ` : ''}${esc(famName)}</span></div></header>
    <div class="hb-body hb-recs">
      <div class="hb-rec-top"><span>${herbRanged() ? `Registros ${esc(rangeText())}` : 'Todos tus registros de esta especie'}</span><a class="dl-mini" href="#ficha/${e.id}">${I.book}<span>Ver ficha</span></a></div>
      <div class="hb-rc-h"><b>Registros y capturas</b><span>${nf(nReg)} registro${nReg === 1 ? '' : 's'} · ${nf(nCap)} captura${nCap === 1 ? '' : 's'}</span></div>
      ${ffHtml('herb', recs, rows.length)}${recToolsHtml(rows, sel)}
      <div class="flow mr">${rows.length ? recItemsHtml(rows, sel, true) : `<div class="state">${recs.length ? 'No hay elementos con estos filtros.' : 'No tienes registros ni capturas de esta especie.'}</div>`}
      ${S.selMode ? recBar(sel.size, true) : ''}</div></div>`;
  // Al seleccionar o cambiar la vista se mantiene la posición; al entrar a otra especie, arriba.
  const key = `hb|${e.id}`;
  el.scrollTop = el.dataset.vk === key ? hbTop : 0;
  el.dataset.vk = key;
}
function renderHerbario(arg) {
  const el = $('#s-herbario');
  const list = herbSpecies();
  // Completa familia y género de lo nuevo y vuelve a dibujar cuando llegan.
  loadTaxa(list.map((e) => e.id)).then((got) => { if (got && route().name === 'herbario') renderHerbario(route().arg); });
  const sort = S.hbSort || 'completos';
  const [famName, genName] = arg ? arg.split('~') : [];
  const fams = herbGroups(list, 'f');
  S.hbKeepTop = el.scrollTop;
  el.scrollTop = 0;
  if (!famName) {
    herbSort(fams, sort === 'completos' ? 'completos' : sort, (g) => g.n);
    el.innerHTML = `<header class="hb-top"><div class="hb-title">${I.book}<h1>Mi Herbario</h1></div><p>Explora las familias que has descubierto y revisa tus especies registradas.</p>
      ${list.length ? `<div class="hb-stats"><span><b>${nf(fams.length)}</b> familia${fams.length === 1 ? '' : 's'}</span><span><b>${nf(herbGroups(list, 'g').length)}</b> géneros</span><span><b>${nf(list.length)}</b> especie${list.length === 1 ? '' : 's'}</span></div>` : ''}${S.collection.some((o) => o.taxonId) ? herbChips(sort) : ''}</header>
      <div class="hb-fams">${fams.map((g) => `<a class="hb-fam" href="#herbario/${encodeURIComponent(g.name)}"><div class="t"><b>${esc(g.name)}</b><span>${nf(g.n)} especie${g.n === 1 ? '' : 's'} descubierta${g.n === 1 ? '' : 's'}</span>${g.common ? `<i>${esc(g.common)}</i>` : ''}</div><div class="ph" style="background-image:url('${esc(herbCover(g.items))}')"></div><span class="chev">${I.right}</span></a>`).join('')}
      <div class="hb-tip">${I.leaf}<span>${list.length ? 'Registra nuevas especies para desbloquear más álbumes.' : herbRanged() ? 'No hay registros en este rango de fechas. Cambia o quita el rango.' : 'Tu herbario está vacío. Captura una planta en el mapa o identifica un nuevo registro para abrir tu primer álbum.'}</span></div></div>`;
    bindHerbRange(arg);
    return;
  }
  const famItems = list.filter((e) => (e.f || 'Sin clasificar') === famName);
  if (!famItems.length) { el.innerHTML = `<div class="state">${herbRanged() ? `No hay registros de ${esc(famName)} ${esc(rangeText())}. <button class="chip-btn" data-act="hb-range-clear">Quitar el rango</button>` : 'Este álbum ya no tiene especies.'} <a href="#herbario">Volver a Mi Herbario</a></div>`; return; }
  if (!genName) {
    const gens = herbSort(herbGroups(famItems, 'g'), sort, (g) => g.items.reduce((a, e) => a + e.obs, 0) + g.n * 100);
    el.innerHTML = `<header class="hb-hero" style="background-image:url('${esc(herbCover(famItems))}')"><a class="fab round back" href="#herbario" aria-label="Volver a Mi Herbario">${I.back}</a><div><h1>${esc(famName)}</h1><span>${famItems[0].fc ? `${esc(famItems[0].fc)} · ` : ''}Géneros descubiertos en esta familia.</span></div></header>
      <div class="hb-body"><div class="hb-card"><div class="hb-card-h"><span class="hb-pill">${I.flower}Géneros (${gens.length})</span><button class="hb-info" data-act="hb-info" aria-label="Qué es un género">i</button></div><p>Estos son los géneros que has registrado dentro de la familia ${esc(famName)}.</p></div>
      ${herbChips(sort)}
      <div class="hb-grid">${gens.map((g) => `<a class="hb-gen" href="#herbario/${encodeURIComponent(`${famName}~${g.name}`)}"><div class="ph" style="background-image:url('${esc(herbCover(g.items))}')"></div><div class="t"><span><b>${esc(g.name)}</b><small>${nf(g.n)} especie${g.n === 1 ? '' : 's'}</small></span>${I.right}</div></a>`).join('')}</div></div>`;
    bindHerbRange(arg);
    return;
  }
  let sp = famItems.filter((e) => (e.g || 'Sin clasificar') === genName);
  const spId = arg.split('~')[2];
  if (spId) { renderHerbSpecies(famName, genName, sp.find((e) => String(e.id) === spId)); return; }
  if (!sp.length) { el.innerHTML = `<div class="state">${herbRanged() ? `No hay registros de ${esc(genName)} ${esc(rangeText())}. <button class="chip-btn" data-act="hb-range-clear">Quitar el rango</button>` : 'Este álbum ya no tiene especies.'} <a href="#herbario/${encodeURIComponent(famName)}">Volver a ${esc(famName)}</a></div>`; return; }
  const q = fold(S.hbQ || '');
  const shown = sp.filter((e) => !q || fold(`${e.common} ${e.sci}`).includes(q) || aliasHit({ inatId: e.id, sci: e.sci }, S.hbQ));
  shown.sort(sort === 'recientes' ? (a, b) => b.last.localeCompare(a.last) : sort === 'fecha' ? (a, b) => (a.first || '').localeCompare(b.first || '') : (a, b) => b.obs - a.obs || a.sci.localeCompare(b.sci));
  el.innerHTML = `<header class="hb-hero" style="background-image:url('${esc(herbCover(sp))}')"><a class="fab round back" href="#herbario/${encodeURIComponent(famName)}" aria-label="Volver a ${esc(famName)}">${I.back}</a><div><h1>${esc(genName)}</h1><span>${nf(sp.length)} especie${sp.length === 1 ? '' : 's'} registrada${sp.length === 1 ? '' : 's'} en este género.</span></div></header>
    <div class="hb-body"><div class="hb-card"><div class="hb-card-h"><span class="hb-sp-ic">${I.leaf}</span><div style="flex:1;min-width:0"><b>Especies (${sp.length})</b><p>Listado de especies del género ${esc(genName)} que has registrado.</p></div><button class="hb-info" data-act="hb-search" aria-label="Buscar en este género">${I.search}</button></div>
      ${S.hbSearch ? `<div class="search">${I.search}<label for="hb-q" class="sr">Buscar especie en el género</label><input id="hb-q" type="search" placeholder="Nombre, científico o alias" value="${esc(S.hbQ || '')}" autocomplete="off"></div>` : ''}</div>
    ${herbChips(sort)}
    <div class="hb-list">${shown.map((e) => `<a class="hb-sp" href="#herbario/${encodeURIComponent(`${famName}~${genName}~${e.id}`)}" aria-label="Ver tus registros y capturas de ${esc(e.common || e.sci)}"><span class="ph" style="background-image:url('${esc(e.user || e.photo)}')"></span><span class="nm"><b>${esc(e.common || e.sci)}</b>${e.common ? `<i>${esc(e.sci)}</i>` : ''}</span><span class="meta">${e.nReg ? `<span>${I.book}${nf(e.nReg)} registro${e.nReg === 1 ? '' : 's'}</span>` : ''}${e.nCap ? `<span>${I.cam}${nf(e.nCap)} captura${e.nCap === 1 ? '' : 's'}</span>` : ''}</span>${I.right}</a>`).join('') || '<div class="state">Sin coincidencias.</div>'}</div></div>`;
  bindHerbRange(arg);
  const inp = $('#hb-q');
  if (inp) { inp.addEventListener('input', () => { S.hbQ = inp.value; const pos = inp.selectionStart; renderHerbario(arg); const n = $('#hb-q'); n.focus(); n.setSelectionRange(pos, pos); }); }
}

function bindHerbRange(arg) {
  const set = (k) => (e) => { S[k] = e.target.value || ''; if (S.hbFrom && S.hbTo && S.hbFrom > S.hbTo) [S.hbFrom, S.hbTo] = [S.hbTo, S.hbFrom]; renderHerbario(arg); };
  $('#hb-from')?.addEventListener('change', set('hbFrom'));
  $('#hb-to')?.addEventListener('change', set('hbTo'));
}

/* ---------- guía de uso ---------- */
// Recorrido interactivo sobre la app real: cada paso abre su pantalla, ilumina un elemento y explica para qué sirve.
// Lo iluminado se puede tocar («Pruébalo»); el resto queda tapado para no perderse.
const GUIDE = [
  { r: 'inicio', icon: 'leaf', t: 'Bienvenida a Nature Explorer', b: 'Descubre las plantas que te rodean con datos reales de GBIF e iNaturalist: encuéntralas en el mapa, captúralas, registra nuevas especies y arma tu propio herbario.', tip: 'Avanza con «Siguiente». Puedes salir cuando quieras con la X.' },
  { r: 'inicio', sel: '.kwrap', icon: 'leaf', t: 'Elige un reino', b: 'Flora es el reino disponible. Al tocar la tarjeta entras al mapa de plantas alrededor de tu ubicación. Fauna y Hongos llegarán pronto.' },
  { r: 'mapa', sel: '.km-step', icon: 'target', t: 'Radio de búsqueda', b: 'Define cuántos kilómetros a tu alrededor se buscan plantas (de 1 a 50). El círculo verde del mapa muestra esa zona.', tip: 'Pruébalo: toca + o − y mira cómo cambia el círculo.' },
  { r: 'mapa', sel: '.map-search', icon: 'search', t: 'Buscar una especie', b: 'Escribe el nombre común, el científico o un alias tuyo. Al elegir un resultado el mapa te lleva a su registro más cercano.', tip: 'Pruébalo: escribe las primeras letras de una planta.' },
  { r: 'mapa', sel: '.leaflet-marker-icon .pin', icon: 'flower', t: 'Plantas en el mapa', b: 'Cada pin con foto es una especie registrada cerca. El color del borde indica su rareza. Al tocarla verás su ficha y una línea roja desde tu avatar hasta ella.' },
  { r: 'mapa', sel: '.avatar-pin', icon: 'pin', t: 'Tu avatar', b: 'Muestra dónde estás. Con GPS real te sigue al caminar y el radar suena al acercarte a una planta. Mantén presionado un punto del mapa para llevar el avatar ahí.' },
  { r: 'mapa', sel: '.map-side', icon: 'filter', t: 'Herramientas del mapa', b: 'De arriba abajo: tu ubicación GPS, capa satelital o topográfica, guardar la zona para usarla sin conexión, centrar el avatar y DEMO, que simula plantas cerca para practicar.' },
  { r: 'mapa', sel: '#map-fabs', icon: 'cam', t: 'Capturar o registrar', b: 'Capturar: acércate a una planta del mapa y fotografíala para validarla y ganar XP. Nuevo Registro: para una planta que no aparece en el mapa.' },
  { r: 'mapa', sel: '#sheet', icon: 'book', t: 'Resumen del entorno', b: 'Cuántas especies hay en tu radio y cuántas son nativas, endémicas o amenazadas. «Ir al detalle» abre el listado completo.' },
  { r: 'especies', sel: '.head', icon: 'filter', t: 'Flora del entorno', b: 'El listado de especies de tu zona con buscador, filtros (nativas, endémicas, amenazadas), orden por nombre o cercanía y «Descargar lista» en Excel, CSV, PDF, KML o KMZ.' },
  { r: 'nuevo', sel: '.flow .two', icon: 'cam', t: 'Nuevo registro', b: 'Toma una foto o elígela de la galería. La ubicación se pone sola (GPS o la que trae la foto) y la ajustas en el mapa. Luego identifícala en el catálogo o deja «Identificar después».', tip: 'También puedes guardar la foto en la galería de tu teléfono.' },
  { r: 'nuevo', tab: 'mis', sel: '.nv-tabs', icon: 'ai', t: 'Mis Registros', b: 'Aquí quedan tus registros. Aquí están tus registros y capturas (los mismos de Mi Herbario). Con «Filtrar y ordenar» eliges qué mostrar y el orden; con «Seleccionar» los exportas o eliminas.' },
  { r: 'herbario', sel: '.hb-top', icon: 'book', t: 'Mi Herbario', b: 'Tu álbum se llena solo con lo que capturas e identificas: familias, luego géneros y luego especies. Ordénalo, filtra por rango de fechas y exporta.' },
  { r: 'herbario', sel: '#tabbar', icon: 'right', t: 'Barra de navegación', b: 'Cambia entre Mapa, Especies, Registrar, Mi Herbario y Colección. En «Más» están tu perfil y logros, Ajustes, tus alias, el mapa sin conexión y esta guía.' },
  { r: 'herbario', icon: 'check', t: '¡Listo para explorar!', b: 'Sal a buscar plantas, captúralas y completa tu herbario. Cada descubrimiento suma XP y desbloquea logros.', end: true }
];
let guide = null;
function guideStart() {
  closeModal();
  guide = { i: 0 };
  let el = $('#guide');
  if (!el) {
    el = document.createElement('div');
    el.id = 'guide'; el.className = 'guide';
    el.innerHTML = '<i class="g-sh" data-g="t"></i><i class="g-sh" data-g="l"></i><i class="g-sh" data-g="r"></i><i class="g-sh" data-g="b"></i><i class="g-ring"></i><div class="g-card" role="dialog" aria-modal="false" aria-live="polite"></div>';
    $('#phone').appendChild(el);
  }
  el.hidden = false;
  clearInterval(guideStart.t);
  guideStart.t = setInterval(guidePlace, 400);
  guideGo(0);
}
function guideGo(i) {
  if (!guide) return;
  guide.i = Math.max(0, Math.min(GUIDE.length - 1, i));
  const st = GUIDE[guide.i];
  if (st.tab) S.nvTab = st.tab;
  const moved = route().name !== st.r;
  if (moved) location.hash = `#${st.r}`;
  else if (st.r === 'nuevo') renderNuevo();
  if (st.tab && !moved) renderNuevo();
  if (moved && st.tab) setTimeout(() => { S.nvTab = st.tab; renderNuevo(); }, 60);
  const c = $('#guide .g-card');
  const n = GUIDE.length;
  c.innerHTML = `<div class="g-top"><span class="g-ic">${I[st.icon] || I.leaf}</span><span class="g-step">Paso ${guide.i + 1} de ${n}</span><button class="g-x" data-act="guide-close" aria-label="Salir de la guía">${I.x}</button></div>
    <div class="g-bar"><i style="width:${((guide.i + 1) / n) * 100}%"></i></div>
    <b class="g-t">${st.t}</b><p>${st.b}</p>${st.tip ? `<span class="g-tip">${I.star}${st.tip}</span>` : ''}
    <div class="g-btns">${guide.i ? '<button class="btn light" data-act="guide-prev">Anterior</button>' : '<button class="btn light" data-act="guide-close">Ahora no</button>'}${st.end ? '<button class="btn" data-act="guide-end">Empezar a explorar</button>' : '<button class="btn" data-act="guide-next">Siguiente</button>'}</div>`;
  sfx('pop');
  guide.wait = Date.now() + (moved ? 650 : 120);
  guidePlace();
  setTimeout(guidePlace, moved ? 700 : 150);
}
// Ubica el foco sobre el elemento del paso y la tarjeta arriba o abajo de él.
function guidePlace() {
  const el = $('#guide');
  if (!guide || !el || el.hidden) return;
  const st = GUIDE[guide.i];
  const ph = $('#phone').getBoundingClientRect();
  const scope = st.sel?.startsWith('#') ? document : $('.screen.active') || document;
  const tg = st.sel && Date.now() >= guide.wait ? [...scope.querySelectorAll(st.sel)].find((x) => { const r = x.getBoundingClientRect(); return r.width > 4 && r.height > 4 && r.bottom > ph.top && r.top < ph.bottom; }) : null;
  const W = ph.width, H = ph.height, pad = 6;
  let x = 0, y = 0, w = 0, h = 0;
  if (tg) {
    const r = tg.getBoundingClientRect();
    x = Math.max(4, r.left - ph.left - pad); y = Math.max(4, r.top - ph.top - pad);
    w = Math.min(W - 4, r.right - ph.left + pad) - x; h = Math.min(H - 4, r.bottom - ph.top + pad) - y;
  }
  const set = (k, css) => Object.assign(el.querySelector(`[data-g="${k}"]`).style, css);
  if (!tg) { set('t', { left: 0, top: 0, width: `${W}px`, height: `${H}px` }); ['l', 'r', 'b'].forEach((k) => set(k, { width: 0, height: 0 })); }
  else {
    set('t', { left: 0, top: 0, width: `${W}px`, height: `${y}px` });
    set('b', { left: 0, top: `${y + h}px`, width: `${W}px`, height: `${Math.max(0, H - y - h)}px` });
    set('l', { left: 0, top: `${y}px`, width: `${x}px`, height: `${h}px` });
    set('r', { left: `${x + w}px`, top: `${y}px`, width: `${Math.max(0, W - x - w)}px`, height: `${h}px` });
  }
  Object.assign(el.querySelector('.g-ring').style, tg ? { display: 'block', left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` } : { display: 'none' });
  const c = el.querySelector('.g-card');
  const ch = c.offsetHeight;
  let top;
  if (!tg) top = (H - ch) / 2;
  else if (y + h / 2 < H / 2) top = Math.min(y + h + 12, H - ch - 10);
  else top = Math.max(10, y - ch - 12);
  // Si el elemento es muy alto y no cabe la tarjeta, va al pie sobre él.
  if (tg && top + ch > H - 4) top = H - ch - 10;
  c.style.top = `${Math.max(10, top)}px`;
}
function guideClose(done) {
  clearInterval(guideStart.t);
  const el = $('#guide');
  if (el) el.hidden = true;
  guide = null;
  if (done || !settings.guideSeen) { settings.guideSeen = true; saveSettings(); }
  $('#k-guide')?.classList.add('seen');
  if (done) { location.hash = '#mapa'; toast('¡A explorar! Vuelve a la guía cuando quieras desde Más.'); }
}
document.addEventListener('keydown', (e) => {
  if (!guide) return;
  if (e.key === 'Escape') guideClose(false);
  if (e.key === 'ArrowRight') guideGo(guide.i + 1);
  if (e.key === 'ArrowLeft') guideGo(guide.i - 1);
});
window.addEventListener('resize', () => guidePlace());

/* ---------- ajustes ---------- */
function openSettings() {
  openModal(`<div class="top"><h2>Ajustes</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="field"><span style="font-weight:600">Ubicación</span>
      <div class="two"><button class="fmt ${settings.demo ? 'on' : ''}" data-act="use-demo"><b>Prueba</b><span class="muted" style="font-size:12px">${esc(DEMO.label)}</span></button><button class="fmt ${!settings.demo ? 'on' : ''}" data-act="use-gps"><b>GPS real</b><span class="muted" style="font-size:12px">Ubicación del dispositivo</span></button></div>
      <span class="muted" style="font-size:12px">También puedes mover el mapa y tocar el botón de alfiler para explorar cualquier lugar.</span></div>
    <label class="mini" style="cursor:pointer"><input type="checkbox" id="snd" ${settings.sound !== false ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--g900)"><span class="info"><b style="font-size:15px">Sonidos y vibración</b><span class="muted" style="font-size:13px">Radar de cercanía, capturas, XP y logros</span></span></label>
    <button class="btn light" data-act="profile"><span class="btn-av">${avHtml()}</span> Cambiar avatar y ver logros</button>
    <div class="field"><label for="rec-n">Especies recientes en Nuevo registro</label><select id="rec-n">${Array.from({ length: RECENT_MAX - RECENT_MIN + 1 }, (_, i) => RECENT_MIN + i).map((k) => `<option value="${k}" ${recentN() === k ? 'selected' : ''}>${k} especies</option>`).join('')}</select><span class="muted" style="font-size:12px">Accesos rápidos para elegir la especie sin buscarla (mínimo ${RECENT_MIN}, máximo ${RECENT_MAX}).</span></div>
    <div class="field"><label for="cap-m">Qué tan cerca debes estar para capturar</label><select id="cap-m">${[20, 50, 100, 250].map((m) => `<option value="${m}" ${settings.capture === m ? 'selected' : ''}>${m} m</option>`).join('')}</select></div>
    <div class="field"><label for="appr-m">Desde qué distancia se enciende el aro de proximidad</label><select id="appr-m">${[100, 250, 500, 1000].map((m) => `<option value="${m}" ${settings.approach === m ? 'selected' : ''}>${fmtDist(m)}</option>`).join('')}</select><span class="muted" style="font-size:12px">El aro se ilumina al acercarte y se completa en la distancia de captura (si eliges menos del doble de esa distancia, se usa el doble).</span></div>
    <div class="field"><label for="tok">Token de API de iNaturalist (opcional)</label><input id="tok" type="password" autocomplete="off" value="${esc(settings.token)}" placeholder="Activa la identificación visual con IA">
      <span class="muted" style="font-size:12px;line-height:1.5">Obténlo con tu cuenta en <a href="https://www.inaturalist.org/users/api_token" target="_blank" rel="noopener">inaturalist.org/users/api_token</a>. Dura 24 h y solo se guarda en este navegador.</span></div>
    <button class="btn settings-save" data-act="settings-save">${I.check}Guardar ajustes</button>`);
}

/* ---------- modal ---------- */
function openModal(html) { const m = $('#modal'); m.innerHTML = `<div class="dialog" role="dialog" aria-modal="true">${html}</div>`; m.hidden = false; }
function closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }

/* ---------- router ---------- */
function route() { const [name, arg] = location.hash.slice(1).split('/'); return { name: name || 'inicio', arg: arg && decodeURIComponent(arg) }; }
/* ---------- uso sin conexión: zona guardada ---------- */
// «Guardar zona» descarga el mapa del radio elegido (teselas), las especies, sus registros y fotos.
// Sin señal, la app usa esa zona: el GPS del teléfono sigue entregando coordenadas aunque no haya datos,
// así que las capturas y los nuevos registros se ubican sobre el mapa guardado y se verifican al volver la conexión.
const TILE_URLS = {
  sat: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
  lbl: 'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
  topo: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}'
};
const MAX_TILES = 2600;
const loadZone = () => ls.get('nx4.zone', null);
const offlineTaxon = (sp) => ({ id: sp.inatId, name: sp.sci, preferred_common_name: sp.common, default_photo: { square_url: sp.photo, medium_url: sp.photoM }, is_active: true, rank: 'species' });
const zoneCovers = (z, center, km) => !!z && dist(center, z.area) + km * 1000 <= z.radius * 1000 + 50;
function tileXY(lat, lng, z) {
  const n = 2 ** z, r = (lat * Math.PI) / 180;
  return { x: Math.floor(((lng + 180) / 360) * n), y: Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n) };
}
// Teselas que cubren el círculo del radio, desde zoom 10 hasta el mayor que quepa en MAX_TILES.
function zoneTiles(area, km, layer) {
  const dLat = km / 110.574, dLng = km / (111.32 * Math.cos((area.lat * Math.PI) / 180));
  const range = (z) => { const a = tileXY(area.lat + dLat, area.lng - dLng, z), b = tileXY(area.lat - dLat, area.lng + dLng, z); return { a, b, n: (b.x - a.x + 1) * (b.y - a.y + 1) }; };
  let zMax = 17;
  const total = (zm) => { let t = 0; for (let z = 10; z <= zm; z++) t += range(z).n * (layer === 'sat' && z <= 14 ? 2 : 1); return t; };
  while (zMax > 12 && total(zMax) > MAX_TILES) zMax--;
  const urls = [];
  for (let z = 10; z <= zMax; z++) {
    const { a, b } = range(z);
    for (let x = a.x; x <= b.x; x++) for (let y = a.y; y <= b.y; y++) {
      const fill = (t) => t.replace('{z}', z).replace('{y}', y).replace('{x}', x);
      urls.push(fill(TILE_URLS[layer === 'topo' ? 'topo' : 'sat']));
      if (layer !== 'topo' && z <= 14) urls.push(fill(TILE_URLS.lbl));
    }
  }
  return { urls, zMax };
}
async function fetchInto(cacheName, list, job) {
  const cache = await caches.open(cacheName);
  let i = 0;
  const worker = async () => {
    while (i < list.length && !job.cancel) {
      const url = list[i++];
      try {
        if (!(await cache.match(url))) {
          const res = await fetch(url, { mode: 'cors' });
          if (res.ok && res.type !== 'opaque') { await cache.put(url, res.clone()); job.bytes += Number(res.headers.get('content-length')) || 15000; }
        }
      } catch { job.failed++; }
      job.done++;
      if (job.done % 20 === 0 || job.done === job.total) renderZoneJob();
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
}
function zonePlan() {
  const layer = settings.layer === 'topo' ? 'topo' : 'sat';
  const { urls, zMax } = zoneTiles(S.area, S.radius, layer);
  const photos = [...new Set(S.species.flatMap((s, i) => [s.photo, i < 150 ? s.photoM : null]).filter(Boolean))];
  // Estimación: ~16 KB por parte del mapa, ~6 KB por miniatura y ~75 KB por foto mediana.
  const medium = photos.filter((u) => /medium/.test(u)).length;
  return { layer, tiles: urls, zMax, photos, mb: Math.round((urls.length * 16000 + (photos.length - medium) * 6000 + medium * 75000) / 1e5) / 10 };
}
async function downloadZone() {
  if (!navigator.onLine) { toast('Necesitas conexión para guardar la zona.'); return; }
  if (S.loading || !S.species.length || S.offline) { toast('Espera a que carguen las especies de la zona.'); return; }
  if (!('caches' in window)) { toast('Este navegador no permite guardar mapas.'); return; }
  const plan = zonePlan();
  const job = (S.zoneJob = { done: 0, total: plan.tiles.length + plan.photos.length + 1, failed: 0, bytes: 0, cancel: false, step: 'Preparando especies…' });
  renderZoneJob();
  try { await navigator.storage?.persist?.(); } catch { /* opcional */ }
  await familiesFor(S.species);
  job.done++; job.step = 'Descargando el mapa…'; renderZoneJob();
  await fetchInto('nx4-tiles', plan.tiles, job);
  job.step = 'Descargando fotos…'; renderZoneJob();
  await fetchInto('nx4-img', plan.photos, job);
  if (job.cancel) { S.zoneJob = null; toast('Descarga cancelada.'); openOfflineModal(); return; }
  const snap = {
    v: 1, at: new Date().toISOString(), area: { ...S.area }, radius: S.radius, label: S.posLabel, layer: plan.layer, zMax: plan.zMax,
    tiles: plan.tiles.length, photos: plan.photos.length, mb: Math.round(job.bytes / 1e5) / 10,
    counts: S.counts, inatTotal: S.inatTotal, gbifSpecies: S.gbifSpecies,
    species: S.species.map((s) => ({ id: s.id, inatId: s.inatId, sci: s.sci, common: s.common, family: s.family, photo: s.photo, photoM: s.photoM, attr: s.attr, inatCount: s.inatCount, gbifCount: s.gbifCount, gbifKey: s.gbifKey, native: s.native, endemic: s.endemic, threatened: s.threatened, status: s.status, gbifOnly: s.gbifOnly })),
    points: S.points.filter((p) => p.sp).map((p) => ({ src: p.src, lat: p.lat, lng: p.lng, k: p.k, url: p.url, spId: p.sp.id }))
  };
  ls.set('nx4.zone', snap);
  S.zoneJob = null;
  if (!loadZone()) { toast('No hubo espacio para guardar los datos de la zona.'); return; }
  sfx('badge');
  toast(`Zona guardada: ${S.radius} km · ${nf(snap.species.length)} especies · ${snap.mb} MB`);
  renderOfflineBadge();
  openOfflineModal();
}
async function deleteZone() {
  ls.set('nx4.zone', null);
  try { localStorage.removeItem('nx4.zone'); } catch { /* sin almacenamiento */ }
  try { await caches.delete('nx4-tiles'); await caches.delete('nx4-img'); } catch { /* opcional */ }
  toast('Zona sin conexión borrada.');
  renderOfflineBadge();
  openOfflineModal();
}
// Sin señal: rearma especies y registros desde la zona guardada, con distancias a tu posición actual.
function restoreFromZone() {
  const z = loadZone();
  if (!z) return false;
  const all = !zoneCovers(z, S.area, S.radius) ? false : true;
  const byId = new Map(z.species.map((s) => [s.id, Object.assign({}, s, { dist: null, at: null })]));
  const R = S.radius * 1000;
  const points = z.points.map((p) => Object.assign({}, p, { sp: byId.get(p.spId) })).filter((p) => p.sp && dist(S.area, p) <= R);
  let nearest = null;
  for (const p of points) {
    const d = dist(S.pos, p);
    if (p.sp.dist == null || d < p.sp.dist) { p.sp.dist = d; p.sp.at = { lat: p.lat, lng: p.lng }; }
    if (!nearest || d < nearest.d) nearest = { d, sp: p.sp, lat: p.lat, lng: p.lng };
  }
  const inRange = new Set(points.map((p) => p.sp));
  S.species = [...byId.values()].filter((s) => all || inRange.has(s)).sort((a, b) => (a.dist ?? 1e12) - (b.dist ?? 1e12));
  S.points = points;
  S.nearest = nearest;
  S.counts = { total: S.species.length, native: S.species.filter((s) => s.native).length, endemic: S.species.filter((s) => s.endemic).length, threatened: S.species.filter((s) => s.threatened).length };
  S.inatTotal = z.inatTotal; S.gbifSpecies = z.gbifSpecies;
  S.offline = true;
  S.error = null;
  return true;
}
// Al volver la señal: verifica con iNaturalist y GBIF lo que se clasificó sin conexión.
async function syncPending() {
  const pend = S.collection.filter((o) => o.pendingSync && o.taxonId);
  if (!pend.length || !navigator.onLine) return;
  let changed = 0;
  for (const o of pend) {
    try {
      const r = await classify({ id: o.taxonId, name: o.sci }, o.lat, o.lng);
      if (r.offline) continue;
      if (o.status !== 'pendiente' && r.status !== o.status) changed++;
      if (o.status !== 'pendiente') o.status = r.status;
      o.pendingSync = false;
    } catch { /* se reintenta en la próxima conexión */ }
  }
  saveCollection();
  const done = pend.filter((o) => !o.pendingSync).length;
  if (done) toast(`Se verificaron ${done} observación${done === 1 ? '' : 'es'} hecha${done === 1 ? '' : 's'} sin conexión${changed ? ` · ${changed} cambió de resultado` : ''}.`);
  if (route().name === 'coleccion') renderColeccion();
}
function renderOfflineBadge() {
  const b = $('#btn-offline');
  if (!b) return;
  const z = loadZone();
  b.classList.toggle('saved', zoneCovers(z, S.area, S.radius));
  b.setAttribute('aria-label', z ? 'Mapa sin conexión: zona guardada' : 'Guardar esta zona para usarla sin conexión');
  document.body.classList.toggle('is-offline', !navigator.onLine);
}
function renderZoneJob() {
  const j = S.zoneJob;
  const box = $('#zone-job');
  if (!j || !box) return;
  const pct = Math.round((j.done / Math.max(1, j.total)) * 100);
  box.innerHTML = `<b>${esc(j.step)}</b><span class="xpbar" style="height:10px"><i style="width:${pct}%"></i></span><span class="muted" style="font-size:12px">${pct}% · ${nf(j.done)} de ${nf(j.total)} archivos${j.failed ? ` · ${nf(j.failed)} sin descargar` : ''}</span><button class="btn light" data-act="zone-cancel" style="height:40px;font-size:13px">Cancelar</button>`;
}
function openOfflineModal() {
  const z = loadZone();
  const covers = zoneCovers(z, S.area, S.radius);
  const plan = S.species.length && !S.offline ? zonePlan() : null;
  const pend = S.collection.filter((o) => o.pendingSync).length;
  const when = z ? new Date(z.at).toLocaleString('es-CL', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  openModal(`<div class="top"><h2>Mapa sin conexión</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <div class="off-state ${navigator.onLine ? 'on' : 'off'}"><i></i>${navigator.onLine ? 'Con conexión' : 'Sin conexión · usando la zona guardada'}</div>
    <p class="muted" style="margin:0;font-size:13px;line-height:1.5">Guarda el mapa del radio elegido antes de salir a terreno. En cerros y montañas sin señal, el GPS del teléfono sigue funcionando: la app ubica tus capturas y registros sobre el mapa guardado y los verifica con iNaturalist y GBIF cuando vuelva la conexión.</p>
    ${z ? `<div class="zone-card"><b>Zona guardada</b><span>${esc(z.label || '')} · radio ${z.radius} km</span><span>${nf(z.species.length)} especies · ${nf(z.points.length)} registros · ${nf(z.tiles)} partes del mapa (hasta zoom ${z.zMax}) · ${z.mb} MB</span><span class="muted">Guardada el ${esc(when)}${covers ? ' · cubre tu radio actual' : ' · no cubre tu radio actual'}</span>
      <div class="two"><button class="btn light" data-act="zone-goto" style="height:40px;font-size:13px">Ver en el mapa</button><button class="btn light" data-act="zone-delete" style="height:40px;font-size:13px">Borrar</button></div></div>` : ''}
    <div id="zone-job" class="zone-job"></div>
    ${S.zoneJob ? '' : navigator.onLine && plan ? `<button class="btn" data-act="zone-save">${I.dl}${z ? 'Reemplazar por' : 'Guardar'} esta zona · ${S.radius} km (≈ ${plan.mb} MB)</button>
      <span class="muted" style="font-size:12px;text-align:center">Incluye ${nf(S.species.length)} especies, sus registros, ${nf(plan.photos.length)} fotos y el mapa ${plan.layer === 'topo' ? 'topográfico' : 'satelital'} hasta zoom ${plan.zMax}.</span>`
      : navigator.onLine ? '<span class="muted" style="font-size:13px">Espera a que carguen las especies para guardar la zona.</span>' : ''}
    ${pend ? `<div class="note">${nf(pend)} observación${pend === 1 ? '' : 'es'} hecha${pend === 1 ? '' : 's'} sin conexión por verificar.${navigator.onLine ? ' <button class="chip-btn" data-act="zone-sync">Verificar ahora</button>' : ' Se verificarán al volver la señal.'}</div>` : ''}`);
  renderZoneJob();
}
window.addEventListener('online', () => {
  renderOfflineBadge(); renderRadii();
  toast('Conexión recuperada.');
  if (S.offline) { cache.clear(); loadArea(); }
  syncPending();
});
window.addEventListener('offline', () => {
  renderOfflineBadge(); renderRadii();
  toast(loadZone() ? 'Sin conexión · usando la zona guardada.' : 'Sin conexión. Guarda una zona para usar el mapa sin señal.');
});
// Actualizaciones: se buscan al abrir la app, al volver a ella y cada 30 min. Cuando llega una versión nueva,
// la app se recarga sola; si estás a mitad de un registro, aparece «Actualizar» para hacerlo cuando quieras.
const appBusy = () => !!camStream || !!S.zoneJob || !$('#modal').hidden
  || (S.nuevo && !S.nuevo.saved && (S.nuevo.edit || S.nuevo.photos?.length))
  || (S.capture && ['camara', 'ia', 'resultado'].includes(S.capture.step));
function showUpdateBar() {
  if ($('#upd-bar')) return;
  const b = document.createElement('div');
  b.id = 'upd-bar'; b.className = 'upd-bar'; b.setAttribute('role', 'status');
  b.innerHTML = `<span>Hay una versión nueva de la app</span><button data-act="app-reload">Actualizar</button>`;
  $('#phone').appendChild(b);
}
if ('serviceWorker' in navigator) {
  const hadCtl = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadCtl || reloading) return;
    if (appBusy()) { showUpdateBar(); return; }
    reloading = true;
    location.reload();
  });
  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    const check = () => { if (navigator.onLine) reg.update().catch(() => {}); };
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60 * 1000);
  }).catch(() => {});
}

/* ---------- barra inferior configurable ---------- */
const TAB_NAMES = { mapa: 'Mapa', especies: 'Especies', nuevo: 'Registrar', herbario: 'Mi Herbario' };
function applyTabs() {
  let n = 0;
  document.querySelectorAll('#tabbar [data-tab]').forEach((el) => {
    const k = el.dataset.tab;
    const on = !(k in TAB_NAMES) || settings.tabs[k] !== false;
    el.hidden = !on;
    if (on) n++;
  });
  $('#tabbar').style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
  $('#phone').classList.toggle('tabs-off', !!settings.tabsHidden);
  const full = ['inicio', 'captura'].includes(route().name);
  $('#tabs-show').hidden = full || !settings.tabsHidden;
  if (map) setTimeout(() => { map.invalidateSize(); placeFloating(); }, 60);
}
function setTabsHidden(hidden) {
  settings.tabsHidden = hidden;
  saveSettings();
  applyTabs();
  sfx('pop');
  if (hidden) toast('Barra oculta. Toca «Menú» abajo para mostrarla.');
}
function openTabsConfig() {
  openModal(`<div class="top"><h2>Barra inferior</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <p class="muted" style="margin:0;font-size:13px">Elige qué opciones quieres ver. «Más» siempre aparece para que puedas volver a cambiarlo.</p>
    <div class="menu">${Object.entries(TAB_NAMES).map(([k, l]) => `<label style="cursor:pointer"><span>${l}</span><input type="checkbox" data-tabopt="${k}" ${settings.tabs[k] !== false ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--g900)"></label>`).join('')}
      <label style="cursor:pointer"><span>Ocultar toda la barra</span><input type="checkbox" data-tabopt="__all" ${settings.tabsHidden ? 'checked' : ''} style="width:22px;height:22px;accent-color:var(--g900)"></label></div>`);
}
/* ---------- buscador de especies sobre el mapa ---------- */
function hideMapSearch() { const r = $('#mq-res'); if (r) { r.hidden = true; r.innerHTML = ''; } }
// Autocompletado: desde la primera letra muestra las especies cuyo nombre (común o científico)
// tiene alguna palabra que empieza con lo escrito, ordenadas alfabéticamente.
const fold = (t) => String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
function prefixAt(name, q) {
  // Devuelve la posición donde una palabra del nombre empieza con q, o -1.
  const f = fold(name);
  if (f.startsWith(q)) return 0;
  const m = f.search(new RegExp(`[\\s\\-(]${q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  return m < 0 ? -1 : m + 1;
}
function markPrefix(name, at, len) {
  if (at < 0) return esc(name);
  return `${esc(name.slice(0, at))}<mark>${esc(name.slice(at, at + len))}</mark>${esc(name.slice(at + len))}`;
}
/* ---------- alias de especies ---------- */
// Compara sin mayúsculas, tildes, espacios ni signos: «BambúAS» = «bambu as».
const squash = (t) => fold(t).replace(/[^a-z0-9]/g, '');
function aliasEntry(sp) {
  if (!sp) return null;
  const id = sp.inatId ?? (sp.sci == null ? sp.id : null), k = key2(sp.sci ?? sp.name);
  return aliases.find((a) => (id && a.inatId === id) || (k && a.key === k)) || null;
}
const aliasesOf = (sp) => aliasEntry(sp)?.names || [];
function aliasMatch(a, q) {
  const sq = squash(q);
  return !!sq && (squash(a).startsWith(sq) || prefixAt(a, fold(q)) >= 0);
}
const aliasHit = (sp, q) => aliasesOf(sp).find((a) => aliasMatch(a, q)) || null;
// Abreviaturas automáticas del nombre común: iniciales («bas») y primera palabra + iniciales («bambu as»).
function autoAbbr(name) {
  const w = fold(name).split(/[\s\-]+/).filter(Boolean);
  return w.length < 2 ? [] : [w.map((x) => x[0]).join(''), `${w[0]} ${w.slice(1).map((x) => x[0]).join('')}`];
}
function initialsHit(name, q) {
  const sq = squash(q);
  return sq.length >= 2 && autoAbbr(name).some((ab) => squash(ab) === sq || (sq.length >= 3 && squash(ab).startsWith(sq)));
}
function aliasSuggestions(common, sci) {
  const out = [];
  const w = String(common || '').trim().split(/[\s\-]+/).filter(Boolean);
  if (w.length >= 2) out.push(`${cap(w[0])} ${w.slice(1).map((x) => x[0].toUpperCase()).join('')}`, w.map((x) => x[0].toUpperCase()).join(''));
  const sn = String(sci || '').split(/\s+/);
  if (sn.length >= 2) out.push(`${sn[0][0]}. ${sn[1]}`);
  return [...new Set(out)];
}
const aliasChip = (a, ei, i) => `<span class="al-chip"><button class="al-name" data-al-edit="${ei}:${i}" aria-label="Editar el alias ${esc(a)}">★ ${esc(a)}</button><button class="al-x" data-al-del="${ei}:${i}" aria-label="Eliminar el alias ${esc(a)}">${I.x}</button></span>`;
function aliasRowHtml(sp) {
  const ei = aliases.indexOf(aliasEntry(sp));
  return (ei < 0 ? '' : aliases[ei].names.map((a, i) => aliasChip(a, ei, i)).join('')) + '<button class="al-add" data-act="al-add">+ Agregar alias</button>';
}
function refreshAliasViews() {
  const row = $('#al-row');
  if (row && S.ficha) row.innerHTML = aliasRowHtml(S.ficha.sp);
  const rrow = $('#rf-al-row');
  if (rrow && S.nuevo?.edit) rrow.innerHTML = rfAliasHtml(S.nuevo);
  if ($('#al-list')) renderAliasList();
  if ($('#s-especies').dataset.ok) renderEspecies();
}
function openAliasModal(sp, edit, from = 'ficha') {
  const e = edit ? aliases[edit.ei] : null;
  const base = e || { sci: sp.sci, common: cap(sp.common), photo: sp.photo };
  const have = (e || aliasEntry(sp))?.names || [];
  const sugs = aliasSuggestions(base.common, base.sci).filter((x) => !have.some((n) => squash(n) === squash(x)));
  S.aliasCtx = { sp, edit, from };
  openModal(`<div class="top"><h2>${edit ? 'Editar alias' : 'Agregar alias'}</h2><button class="x" data-act="al-cancel" aria-label="Cerrar">${I.x}</button></div>
    <div class="mini">${thumb(base.photo, 'sm')}<div class="info"><b style="font-size:15px">${esc(base.common || base.sci)}</b><span class="sci" style="font-size:13px;color:var(--ink2)">${esc(base.sci)}</span></div></div>
    <div class="field"><label for="al-in">Alias: cómo la recuerdas tú</label><input id="al-in" maxlength="30" autocomplete="off" placeholder="Ej.: bambú AS" value="${edit ? esc(e.names[edit.i]) : ''}"></div>
    ${sugs.length ? `<div class="al-sugs"><span class="muted" style="font-size:12px;font-weight:700">Sugerencias · toca para usarla</span><div>${sugs.map((x) => `<button class="chip-btn" data-al-sug="${esc(x)}">${esc(x)}</button>`).join('')}</div></div>` : ''}
    <p class="muted" style="margin:0;font-size:13px;line-height:1.45">Escríbelo en el buscador del mapa, en Especies o en Nuevo registro y esta especie aparece primero. Se guarda solo en este teléfono.</p>
    <div class="two"><button class="btn light" data-act="al-cancel">Cancelar</button><button class="btn" data-act="al-save">${I.check}Guardar</button></div>`);
  const inp = $('#al-in');
  inp.focus();
  inp.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') saveAliasModal(); });
}
function closeAliasModal() {
  const c = S.aliasCtx;
  S.aliasCtx = null;
  if (c?.from === 'list') openAliasList(); else closeModal();
}
function saveAliasModal() {
  const c = S.aliasCtx;
  if (!c) return;
  const v = $('#al-in').value.trim().replace(/\s+/g, ' ');
  if (!squash(v)) { toast('Escribe un alias.'); return; }
  let e;
  if (c.edit) {
    e = aliases[c.edit.ei];
    if (e.names.some((n, i) => i !== c.edit.i && squash(n) === squash(v))) { toast('Esta especie ya tiene ese alias.'); return; }
    e.names[c.edit.i] = v;
  } else {
    e = aliasEntry(c.sp);
    if (!e) { e = { inatId: c.sp.inatId ?? null, key: key2(c.sp.sci), sci: c.sp.sci, common: cap(c.sp.common), photo: c.sp.photo || '', spId: c.sp.id, names: [] }; aliases.push(e); }
    if (e.names.some((n) => squash(n) === squash(v))) { toast('Esta especie ya tiene ese alias.'); return; }
    e.names.push(v);
    Object.assign(e, { inatId: e.inatId ?? c.sp.inatId ?? null, common: e.common || cap(c.sp.common), photo: e.photo || c.sp.photo || '' });
  }
  // Un mismo alias en dos especies se permite: la búsqueda muestra ambas.
  const other = aliases.find((o) => o !== e && o.names.some((n) => squash(n) === squash(v)));
  saveAliases();
  sfx('pop');
  toast(other ? `Guardado. «${v}» también es de ${other.common || other.sci}: verás ambas.` : `Alias «${v}» guardado`);
  closeAliasModal();
  refreshAliasViews();
}
function deleteAlias(ei, i) {
  const e = aliases[ei];
  if (!e?.names[i]) return;
  const [gone] = e.names.splice(i, 1);
  if (!e.names.length) aliases.splice(ei, 1);
  saveAliases();
  sfx('pop');
  toast(`Alias «${gone}» eliminado`);
  refreshAliasViews();
}
// Más › Mis alias: ver, editar, eliminar, exportar e importar.
function openAliasList() {
  openModal(`<div class="top"><h2>Mis alias</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div>
    <p class="muted" style="margin:0;font-size:13px;line-height:1.45">Apodos tuyos para encontrar especies más rápido en los buscadores. Toca un alias para editarlo; se agregan desde la ficha de cada especie.</p>
    ${aliases.length > 5 ? `<div class="search">${I.search}<label for="al-q" class="sr">Buscar en tus alias</label><input id="al-q" type="search" placeholder="Buscar alias o especie" autocomplete="off"></div>` : ''}
    <div id="al-list" class="al-list"></div>
    <div class="two"><button class="btn light" data-act="al-export" ${aliases.length ? '' : 'disabled'}>${I.dl}Exportar</button><label class="btn light">${I.up}Importar<input type="file" accept=".json,application/json" class="sr" data-al-import="1"></label></div>`);
  $('#al-q')?.addEventListener('input', renderAliasList);
  renderAliasList();
}
function renderAliasList() {
  const box = $('#al-list');
  if (!box) return;
  const q = fold($('#al-q')?.value.trim());
  const rows = aliases.map((e, ei) => ({ e, ei }))
    .filter(({ e }) => !q || [e.common, e.sci, ...e.names].some((x) => fold(x).includes(q)))
    .sort((a, b) => fold(a.e.names[0]).localeCompare(fold(b.e.names[0]), 'es'));
  box.innerHTML = !aliases.length ? '<div class="al-empty">Aún no tienes alias. Abre la ficha de una especie y toca «+ Agregar alias».</div>'
    : !rows.length ? '<div class="al-empty">Sin coincidencias.</div>'
      : rows.map(({ e, ei }) => `<div class="al-item">${thumb(e.photo, 'sm')}<div class="info"><button class="al-open" data-al-open="${esc(e.inatId || e.spId)}" aria-label="Abrir la ficha de ${esc(e.common || e.sci)}"><b>${esc(e.common || e.sci)}</b><span class="sci">${esc(e.sci)}</span></button><div class="al-row">${e.names.map((a, i) => aliasChip(a, ei, i)).join('')}</div></div></div>`).join('');
}
function exportAliases() {
  const n = aliases.reduce((t, e) => t + e.names.length, 0);
  const blob = new Blob([JSON.stringify({ app: 'nature-explorer-v4', tipo: 'alias', version: 1, fecha: new Date().toISOString(), alias: aliases }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `nature-explorer-alias-${today()}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast(`${nf(n)} alias exportados`);
}
async function importAliases(file) {
  try {
    const data = JSON.parse(await file.text());
    const list = Array.isArray(data) ? data : data?.alias;
    if (!Array.isArray(list)) throw new Error('formato');
    let added = 0;
    for (const x of list) {
      if (!x?.sci || !Array.isArray(x.names)) continue;
      const inatId = Number(x.inatId) || null;
      let e = aliasEntry({ inatId, sci: String(x.sci) });
      if (!e) {
        e = { inatId, key: key2(x.sci), sci: String(x.sci), common: String(x.common || ''), photo: /^https:\/\//.test(x.photo || '') ? x.photo : '', spId: String(x.spId || inatId || ''), names: [] };
        aliases.push(e);
      }
      for (const nm of x.names) {
        const v = String(nm).trim().replace(/\s+/g, ' ').slice(0, 30);
        if (squash(v) && !e.names.some((m) => squash(m) === squash(v))) { e.names.push(v); added++; }
      }
    }
    aliases = aliases.filter((e) => e.names.length);
    saveAliases();
    toast(added ? `Se importaron ${nf(added)} alias` : 'No había alias nuevos en el archivo.');
    openAliasList();
    refreshAliasViews();
  } catch {
    toast('El archivo no es una lista de alias válida.');
  }
}
function mapSearch() {
  const raw = $('#mq').value.trim();
  const q = fold(raw);
  const box = $('#mq-res');
  if (!q) { hideMapSearch(); return; }
  const hits = [];
  for (const s of S.species) {
    const label = s.common || s.sci;
    const ac = prefixAt(label, q);
    const as = prefixAt(s.sci, q);
    const al = aliasHit(s, raw);
    if (ac < 0 && as < 0 && !al && !initialsHit(label, raw)) continue;
    // Primero tus alias, luego los nombres y al final las coincidencias por iniciales.
    hits.push({ s, label, ac, as, al, tag: al || aliasesOf(s)[0], rank: al ? 0 : ac >= 0 || as >= 0 ? 1 : 2 });
  }
  hits.sort((a, b) => a.rank - b.rank || (settings.sort === 'dist' ? byDist : byName)(a.s, b.s));
  box.hidden = false;
  box.innerHTML = S.loading ? '<div class="mq-empty">Buscando especies…</div>'
    : hits.length ? `<div class="mq-count"><span>${nf(hits.length)} especie${hits.length === 1 ? '' : 's'}</span>${sortToggle('sm')}</div>`
      + hits.slice(0, 50).map(({ s, label, ac, as, tag }) => `<button data-mq="${esc(s.id)}">${thumb(s.photo, 'sm')}<span class="info"><b>${markPrefix(label, ac, q.length)}${tag ? ` <span class="al-tag">★ ${esc(tag)}</span>` : ''}</b><span class="sci">${label === s.sci ? '' : markPrefix(s.sci, as, q.length)}</span></span><span class="d">${fmtDist(s.dist)}</span></button>`).join('')
      + `<button class="mq-all" data-act="mq-all">Ver en el listado de Especies ${I.right}</button>`
      : `<div class="mq-empty">Ninguna especie ni alias empieza con «${esc(raw)}» en ${S.radius} km.</div>`;
  box.scrollTop = 0;
}
// Elegir un resultado lleva el mapa al registro más cercano de esa especie y abre su ficha de captura.
function goToSpecies(id) {
  const sp = findSp(id);
  hideMapSearch();
  $('#mq').blur();
  const near = S.points.filter((p) => p.sp === sp).sort((a, b) => dist(S.pos, a) - dist(S.pos, b))[0];
  if (!near) { location.hash = `#ficha/${id}`; return; }
  map.flyTo([near.lat, near.lng], Math.max(map.getZoom(), 15), { duration: 0.8 });
  setTimeout(() => selectPoint(near), 850);
}
$('#mq').addEventListener('input', mapSearch);
$('#mq').addEventListener('focus', mapSearch);
$('#mq').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { const first = $('#mq-res [data-mq]'); if (first) goToSpecies(first.dataset.mq); }
  if (e.key === 'Escape') { hideMapSearch(); e.target.blur(); }
});
function show() {
  const { name, arg } = route();
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.dataset.screen === name));
  const full = ['inicio', 'captura'].includes(name);
  $('#tabbar').classList.toggle('hidden', full);
  $('#phone').classList.toggle('ad-full', full);
  $('#tabs-show').hidden = full || !settings.tabsHidden;
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('full', full));
  if (name !== 'mapa') hideMapSearch();
  if (name !== S.lastRoute) S.selMode = false;
  // Volver del detalle de un registro a Mis Registros.
  if (name === 'nuevo' && arg === 'mis') {
    if (S.nuevo?.edit) S.nuevo = null;
    S.nvTab = 'mis'; S.lastRoute = 'nuevo';
    history.replaceState(null, '', '#nuevo');
  }
  // Salir de Nuevo registro sin guardar descarta lo ingresado.
  if (name !== 'nuevo' && S.nuevo) {
    if (!S.nuevo.saved && !S.nuevo.edit && S.nuevo.photos.length) toast('Registro descartado: no se guardó.');
    S.nuevo = null;
  }
  if (name === 'nuevo' && S.lastRoute !== 'nuevo') S.nvTab = 'nuevo';
  S.lastRoute = name;
  document.querySelectorAll('#tabbar a').forEach((a) => a.classList.toggle('on', a.dataset.tab === name));
  if (name === 'inicio') renderInicio();
  if (name === 'mapa') { initMap(); setTimeout(() => map.invalidateSize(), 50); renderRadii(); renderSheet(); }
  if (name === 'especies') renderEspecies();
  if (name === 'ficha') renderFicha(arg);
  if (name === 'captura') renderCaptura();
  if (name === 'nuevo') renderNuevo();
  if (name === 'coleccion') renderColeccion();
  if (name === 'herbario') { if (S.hbArg !== arg) { S.hbSearch = false; S.hbQ = ''; } S.hbArg = arg; renderHerbario(arg); }
}

/* ---------- eventos ---------- */
// Galería de registros: mantener presionada una foto la selecciona (y activa la selección).
let rgT = null, rgXY = null, rgFired = false;
document.addEventListener('pointerdown', (e) => {
  const g = e.target.closest?.('[data-rg]');
  if (!g) return;
  rgXY = [e.clientX, e.clientY];
  clearTimeout(rgT);
  rgT = setTimeout(() => { rgT = null; rgFired = true; S.rgLongUid = g.dataset.rg; S.selMode = true; recSelToggle(g.dataset.rg, true); vibrate(30); refreshMis(); }, 480);
});
document.addEventListener('pointermove', (e) => { if (rgT && rgXY && Math.hypot(e.clientX - rgXY[0], e.clientY - rgXY[1]) > 10) { clearTimeout(rgT); rgT = null; } });
for (const ev of ['pointerup', 'pointercancel']) document.addEventListener(ev, () => { clearTimeout(rgT); rgT = null; if (rgFired) { rgFired = false; S.rgUpAt = Date.now(); } });
document.addEventListener('contextmenu', (e) => { if (e.target.closest?.('[data-rg]')) e.preventDefault(); });
/* eventos: clic */
document.addEventListener('click', async (e) => {
  // Botones de cámara: se usa la cámara dentro de la app (si el navegador lo permite).
  const camL = e.target.closest('label[data-cam]');
  if (camL && camOk()) { e.preventDefault(); openCamera(camL.dataset.cam); return; }
  const t = e.target.closest('button,[data-capture]');
  if (!t) { if (e.target.id === 'modal') closeModal(); return; }
  const d = t.dataset;
  if (d.avatar) { settings.avatar = d.avatar; avatarChanged(); return; }
  if (d.mq) { goToSpecies(d.mq); return; }
  if (d.act === 'km-dec' || d.act === 'km-inc') { changeRadius(d.act === 'km-inc' ? 1 : -1); return; }
  // Un deslizamiento del panel también dispara un clic al soltar: se ignora para no cambiarlo dos veces.
  if (/^sheet/.test(d.act || '') && Date.now() - (S.sheetDragAt || 0) < 400) return;
  if (d.r) { S.radius = Number(d.r); saveSettings(); renderRadii(); if (circle) { circle.setRadius(S.radius * 1000); fitRadius(); } loadArea(); return; }
  if (d.capture) {
    // Regla del juego: solo se captura lo que tienes cerca. Si está lejos, te lleva a la planta en el mapa.
    const sp = findSp(d.capture);
    if (isCaptured(sp)) { toast('Ya capturaste esta especie. Si eliminas su captura, vuelve a aparecer para capturarla.'); return; }
    const near = S.points.filter((p) => p.sp === sp).map((p) => ({ p, d: dist(S.pos, p) })).sort((a, b) => a.d - b.d)[0];
    if (near && near.d > settings.capture) {
      if (route().name !== 'mapa') location.hash = '#mapa';
      setTimeout(() => { selectPoint(near.p); if (map) map.panTo([near.p.lat, near.p.lng]); }, 120);
      toast(`Está a ${fmtDist(near.d)}. Acércate para capturarla.`);
      return;
    }
    startCapture(d.capture, d.d != null ? Number(d.d) : near ? Math.round(near.d) : undefined);
    return;
  }
  if (d.filter) { S.filter = d.filter; renderEspecies(); return; }
  if (d.fmt) { S.dlFmt = d.fmt; openDownload(); return; }
  if (d.dl) { S.dlFmt = d.dl; download().catch((err) => { console.error(err); toast('No se pudo generar el archivo.'); }); return; }
  if (d.step === 'capturada') playCaptureSound();
  if (d.step) { S.capture.run = (S.capture.run || 0) + 1; S.capture.analyzing = false; S.capture.confirming = false; S.capture.step = d.step; renderCaptura(); return; }
  if (d.pick) { S.capture.pick = Number(d.pick); renderCaptura(); return; }
  if (d.nvtab) { S.nvTab = d.nvtab; S.selMode = false; S.misSel?.clear(); if (d.nvtab === 'nuevo' && S.nuevo?.saved) S.nuevo = null; renderNuevo(); $('#s-nuevo').scrollTop = 0; return; }
  if (d.ffshow && S.ffDraft) { S.ffDraft.show = d.ffshow; ffRefreshPanel(); return; }
  if (d.fford && S.ffDraft) { S.ffDraft.ord = d.fford; ffRefreshPanel(); return; }
  if (d.mrMore) { openRecMenu(d.mrMore); return; }
  if (d.mrOpen) { openRecEdit(d.mrOpen); return; }
  if (d.recview) { settings.recView = d.recview; saveSettings(); refreshMis(); return; }
  if (d.rg) {
    if (S.rgLongUid === d.rg && Date.now() - (S.rgUpAt || 0) < 400) return; // el clic al soltar el toque largo no la desmarca
    if (!S.selMode) { openRecEdit(d.rg); return; }
    recSelToggle(d.rg);
    if (!S.misSel.size) S.selMode = false; // como en la galería de Android: sin seleccionadas termina la selección
    refreshMis(); return;
  }
  if (d.pdlMode) { pdlSet('on', d.pdlMode === '1'); return; }
  if (d.pdlMv) { const [k, v] = d.pdlMv.split(':'); pdlMove(k, +v); return; }
  if (d.mrAct) {
    const [a, uid] = d.mrAct.split(/:(.*)/s), o = S.collection.find((c) => c.uid === uid);
    if (!o) return;
    if (a === 'cat') openRecCatalog(uid);
    if (a === 'ia') { closeModal(); aiTried.delete(uid); autoIdentify(o); }
    if (a === 'del') confirmRecDelete([uid]);
    if (a === 'gal') { closeModal(); recPhotoDl(o); }
    if (a === 'map') { closeModal(); location.hash = '#mapa'; setTimeout(() => { map.flyTo([o.lat, o.lng], 17, { duration: 0.8 }); setTimeout(() => photoPins.get(uid)?.openPopup(), 900); }, 250); }
    return;
  }
  if (d.mrSug) {
    const [uid, i] = d.mrSug.split(':'), o = S.collection.find((c) => c.uid === uid), x = o?.aiSug?.[Number(i)];
    if (!x) return;
    closeModal();
    await setRecordTaxon(o, { id: x.id, name: x.name, preferred_common_name: x.common, default_photo: { square_url: x.photo } }, x.pct, 'ia');
    refreshMis(); toast(`Especie cambiada a ${x.common || x.name}`); return;
  }
  if (d.mrPick != null) {
    const o = S.collection.find((c) => c.uid === S.mrUid), t = S.mrCat[Number(d.mrPick)];
    if (!o || !t) return;
    closeModal();
    await setRecordTaxon(o, t, null, 'catalogo');
    refreshMis(); toast(`Identificada como ${cap(t.preferred_common_name) || t.name}`); return;
  }
  if (d.mrExp) { exportRecords(d.mrExp); return; }
  if (d.fcEd && S.nuevo?.fcE) { const E = S.nuevo.fcE, i = +d.fcEd; E.open = i; E.d = fcCopy(E.q[i]); E.d.opts ||= []; fcRedraw(S.nuevo, '#fcq-l'); return; }
  if (d.fcDel && S.nuevo?.fcE) { const E = S.nuevo.fcE, f = E.q.splice(+d.fcDel, 1)[0]; fcRedraw(S.nuevo); toast(`Pregunta «${f.l}» eliminada`); return; }
  if (d.fcoDel && S.nuevo?.fcE?.d) { S.nuevo.fcE.d.opts.splice(+d.fcoDel, 1); fcRedraw(S.nuevo); return; }
  if (d.nvDel != null) { nuevoDelPhoto(Number(d.nvDel)); return; }
  if (d.nvRecent != null) { const n = S.nuevo, t = n.recent[Number(d.nvRecent)]; n.sel = { taxon: t, pct: null, note: 'Registrada hace poco' }; n.mode = 'cat'; n.spEdit = false; n.q = ''; sfx('pop'); nuevoClassify(); return; }
  if (d.nvMain) { const n = S.nuevo; n.main = Number(d.nvMain); if (syncNuevoLoc(n) && n.sel) nuevoClassify(); else renderNuevo(); return; }
  if (d.cat) { const n = S.nuevo; n.sel = { taxon: n.catalog[Number(d.cat)], pct: null, note: 'Catálogo oficial' }; n.mode = 'cat'; n.q = ''; n.spEdit = false; nuevoClassify(); return; }
  if (d.alEdit || d.alDel) {
    const [ei, i] = (d.alEdit || d.alDel).split(':').map(Number);
    if (d.alDel) deleteAlias(ei, i); else openAliasModal(null, { ei, i }, $('#al-list') ? 'list' : 'ficha');
    return;
  }
  if (d.alSug != null) { const inp = $('#al-in'); inp.value = d.alSug; inp.focus(); return; }
  if (d.alOpen) { closeModal(); location.hash = `#ficha/${d.alOpen}`; return; }
  if (d.hbExp) { const x = S.hbExp; if (x) exportRecords(d.hbExp, x.list, x.name, x.title); return; }
  if (d.hbsort) { S.hbSort = d.hbsort; renderHerbario(route().arg); return; }
  if (d.coltab) { S.colTab = d.coltab; renderColeccion(); return; }
  if (d.del) { S.collection = S.collection.filter((c) => c.uid !== d.del); saveCollection(); renderPhotoPins(); renderColeccion(); return; }
  if (d.revalidate) {
    const o = S.collection.find((c) => c.uid === d.revalidate);
    const sp = findSp(o.id) || Object.assign(taxonToSp({ id: o.taxonId, name: o.sci, preferred_common_name: o.common, default_photo: { square_url: o.photo } }), { inatCount: 0, gbifCount: 0 });
    S.capture = { sp, step: 'validar', uid: o.uid, saved: true, d: sp.dist }; location.hash = '#captura'; return;
  }
  if (d.photo != null && $('#s-ficha')._photos) {
    const p = $('#s-ficha')._photos[Number(d.photo)];
    $('#hero').style.backgroundImage = `url('${photoUrl(p, 'large') || photoUrl(p, 'medium')}')`; $('#hero-attr').textContent = p.attribution || '';
    document.querySelectorAll('.gallery button').forEach((b) => b.classList.toggle('on', b === t)); return;
  }
  switch (d.act) {
    case 'sheet': setSheet(S.sheet === 'open' ? 'mid' : 'open'); break;
    // Abre directo el listado completo (buscador, filtros, descarga) ordenado por cercanía.
    case 'see-nearest': if (settings.sort !== 'dist') { settings.sort = 'dist'; saveSettings(); } location.hash = '#especies'; break;
    case 'sheet-up': setSheet('mid'); break;
    case 'sheet-min': setSheet('min'); break;
    case 'near-close': selectPoint(null); break;
    case 'reload': cache.clear(); loadArea(); break;
    case 'capture-nearest': {
      // Lleva al mapa y muestra la planta más cercana a tu avatar; la captura se confirma desde su ficha.
      if (route().name !== 'mapa') location.hash = '#mapa';
      const n = nearestPoint();
      if (!n) { toast(S.loading ? 'Buscando plantas… espera un segundo.' : 'No hay plantas registradas en este radio.'); break; }
      setTimeout(() => { selectPoint(n.p); if (map) map.panTo([n.p.lat, n.p.lng]); }, 120);
      break;
    }
    case 'profile': openProfile(); break;
    case 'more': openMore(); break;
    case 'tabs-hide': setTabsHidden(true); break;
    case 'tabs-show': setTabsHidden(false); break;
    case 'tabs-config': openTabsConfig(); break;
    case 'offline': openOfflineModal(); break;
    case 'zone-save': downloadZone(); openOfflineModal(); break;
    case 'zone-cancel': if (S.zoneJob) S.zoneJob.cancel = true; break;
    case 'zone-delete': deleteZone(); break;
    case 'zone-sync': closeModal(); syncPending(); break;
    case 'zone-goto': { const z = loadZone(); closeModal(); if (z && map) { location.hash = '#mapa'; map.flyTo([z.area.lat, z.area.lng], 13); } break; }
    case 'sort-az': setSort('az'); break;
    case 'sort-dist': setSort('dist'); break;
    case 'mq-all': S.q = $('#mq').value; hideMapSearch(); location.hash = '#especies'; setTimeout(() => { const q = $('#q'); if (q) q.value = S.q; renderEspecies(); }, 60); break;
    case 'open-settings': openSettings(); break;
    case 'hb-export': openHerbExport(); break;
    case 'guide-start': guideStart(); break;
    case 'guide-next': guideGo(guide.i + 1); break;
    case 'guide-prev': guideGo(guide.i - 1); break;
    case 'guide-close': guideClose(false); break;
    case 'guide-end': guideClose(true); break;
    case 'hb-range-clear': S.hbFrom = ''; S.hbTo = ''; renderHerbario(route().arg); break;
    case 'hb-info': toast('Un género agrupa especies muy emparentadas. Se completa con tus capturas y registros identificados.'); break;
    case 'hb-search': S.hbSearch = !S.hbSearch; if (!S.hbSearch) S.hbQ = ''; renderHerbario(route().arg); $('#hb-q')?.focus(); break;
    case 'aliases': openAliasList(); break;
    case 'al-add': { const sp = route().name === 'nuevo' && S.nuevo?.edit ? nvAliasSp(S.nuevo) : S.ficha?.sp; if (sp) openAliasModal(sp); break; }
    case 'rf-notes': S.nuevo.notesEdit = !S.nuevo.notesEdit; renderNuevo(); if (S.nuevo.notesEdit) nvFocus('#notas'); break;
    case 'rf-inat': rfInatAsk(); break;
    case 'rf-inat-go': rfInatUpload(); break;

    case 'al-save': saveAliasModal(); break;
    case 'al-cancel': closeAliasModal(); break;
    case 'al-export': exportAliases(); break;
    case 'credits': closeModal(); toast('Imágenes © Esri, Maxar, Earthstar Geographics · Mapa con Leaflet · Datos: GBIF, iNaturalist'); break;
    case 'focus-q': $('#q')?.focus(); break;
    case 'toggle-filters': S.showFilters = !S.showFilters; renderEspecies(); break;
    case 'dl-toggle': S.dlOpen = !S.dlOpen; renderEspecies(); break;
      break;
    case 'dl-open': openDownload(); break;
    case 'dl-go': download().catch((err) => { console.error(err); toast('No se pudo generar el archivo.'); }); break;
    case 'modal-close': closeModal(); break;
    case 'cam-close': closeCamera(); break;
    case 'cam-shot': cameraShot(); break;
    case 'app-reload': location.reload(); break;
    case 'ficha-pdf': fichaPdf(); break;
    case 'cap-confirm': confirmCapture(); break;
    case 'nv-gallery': nuevoGallery(); break;
    case 'pdl-close': closeModal(); pdlFree(); break;
    case 'pdl-go': pdlGo(); break;
    case 'av-crop-ok': saveAvatarCrop(); break;
    case 'av-crop-cancel': avCropClose(); openProfile(); break;
    case 'av-photo-del': deleteAvatarPhoto(); break;
    case 'nv-mode-later': S.nuevo.mode = 'later'; renderNuevo(); break;
    case 'nv-mode-cat': S.nuevo.mode = 'cat'; if (S.nuevo.sel && !S.nuevo.result) nuevoClassify(); else renderNuevo(); break;
    case 'nv-map-toggle': { const n = S.nuevo; if (n?.edit) { n.mapOpen = !n.mapOpen; renderNuevo(); break; } const on = !!n?.mapEdit || settings.nvMapHide === false; if (n) { n.mapEdit = false; n.mapBig = false; } settings.nvMapHide = on; saveSettings(); renderNuevo(); break; }
    case 'fc-edit': if (S.nuevo?.fc) { S.nuevo.fcE = { q: fcCopy(S.nuevo.fc.q), apply: false, open: null, d: null }; fcRedraw(S.nuevo); $('#s-nuevo .fc').scrollTop = 0; } break;
    case 'fc-open': if (S.nuevo) { S.nuevo.fcOpen = true; S.nuevo.fcE = null; S.nuevo.fcA = null; renderNuevo(); const f = $('#s-nuevo .fc'); if (f) f.scrollTop = 0; } break;
    case 'fc-close': if (S.nuevo) fcBack(S.nuevo); break;
    case 'fc-close-ok': closeModal(); if (S.nuevo) fcClose(S.nuevo); break;
    case 'fc-save': if (S.nuevo?.fc) fcSaveAnswers(S.nuevo); break;
    case 'fc-edit-cancel': if (S.nuevo) { S.nuevo.fcE = null; fcRedraw(S.nuevo); } break;
    case 'fc-edit-save': if (S.nuevo?.fcE) fcEditSave(S.nuevo); break;
    case 'fc-q-new': if (S.nuevo?.fcE) { const E = S.nuevo.fcE; E.open = 'new'; E.d = { l: '', t: 'text', req: false, opts: [] }; fcRedraw(S.nuevo, '#fcq-l'); } break;
    case 'fc-q-cancel': if (S.nuevo?.fcE) { S.nuevo.fcE.open = null; S.nuevo.fcE.d = null; fcRedraw(S.nuevo); } break;
    case 'fc-q-ok': if (S.nuevo?.fcE?.d) fcQuestionOk(S.nuevo); break;
    case 'fc-opt-add': if (S.nuevo?.fcE?.d) { const o = S.nuevo.fcE.d.opts; o.push(''); fcRedraw(S.nuevo, `[data-fco="${o.length - 1}"]`); } break;
    case 'fc-clear': if (S.nuevo?.fcE) openModal(`<div class="top"><h2>¿Limpiar formulario?</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div><p style="margin:0;color:var(--ink2);line-height:1.5">Se quitan todas las preguntas del formulario que estás editando. Los registros anteriores y sus respuestas no cambian. Los cambios se aplican al tocar «Guardar cambios».</p><div class="two"><button class="btn light" data-act="modal-close">Cancelar</button><button class="btn" data-act="fc-clear-ok" style="background:#B3261E">${I.trash}Limpiar</button></div>`); break;
    case 'fc-clear-ok': closeModal(); if (S.nuevo?.fcE) { Object.assign(S.nuevo.fcE, { q: [], open: null, d: null }); fcRedraw(S.nuevo); toast('Preguntas quitadas. Toca «Guardar cambios» para aplicarlo.'); } break;
    case 'nv-map-edit': if (S.nuevo) { S.nuevo.mapEdit = true; S.nuevo.mapBig = true; renderNuevo(); nvFocus('#nv-map-slot', false); } break;
    case 'nv-map-big': { const n = S.nuevo; n.mapBig = !n.mapBig; t.textContent = n.mapBig ? 'Reducir' : n.edit ? 'Cambiar' : 'Editar'; nvMapEl?.classList.toggle('big', n.mapBig); setTimeout(() => { nvMap?.invalidateSize(); refreshNvMap(true); }, 220); break; }
    case 'nv-loc-me': currentLoc().then((ll) => { setNvPhotoLoc(ll.lat, ll.lng, 'gps'); refreshNvMap(true); }); break;
    case 'ff-toggle': if (S.ffOpen) ffClose(); else ffOpen(); break;
    case 'ff-close': ffClose(); break;
    case 'ff-apply': ffApplyDraft(); break;
    case 'ff-reset': if (S.ffDraft) { S.ffDraft = ffDef(); ffRefreshPanel(); } break;
    case 'mr-del': if (S.misSel?.size) confirmRecDelete([...S.misSel]); break;
    case 'sel-on': S.selMode = true; refreshMis(); break;
    case 'sel-cancel': S.selMode = false; S.misSel?.clear(); refreshMis(); break;
    case 'sel-all': { const vis = S.recVisible || [], sel = S.misSel || (S.misSel = new Set()); const every = S.selMode && vis.length && vis.every((u) => sel.has(u)); vis.forEach((u) => recSelToggle(u, !every)); S.selMode = true; refreshMis(); break; }
    case 'mr-del-ok': { const del = new Set(S.mrDel || []); S.collection = S.collection.filter((c) => !del.has(c.uid)); saveCollection(); S.misSel?.clear(); closeModal(); renderPhotoPins(); refreshMis(); toast(`${del.size} registro${del.size === 1 ? '' : 's'} eliminado${del.size === 1 ? '' : 's'}`); break; }
    case 'mr-exp': if (S.misSel?.size) openModal(`<div class="top"><h2>Exportar ${S.misSel.size} registro${S.misSel.size === 1 ? '' : 's'}</h2><button class="x" data-act="modal-close" aria-label="Cerrar">${I.x}</button></div><div class="two"><button class="btn" data-mr-exp="csv">${I.dl}CSV (Excel)</button><button class="btn light" data-mr-exp="kml">${I.pin}KML (mapa)</button></div><button class="btn outline" data-mr-exp="a40">${I.book}Planilla A-40 (Excel)</button>`); break;
    case 'nv-edit-when': S.nuevo.editWhen = !S.nuevo.editWhen; renderNuevo(); if (S.nuevo.editWhen) nvFocus('#nv-when'); break;
    case 'nv-sp-edit': S.nuevo.spEdit = true; S.nuevo.q = ''; renderNuevo(); nvFocus('#cat'); break;
    case 'nv-sp-keep': S.nuevo.spEdit = false; S.nuevo.q = ''; renderNuevo(); break;
    case 'rf-sp-undo': Object.assign(S.nuevo, { mode: 'later', sel: null, result: null, spEdit: false, q: '', classifying: false }); renderNuevo(); break;
    case 'nv-add-photo': openPhotoSource('add'); break;
    case 'nv-replace-photo': openPhotoSource('replace'); break;
    case 'nv-save': nuevoSave(); break;
    case 'nv-edit-cancel': { const b = S.nuevo?.back || '#herbario'; S.nuevo = null; location.hash = b; break; }
    case 'nv-reset': S.nuevo = null; renderNuevo(); break;
    case 'nv-discard': nuevoDiscard(true); break;
    case 'nv-discard-ok': nuevoDiscard(false); break;
    case 'sim': toggleSim(); break;
    case 'sim-photo': simCapturePhoto(); break;
    case 'cap-throw': capThrow(); break;
    case 'prox-capture': mapCapture(); break;
    case 'prox-go': { const p = S.prox?.p; if (p) { selectPoint(p); if (map) map.panTo([p.lat, p.lng]); } break; }
    case 'disc-close': closeDiscovery(); break;
    case 'disc-ficha': { const sp = S.disc?.sp; closeDiscovery(true); if (sp) location.hash = `#ficha/${encodeURIComponent(sp.id)}`; break; }
    case 'disc-validate': { const x = S.disc; if (!x) break; closeDiscovery(true); S.capture = { sp: x.sp, step: 'camara', d: dist(S.pos, x.p), uid: x.entry.uid, sim: !!x.p.sim, saved: true }; location.hash = '#captura'; break; }
    case 'ad-close': closeAd(); break;
    case 'cap-retry': if (S.capture?.file) onCapturePhoto(S.capture.file); break;
    case 'use-demo': stopWatch(); settings.demo = true; refreshAvatar(); closeModal(); setPos(DEMO.lat, DEMO.lng, DEMO.label); break;
    case 'use-gps': closeModal(); locate(); break;
    case 'settings-save': settings.token = $('#tok').value.trim(); settings.capture = Number($('#cap-m').value); settings.approach = Number($('#appr-m').value); settings.recentN = Number($('#rec-n').value); settings.sound = $('#snd').checked; saveSettings(); closeModal(); renderNear(); radarCheck(true); if (route().name === 'nuevo') renderNuevo(); toast('Ajustes guardados'); break;
  }
});
document.addEventListener('change', (e) => {
  const opt = e.target.dataset?.tabopt;
  if (opt) {
    if (opt === '__all') setTabsHidden(e.target.checked);
    else { settings.tabs[opt] = e.target.checked; saveSettings(); applyTabs(); }
    return;
  }
  if (e.target.dataset?.ffdate && S.ffDraft) { S.ffDraft[e.target.dataset.ffdate] = e.target.value || ''; const x = S.ffDraft; if (x.from && x.to && x.from > x.to) [x.from, x.to] = [x.to, x.from]; ffRefreshPanel(); return; }
  if (e.target.dataset?.pdlOpt) { pdlSet(e.target.dataset.pdlOpt, e.target.checked); return; }
  if (e.target.dataset?.mrCk) { const u = e.target.dataset.mrCk; (S.misSel ||= new Set()); e.target.checked ? S.misSel.add(u) : S.misSel.delete(u); refreshMis(); return; }
  const f = e.target.files?.[0];
  if (!f) return;
  if (e.target.dataset.alImport) { importAliases(f); return; }
  if (e.target.dataset.avInput) { openAvatarCrop(f); e.target.value = ''; return; }
  if (e.target.dataset.photoInput) {
    const files = [...e.target.files];
    if (e.target.dataset.camx) closeCamera();
    usePhotoFiles(e.target.dataset.photoInput, files, e.target.dataset.src);
    e.target.value = '';
  }
});
// Con GPS real, el avatar te sigue mientras caminas (watchPosition) y el aro de proximidad se llena al acercarte.
// Cada lectura pasa por un filtro de Kalman simple (pondera por la precisión que informa el teléfono), así el avatar
// y el aro no saltan con las oscilaciones del GPS. Las lecturas peores que 150 m no mueven al avatar.
// Batería: GPS de alta precisión solo cuando hay una planta cerca; lejos se usa el modo de bajo consumo,
// y la lectura se pausa mientras la app está en segundo plano.
let watchId = null, watchHi = null, gpsTimer = null, gpsPaused = false;
const kf = { lat: null, lng: null, v: 0, t: 0 };
function kalman(lat, lng, acc, t) {
  // Tres lecturas seguidas muy lejos del valor filtrado (viaje en vehículo, GPS recién recuperado): se reinicia.
  const far = kf.lat != null && dist({ lat, lng }, kf) > 4 * acc + 50;
  kf.jumps = far ? (kf.jumps || 0) + 1 : 0;
  if (kf.lat == null || t - kf.t > 60000 || kf.jumps >= 3) { Object.assign(kf, { lat, lng, v: acc * acc, t, jumps: 0 }); return kf; }
  kf.v += (Math.max(0, t - kf.t) / 1000) * 9; // hasta ~3 m/s caminando
  const k = kf.v / (kf.v + acc * acc);
  kf.lat += k * (lat - kf.lat); kf.lng += k * (lng - kf.lng); kf.v *= 1 - k; kf.t = t;
  return kf;
}
function setGps(state) {
  const was = S.gps.state;
  if (was === state) return;
  S.gps.state = state;
  if (was === 'perdido' && state === 'ok') toast('Señal GPS recuperada');
  if (state === 'perdido') toast('Se perdió la señal GPS. Se usa tu última ubicación.');
  radarCheck(true);
}
function onGps(w) {
  if (settings.demo) return;
  const c = w.coords, acc = Math.round(c.accuracy || 999);
  S.gps.at = Date.now(); S.gps.acc = acc;
  if (c.altitude != null && Number.isFinite(c.altitude)) { S.gps.alt = c.altitude; S.gps.altAt = Date.now(); }
  if (acc > 150) { setGps('impreciso'); return; }
  const f = kalman(c.latitude, c.longitude, acc, w.timestamp || Date.now());
  const st = acc <= Math.max(30, settings.capture) ? 'ok' : 'impreciso';
  if (S.gps.state === 'perdido' && st === 'ok') toast('Señal GPS recuperada');
  S.gps.state = st;
  S.gps.n = (S.gps.n || 0) + 1;
  movePlayer(f.lat, f.lng, true);
  tuneWatch();
}
function onGpsErr(e) {
  if (settings.demo) return;
  if (e.code === 1) { stopWatch(); setGps('denegado'); toast('Permiso de ubicación denegado. Actívalo en el navegador para usar el GPS real.'); return; }
  if (Date.now() - S.gps.at > 20000) setGps('perdido');
}
function stopWatch() {
  if (watchId != null) { navigator.geolocation.clearWatch(watchId); watchId = null; }
  watchHi = null; clearInterval(gpsTimer); gpsTimer = null;
}
function startWatch(hi) {
  if (!navigator.geolocation || settings.demo) return;
  if (watchId != null && watchHi === hi) return;
  if (watchId != null) navigator.geolocation.clearWatch(watchId);
  watchHi = hi;
  watchId = navigator.geolocation.watchPosition(onGps, onGpsErr, hi ? { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 } : { enableHighAccuracy: false, maximumAge: 15000, timeout: 30000 });
  // Sin lecturas por 30 s: se avisa que se perdió la señal (se sigue usando la última ubicación).
  if (!gpsTimer) gpsTimer = setInterval(() => { if (!settings.demo && S.gps.state !== 'denegado' && Date.now() - S.gps.at > 30000) setGps('perdido'); }, 5000);
}
// Alta precisión con una planta a menos del doble del umbral de aviso; vuelve al bajo consumo pasado el triple.
function tuneWatch() {
  const d = S.prox?.d ?? Infinity, A = proxT().A;
  startWatch(watchHi ? d <= A * 3 : d <= A * 2);
}
document.addEventListener('visibilitychange', () => {
  if (settings.demo) return;
  if (document.hidden) { if (watchId != null) { gpsPaused = true; stopWatch(); } }
  else if (gpsPaused) { gpsPaused = false; S.gps.at = Date.now(); startWatch(true); }
});
function locate() {
  if (!navigator.geolocation) { toast('Este navegador no permite GPS.'); return; }
  toast('Buscando tu ubicación…');
  navigator.geolocation.getCurrentPosition((p) => {
    settings.demo = false;
    refreshAvatar();
    kf.lat = null;
    const acc = Math.round(p.coords.accuracy || 999);
    S.gps = { state: acc <= Math.max(30, settings.capture) ? 'ok' : 'impreciso', acc, at: Date.now() };
    const f = kalman(p.coords.latitude, p.coords.longitude, acc, p.timestamp || Date.now());
    setPos(f.lat, f.lng, `±${acc} m`);
    stopWatch();
    startWatch(true);
  }, (e) => {
    if (e.code === 1) { toast('Permiso de ubicación denegado. Actívalo en el navegador para usar el GPS real.'); if (!settings.demo) setGps('denegado'); }
    else toast(settings.demo ? 'No se pudo obtener tu ubicación. Sigues en la ubicación de prueba.' : 'No se pudo obtener tu ubicación. Se usa la última conocida.');
  }, { enableHighAccuracy: true, timeout: navigator.onLine ? 10000 : 25000 });
}
$('#btn-locate').addEventListener('click', locate);
$('#btn-ajustes').addEventListener('click', openSettings);
$('#btn-layers').addEventListener('click', toggleLayer);
// Radio escrito a mano: se aplica al confirmar (Enter o salir del campo).
$('#radii').addEventListener('change', (e) => setRadius(e.target.value));
$('#radii').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); if (e.key === 'Escape') { e.target.value = S.radius; e.target.blur(); } });
$('#radii').addEventListener('focus', (e) => e.target.select());
$('#btn-here').addEventListener('click', () => {
  const c = map.getCenter();
  stopWatch();
  const wasDemo = settings.demo;
  settings.demo = true;
  refreshAvatar();
  sfx('pop');
  if (wasDemo) movePlayer(c.lat, c.lng, true);
  else setPos(c.lat, c.lng, `${c.lat.toFixed(4)}, ${c.lng.toFixed(4)}`);
});
window.addEventListener('hashchange', show);
window.addEventListener('hashchange', () => { if (route().name !== 'mapa') closeDiscovery(true); });

renderHud();
applyTabs();
renderAd();
renderOfflineBadge();
show();
phLoad();
loadArea();
// Si quedó elegido el GPS real, se retoma la lectura al abrir la app.
if (!settings.demo) startWatch(true);
