'use strict';
/* My Bike - step 1: bikes, tappable bike, ride log, backup. Data stays in this browser (localStorage). */

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const KEY = 'mybike.v1';
const REDUCED = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- parts of the bike ---------- */
const PARTS = [
  { id: 'saddle', name: 'Saddle' },
  { id: 'handlebar', name: 'Handlebar & stem' },
  { id: 'fork', name: 'Front fork' },
  { id: 'frontTire', name: 'Front tire' },
  { id: 'rearTire', name: 'Rear tire' },
  { id: 'frontBrake', name: 'Front brake' },
  { id: 'rearBrake', name: 'Rear brake' },
  { id: 'chain', name: 'Chain' },
  { id: 'crankset', name: 'Crankset' },
  { id: 'drivetrain', name: 'Rear derailleur & cassette' },
  { id: 'pedals', name: 'Pedals' },
  { id: 'frame', name: 'Frame' }
];
// where each glowing dot sits on the drawing (viewBox 400 x 240)
const HOT = {
  saddle: [153, 61], handlebar: [297, 60], fork: [291, 130], frontTire: [360, 131], rearTire: [40, 131],
  frontBrake: [326, 176], rearBrake: [72, 175], chain: [135, 151], crankset: [196, 168],
  drivetrain: [84, 191], pedals: [172, 198], frame: [213, 86]
};
// optional starting data from the HORH Rocket 9.1 RHD spec sheet
const HORH = {
  frame: 'Aluminium alloy frame (HORH Rocket 9.1 RHD)',
  fork: 'HRC AL RLO, 100 mm, spring-elastomer',
  handlebar: 'Alloy bar 720 mm, alloy stem 60 mm',
  frontTire: 'CST All Terrains 29x2.35',
  rearTire: 'CST All Terrains 29x2.35',
  frontBrake: 'Logan HD-M500 hydraulic disc, 160 mm rotor',
  rearBrake: 'Logan HD-M500 hydraulic disc, 160 mm rotor',
  crankset: 'Prowheel TY-CM05, 44-32-22T, 170 mm',
  drivetrain: 'Shimano Tourney TZ500 8-speed, Altus shifters, HG200 cassette 12-32T'
};

/* ---------- data ---------- */
let db = load();
let view = 'home';
let homeIndex = 0;
let ridesFilter = '';

function blank() { return { v: 1, bikes: [], rides: [], settings: { maxPhotos: 5 } }; }
function load() {
  try {
    const s = localStorage.getItem(KEY);
    if (s) {
      const d = JSON.parse(s);
      if (d && Array.isArray(d.bikes) && Array.isArray(d.rides)) { d.settings = d.settings || { maxPhotos: 5 }; return d; }
    }
  } catch (e) { /* storage unavailable */ }
  return blank();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(db)); }
  catch (e) { toast('Could not save in this browser'); }
}

/* ---------- helpers ---------- */
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const num = v => { const n = parseFloat(String(v == null ? '' : v).replace(',', '.')); return isFinite(n) ? n : 0; };
const fmt = (n, d = 1) => Number((+n || 0).toFixed(d)).toLocaleString('en-US');
const fmtDur = m => { const h = Math.floor(m / 60), mm = Math.round(m % 60); return h ? (h + ' h' + (mm ? ' ' + mm + ' min' : '')) : (mm + ' min'); };
const today = () => { const d = new Date(); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0, 10); };
const dstr = s => new Date(s + 'T00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const bikeById = id => db.bikes.find(b => b.id === id);
const activeBikes = () => db.bikes.filter(b => !b.archived);
const hoursOf = (km, min, avg) => (min > 0 ? min / 60 : (avg > 0 ? km / avg : 0));

function stats(bikeId) {
  const rs = db.rides.filter(r => !bikeId || r.bikeId === bikeId);
  let km = 0, hours = 0, kmTimed = 0, max = 0;
  rs.forEach(r => {
    km += r.km;
    if (r.hours > 0) { hours += r.hours; kmTimed += r.km; }
    if (r.max > max) max = r.max;
  });
  return { count: rs.length, km, avg: hours > 0 ? kmTimed / hours : 0, max };
}

let toastTimer;
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), 2300);
}

function countUp(el) {
  const to = +el.dataset.to, d = +el.dataset.d || 0;
  if (REDUCED || !to) { el.textContent = fmt(to, d); return; }
  const t0 = performance.now(), dur = 650;
  const step = t => {
    const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.textContent = fmt(to * e, d);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/* ---------- menu, sheet, navigation ---------- */
const sheet = $('#sheet'), scrim = $('#scrim'), drawer = $('#drawer');
const syncScrim = () => scrim.classList.toggle('on', sheet.classList.contains('open') || document.body.classList.contains('menu-open'));
function openSheet(html) { sheet.innerHTML = '<div class="grab"></div>' + html; sheet.scrollTop = 0; sheet.classList.add('open'); syncScrim(); }
function closeSheet() { sheet.classList.remove('open'); syncScrim(); }
function toggleMenu(force) {
  const on = force === undefined ? !document.body.classList.contains('menu-open') : force;
  document.body.classList.toggle('menu-open', on);
  drawer.setAttribute('aria-hidden', String(!on));
  syncScrim();
}

const TITLES = { home: 'My Bike', rides: 'Rides', memories: 'Ride memories', parts: 'Parts & maintenance', history: 'Maintenance history', bikes: 'My bikes', backup: 'Backup' };
function go(v) {
  view = v;
  $('#title').textContent = TITLES[v];
  $$('#drawer [data-view]').forEach(b => b.classList.toggle('active', b.dataset.view === v));
  toggleMenu(false);
  closeSheet();
  render();
  window.scrollTo(0, 0);
}
function render() {
  const fn = { home: renderHome, rides: renderRides, bikes: renderBikes, backup: renderBackup }[view] || renderSoon;
  fn();
  $$('[data-count]').forEach(countUp);
}

/* ---------- bike drawing ---------- */
function bikeSVG(b) {
  const wheel = (cx, cy) => {
    let sp = '';
    for (let i = 0; i < 16; i++) {
      const a = i * Math.PI / 8;
      sp += `<line x1="${cx}" y1="${cy}" x2="${(cx + 52 * Math.cos(a)).toFixed(1)}" y2="${(cy + 52 * Math.sin(a)).toFixed(1)}"/>`;
    }
    return `<g class="wheel"><circle class="tire" cx="${cx}" cy="${cy}" r="58"/><circle class="rim" cx="${cx}" cy="${cy}" r="52"/>` +
      `<g class="spokes">${sp}</g><circle class="disc" cx="${cx}" cy="${cy}" r="20"/><circle class="hub" cx="${cx}" cy="${cy}" r="5"/></g>`;
  };
  const hot = b ? PARTS.map(p => {
    const [x, y] = HOT[p.id];
    const filled = b.parts && b.parts[p.id] && b.parts[p.id].model;
    return `<g class="hot${filled ? ' filled' : ''}" data-part="${p.id}" tabindex="0" role="button" aria-label="${esc(p.name)}">` +
      `<circle class="ring" cx="${x}" cy="${y}" r="11"/><circle class="dot" cx="${x}" cy="${y}" r="4.5"/><circle class="hit" cx="${x}" cy="${y}" r="17"/></g>`;
  }).join('') : '';
  return `<svg class="bike" viewBox="0 0 400 240" role="img" aria-label="Bicycle">` +
    `<ellipse class="shadow" cx="200" cy="224" rx="175" ry="7"/>${wheel(90, 160)}${wheel(310, 160)}` +
    `<g class="frame">` +
    `<path class="tube" d="M180 168 L158 88 M158 90 L268 82 M274 104 L180 168 M180 168 L90 160 M164 104 L90 160"/>` +
    `<path class="head" d="M268 78 L276 106"/><path class="forkp" d="M276 106 L310 160"/>` +
    `<path class="tube thin" d="M158 88 L152 70 M268 78 L283 62 M283 62 L300 60"/>` +
    `<path class="seat" d="M134 66 Q152 59 174 66"/>` +
    `<circle class="ring2" cx="180" cy="168" r="16"/><path class="crank" d="M180 168 L170 196 M160 198 L184 198"/>` +
    `<circle class="cog" cx="90" cy="160" r="11"/><path class="chain" d="M180 152 L90 149 M180 184 L90 171"/>` +
    `<path class="derail" d="M90 160 L84 186"/><circle class="derail" cx="84" cy="188" r="4"/></g>${hot}</svg>`;
}

/* ---------- home ---------- */
const stat = (n, d, label) => `<div class="stat"><b data-count data-to="${n}" data-d="${d}">${fmt(n, d)}</b><span>${label}</span></div>`;

function slide(b) {
  const s = stats(b.id), odo = num(b.odo0) + s.km;
  const sub = [b.model, b.wheel && b.wheel + '"', b.frame && 'frame ' + b.frame + '"', b.year].filter(Boolean).map(esc).join(' · ');
  return `<section class="slide" data-bike="${b.id}"><div class="bike-head"><h2>${esc(b.name)}</h2><p>${sub || '&nbsp;'}</p></div>` +
    `<div class="stage">${bikeSVG(b)}</div><p class="hint">Tap a dot to open a part · green dots have a model saved</p>` +
    `<div class="stats">${stat(odo, 1, 'km odometer')}${stat(s.count, 0, 'rides')}${stat(s.avg, 1, 'avg km/h')}${stat(s.max, 1, 'max km/h')}</div></section>`;
}

function renderHome() {
  const bikes = activeBikes(), v = $('#view');
  if (!bikes.length) {
    v.innerHTML = `<section class="empty fade"><div class="stage dim">${bikeSVG()}</div><h2>Welcome</h2>` +
      `<p>Add your first bike to start logging rides and tracking parts.</p><button class="btn primary" data-act="addBike">Add a bike</button></section>`;
    return;
  }
  homeIndex = Math.max(0, Math.min(homeIndex, bikes.length));
  v.innerHTML = `<div class="carousel" id="car">${bikes.map(slide).join('')}` +
    `<section class="slide add-slide"><button class="btn" data-act="addBike">+ Add another bike</button></section></div>` +
    `<div class="dots" id="dots">${[...bikes, 0].map((_, i) => `<i class="${i === homeIndex ? 'on' : ''}"></i>`).join('')}</div>`;
  const car = $('#car');
  car.scrollLeft = homeIndex * car.clientWidth;
  car.addEventListener('scroll', () => {
    const i = Math.round(car.scrollLeft / car.clientWidth);
    if (i !== homeIndex) { homeIndex = i; $$('#dots i').forEach((d, k) => d.classList.toggle('on', k === i)); }
  }, { passive: true });
}

/* ---------- rides ---------- */
const rideItem = (r, i) => {
  const b = bikeById(r.bikeId);
  return `<li data-ride="${r.id}" style="--i:${Math.min(i, 12)}"><div><b>${fmt(r.km, 1)} km</b>` +
    `<small>${dstr(r.date)}${!ridesFilter && b ? ' · ' + esc(b.name) : ''}</small>${r.note ? `<em>${esc(r.note)}</em>` : ''}</div>` +
    `<div class="r"><span>${r.avg ? fmt(r.avg, 1) + ' km/h avg' : ''}</span><span>${r.max ? fmt(r.max, 1) + ' km/h max' : ''}</span><span>${r.min ? fmtDur(r.min) : ''}</span></div></li>`;
};

function renderRides() {
  const v = $('#view');
  if (!db.bikes.length) {
    v.innerHTML = `<section class="empty fade"><h2>No bikes yet</h2><p>Add a bike first, then you can log rides.</p><button class="btn primary" data-act="addBike">Add a bike</button></section>`;
    return;
  }
  if (ridesFilter && !bikeById(ridesFilter)) ridesFilter = '';
  const s = stats(ridesFilter);
  const list = db.rides.filter(r => !ridesFilter || r.bikeId === ridesFilter)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
  v.innerHTML = `<div class="page fade">` +
    (db.bikes.length > 1 ? `<select id="filter" class="filter"><option value="">All bikes</option>${db.bikes.map(b => `<option value="${b.id}"${b.id === ridesFilter ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select>` : '') +
    `<div class="stats card">${stat(s.km, 1, 'km total')}${stat(s.count, 0, 'rides')}${stat(s.avg, 1, 'avg km/h')}${stat(s.max, 1, 'max km/h')}</div>` +
    (list.length ? `<ul class="list">${list.map(rideItem).join('')}</ul>` : `<p class="muted center">No rides yet. Tap + to add your first one.</p>`) +
    `</div><button class="fab" data-act="addRide" aria-label="Add a ride">+</button>`;
}

function rideSheet(id) {
  const r = db.rides.find(x => x.id === id) || {};
  const bikes = db.bikes.filter(b => !b.archived || b.id === r.bikeId);
  if (!bikes.length) { toast('Add a bike first'); return; }
  const def = r.bikeId || ridesFilter || (activeBikes()[homeIndex] || bikes[0]).id;
  const touched = !!(r.avg && !(r.min > 0 && Math.abs(r.avg - r.km / (r.min / 60)) < 0.06));
  openSheet(`<h3>${id ? 'Edit ride' : 'Add a ride'}</h3>` +
    `<form id="rideForm" data-id="${id || ''}" data-touched="${touched ? '1' : ''}">` +
    `<label>Bike<select name="bike">${bikes.map(b => `<option value="${b.id}"${b.id === def ? ' selected' : ''}>${esc(b.name)}</option>`).join('')}</select></label>` +
    `<label>Date<input type="date" name="date" value="${r.date || today()}" required></label>` +
    `<div class="row2"><label>Distance, km<input name="km" type="number" step="any" min="0" inputmode="decimal" value="${r.km || ''}" required></label>` +
    `<label>Time, min<input name="min" type="number" step="any" min="0" inputmode="decimal" value="${r.min || ''}"></label></div>` +
    `<div class="row2"><label>Avg speed, km/h<input name="avg" type="number" step="any" min="0" inputmode="decimal" value="${r.avg || ''}"></label>` +
    `<label>Max speed, km/h<input name="max" type="number" step="any" min="0" inputmode="decimal" value="${r.max || ''}"></label></div>` +
    `<label>Note<input name="note" maxlength="120" value="${esc(r.note || '')}" placeholder="Where did you ride?"></label>` +
    `<div class="actions">${id ? `<button type="button" class="btn danger" data-act="delRide" data-id="${id}">Delete</button>` : ''}<button class="btn primary">Save</button></div></form>`);
}

function saveRide(f) {
  const d = Object.fromEntries(new FormData(f)), id = f.dataset.id;
  const km = num(d.km), min = num(d.min), max = num(d.max);
  let avg = num(d.avg);
  if (km <= 0) { toast('Enter the distance'); return; }
  if (!avg && min > 0) avg = km / (min / 60);
  const rec = { id: id || uid(), bikeId: d.bike, date: d.date || today(), km, min, avg: +avg.toFixed(2), max, note: (d.note || '').trim(), hours: hoursOf(km, min, avg) };
  if (id) { const i = db.rides.findIndex(r => r.id === id); if (i >= 0) { rec.photos = db.rides[i].photos; db.rides[i] = rec; } } else db.rides.push(rec);
  save(); closeSheet(); toast(id ? 'Ride updated' : 'Ride added'); render();
}

/* ---------- bikes ---------- */
function renderBikes() {
  $('#view').innerHTML = `<div class="page fade">` +
    (db.bikes.length ? `<ul class="list">${db.bikes.map((b, i) => `<li data-bike-edit="${b.id}" class="${b.archived ? 'dim' : ''}" style="--i:${i}">` +
      `<div><b>${esc(b.name)}</b><small>${esc(b.model || '')}${b.archived ? ' · archived' : ''}</small></div>` +
      `<div class="r"><span>${fmt(num(b.odo0) + stats(b.id).km, 1)} km</span></div></li>`).join('')}</ul>` : `<p class="muted center">No bikes yet.</p>`) +
    `<button class="btn primary block" data-act="addBike">Add a bike</button></div>`;
}

function bikeSheet(id) {
  const b = db.bikes.find(x => x.id === id) || {};
  openSheet(`<h3>${id ? 'Edit bike' : 'Add a bike'}</h3><form id="bikeForm" data-id="${id || ''}">` +
    `<label>Name<input name="name" value="${esc(b.name || '')}" placeholder="My Rocket" maxlength="40" required></label>` +
    `<label>Model<input name="model" value="${esc(b.model || '')}" placeholder="HORH Rocket 9.1 RHD" maxlength="60"></label>` +
    `<div class="row3"><label>Wheels, inch<input name="wheel" value="${esc(b.wheel || '')}" placeholder="29" maxlength="5"></label>` +
    `<label>Frame, inch<input name="frame" value="${esc(b.frame || '')}" placeholder="21" maxlength="5"></label>` +
    `<label>Year<input name="year" value="${esc(b.year || '')}" placeholder="2025" maxlength="4"></label></div>` +
    `<label>Km already ridden before using the app<input name="odo0" type="number" step="any" min="0" inputmode="decimal" value="${b.odo0 || 0}"></label>` +
    (id ? `<label class="check"><input type="checkbox" name="archived"${b.archived ? ' checked' : ''}> Archived (hide from home, keep its history)</label>`
        : `<label class="check"><input type="checkbox" name="preset"> Fill in the parts from the HORH Rocket 9.1 RHD spec sheet</label>`) +
    `<div class="actions">${id ? `<button type="button" class="btn danger" data-act="delBike" data-id="${id}">Delete</button>` : ''}<button class="btn primary">Save</button></div></form>`);
}

function saveBike(f) {
  const d = Object.fromEntries(new FormData(f)), id = f.dataset.id;
  const rec = { name: (d.name || '').trim(), model: (d.model || '').trim(), wheel: (d.wheel || '').trim(), frame: (d.frame || '').trim(), year: (d.year || '').trim(), odo0: num(d.odo0), archived: !!d.archived };
  if (!rec.name) { toast('Give the bike a name'); return; }
  if (id) Object.assign(bikeById(id), rec);
  else {
    rec.id = uid(); rec.parts = {};
    if (d.preset) for (const k in HORH) rec.parts[k] = { model: HORH[k], note: '' };
    db.bikes.push(rec);
    homeIndex = activeBikes().length - 1;
  }
  save(); closeSheet(); toast('Saved'); render();
}

/* ---------- parts ---------- */
function partSheet(bikeId, partId) {
  const b = bikeById(bikeId), p = PARTS.find(x => x.id === partId);
  if (!b || !p) return;
  const d = (b.parts && b.parts[partId]) || {};
  openSheet(`<h3>${esc(p.name)}</h3><p class="muted">${esc(b.name)}</p>` +
    `<form id="partForm" data-bike="${bikeId}" data-part="${partId}">` +
    `<label>Model<input name="model" value="${esc(d.model || '')}" placeholder="Brand and model" maxlength="120"></label>` +
    `<label>Note<input name="note" value="${esc(d.note || '')}" placeholder="Anything worth remembering" maxlength="120"></label>` +
    `<p class="soon-line">Install date, service status and reminders for this part arrive in step 2.</p>` +
    `<div class="actions"><button class="btn primary">Save</button></div></form>`);
}
function savePart(f) {
  const b = bikeById(f.dataset.bike); if (!b) return;
  const d = Object.fromEntries(new FormData(f));
  b.parts = b.parts || {};
  b.parts[f.dataset.part] = { model: (d.model || '').trim(), note: (d.note || '').trim() };
  save(); closeSheet(); toast('Part saved'); render();
}

/* ---------- backup + placeholders ---------- */
function renderBackup() {
  $('#view').innerHTML = `<div class="page fade"><div class="card"><h3>Save a copy</h3>` +
    `<p class="muted">Your data lives only in this browser. Export a file now and then, and always before clearing browser data.</p>` +
    `<button class="btn primary block" data-act="export">Export backup</button></div>` +
    `<div class="card"><h3>Restore</h3><p class="muted">Importing replaces everything currently in the app.</p>` +
    `<label class="btn block">Choose a backup file<input type="file" id="importFile" accept="application/json,.json" hidden></label></div>` +
    `<p class="muted center">${db.bikes.length} bikes · ${db.rides.length} rides</p></div>`;
}
function exportData() {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `my-bike-backup-${today()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  toast('Backup downloaded');
}

const SOON = {
  memories: ['Ride memories', 'Add a note and up to 5 photos to the rides that matter.', 'Step 3'],
  parts: ['Parts & maintenance', 'Install dates, kilometers since service and green / yellow / red reminders for every part.', 'Step 2'],
  history: ['Maintenance history', 'Every service and replacement with date and cost, shown in rubles and converted to $ or €.', 'Step 2']
};
function renderSoon() {
  const [t, p, s] = SOON[view] || ['', '', ''];
  $('#view').innerHTML = `<section class="empty fade"><div class="soon-badge">${s}</div><h2>${t}</h2><p>${p}</p><p>This page is planned. Rides, bikes and backup already work.</p></section>`;
}

/* ---------- events ---------- */
$('#menuBtn').addEventListener('click', () => toggleMenu());
scrim.addEventListener('click', () => { toggleMenu(false); closeSheet(); });
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { toggleMenu(false); closeSheet(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.hot')) { e.preventDefault(); e.target.closest('.hot').dispatchEvent(new MouseEvent('click', { bubbles: true })); }
});

document.addEventListener('click', e => {
  const t = e.target;
  const a = t.closest('[data-act]');
  if (a) {
    const act = a.dataset.act;
    if (act === 'addBike') bikeSheet();
    else if (act === 'addRide') rideSheet();
    else if (act === 'export') exportData();
    else if (act === 'delRide') {
      if (confirm('Delete this ride?')) { db.rides = db.rides.filter(r => r.id !== a.dataset.id); save(); closeSheet(); render(); toast('Ride deleted'); }
    } else if (act === 'delBike') {
      if (confirm('Delete this bike and all of its rides?')) {
        const id = a.dataset.id;
        db.bikes = db.bikes.filter(b => b.id !== id); db.rides = db.rides.filter(r => r.bikeId !== id);
        homeIndex = 0; save(); closeSheet(); render(); toast('Bike deleted');
      }
    }
    return;
  }
  const v = t.closest('[data-view]'); if (v) { go(v.dataset.view); return; }
  const h = t.closest('.hot'); if (h) { const s = h.closest('.slide'); if (s) partSheet(s.dataset.bike, h.dataset.part); return; }
  const r = t.closest('[data-ride]'); if (r) { rideSheet(r.dataset.ride); return; }
  const be = t.closest('[data-bike-edit]'); if (be) { bikeSheet(be.dataset.bikeEdit); return; }
});

document.addEventListener('submit', e => {
  e.preventDefault();
  const f = e.target;
  if (f.id === 'rideForm') saveRide(f);
  else if (f.id === 'bikeForm') saveBike(f);
  else if (f.id === 'partForm') savePart(f);
});

// average speed fills itself from distance and time until you type your own
document.addEventListener('input', e => {
  const f = e.target.form;
  if (!f || f.id !== 'rideForm') return;
  const n = e.target.name;
  if (n === 'avg') { f.dataset.touched = '1'; return; }
  if (n === 'km' || n === 'min') {
    const km = num(f.km.value), min = num(f.min.value);
    if (km > 0 && min > 0 && !f.dataset.touched) f.avg.value = (km / (min / 60)).toFixed(1);
  }
});

document.addEventListener('change', e => {
  if (e.target.id === 'filter') { ridesFilter = e.target.value; render(); return; }
  if (e.target.id === 'importFile') {
    const file = e.target.files[0]; if (!file) return;
    const rd = new FileReader();
    rd.onload = () => {
      try {
        const d = JSON.parse(rd.result);
        if (!d || !Array.isArray(d.bikes) || !Array.isArray(d.rides)) throw new Error('bad');
        if (!confirm(`Replace the current data with ${d.bikes.length} bikes and ${d.rides.length} rides from this file?`)) return;
        d.settings = d.settings || { maxPhotos: 5 };
        db = d; save(); homeIndex = 0; toast('Backup restored'); render();
      } catch (err) { toast('That file is not a valid backup'); }
    };
    rd.readAsText(file);
  }
});

go('home');

if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(()=>{});
