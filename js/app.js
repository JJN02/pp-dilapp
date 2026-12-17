/* PP Dilapp: site photo condition records on a phone. */
{
const APP_VERSION = 'v48 (17 Dec 2026)';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const E = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const LS = { get: (k, d = '') => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };
if (!LS.get('pp_device')) LS.set('pp_device', DB.uid());
const DEVICE = LS.get('pp_device');
const now = () => new Date().toISOString();
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'lib/pdf.worker.min.js';

const S = { pid: LS.get('pp_project') || null, job: null, tab: LS.get('pp_tab', 'capture'), capB: null, capL: null, cur: null, manualDir: null, viewer: null, selPhoto: null, repB: null };
const me = () => LS.get('pp_me');

/* ---------- ui helpers ---------- */
function toast(msg, ms = 2600) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.append(t); setTimeout(() => t.remove(), ms); }
let busyEl = null;
function busy(msg) { if (!busyEl) { busyEl = document.createElement('div'); busyEl.className = 'busy'; busyEl.innerHTML = '<div class="spin"></div><div class="msg"></div>'; document.body.append(busyEl); } busyEl.querySelector('.msg').textContent = msg || 'Working…'; }
function done() { if (busyEl) { busyEl.remove(); busyEl = null; } }
function sheet(html, o = {}) {
  const bg = document.createElement('div'); bg.className = 'sheetbg';
  bg.innerHTML = `<div class="sheet ${o.full ? 'full' : ''}">${html}</div>`;
  document.body.append(bg);
  // close on a tap outside only when the press also started outside: on a PC a drag or text selection that ends off the sheet, or a pick in a drop-down list, must not close it
  if (!o.full && !o.modal) { let downBg = false; bg.addEventListener('pointerdown', e => { downBg = e.target === bg; }); bg.addEventListener('click', e => { if (e.target === bg && downBg) close(); downBg = false; }); }
  function close() { bg.remove(); o.onClose && o.onClose(); }
  bg.close = close; return bg;
}
// print scale for each photo plan sheet: one common scale for the set, with a per-plan override
const SCALE_OPTS = Maps.SCALES.filter(n => n >= 50);
function pdfScales(b, sheets) {
  return new Promise(res => {
    const scaled = sheets.filter(x => Maps.mPerPx(x.plan));
    const common = Maps.commonScale(scaled.map(x => x.plan));
    const setN = () => b.pdfScale === 'fit' ? null : (b.pdfScale && b.pdfScale !== 'auto' ? +b.pdfScale : common);
    const optList = (sel, extra) => extra + SCALE_OPTS.map(n => `<option value="${n}" ${String(sel) === String(n) ? 'selected' : ''}>1:${n}</option>`).join('');
    const s = sheet(`<h3>Plan scales (A3)</h3>
      <label class="f">Scale for the whole set</label>
      <select id="setsc">${optList(b.pdfScale || 'auto', `<option value="auto" ${!b.pdfScale || b.pdfScale === 'auto' ? 'selected' : ''}>Auto, same for all levels${common ? ` (1:${common})` : ''}</option><option value="fit" ${b.pdfScale === 'fit' ? 'selected' : ''}>Fit each sheet (scales differ)</option>`)}</select>
      <label class="f" style="margin-top:10px">Photo marker size</label>
      <select id="mks"><option value="small" ${b.markerSize !== 'normal' ? 'selected' : ''}>Small (best where photos are close together)</option><option value="normal" ${b.markerSize === 'normal' ? 'selected' : ''}>Normal</option></select>
      <div id="rows" style="margin-top:10px"></div>
      <div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-a="no">Cancel</button><button class="btn pri" data-a="ok">Make PDF</button></div>`, { onClose: () => res(false) });
    const draw = () => {
      const N = setN();
      $('#rows', s).innerHTML = sheets.map((x, i) => {
        const pl = x.plan, has = !!Maps.mPerPx(pl), use = has ? (pl.pdfScale || N) : null, fit = has ? Maps.fitScale(pl) : null;
        const warn = use && !Maps.fits(pl, use) ? `<div style="color:#c62828;font-size:13px">Too big for the sheet at 1:${use}: it will be cropped. 1:${fit} fits. <a href="#" data-fix="${i}">Use 1:${fit} for this plan</a></div>` : '';
        return `<div style="padding:8px 0;border-top:1px solid #e3e7ec"><div class="row"><div class="grow"><b>${E(x.level.name)}</b><div class="muted" style="font-size:13px">${has ? (use ? `1:${use}${pl.pdfScale ? ' (own scale)' : ''}` : 'fitted to the sheet') : 'no scale set on this plan: fitted to the sheet'}</div></div>
          ${has ? `<select data-ps="${i}" style="width:42%">${optList(pl.pdfScale || '', `<option value="">Same as the set${N ? ` (1:${N})` : ''}</option>`)}</select>` : ''}</div>${warn}</div>`;
      }).join('');
      $$('[data-ps]', s).forEach(el => el.onchange = async () => { const pl = sheets[+el.dataset.ps].plan; pl.pdfScale = el.value ? +el.value : null; await save('plans', pl); draw(); });
      $$('[data-fix]', s).forEach(el => el.onclick = async e => { e.preventDefault(); const pl = sheets[+el.dataset.fix].plan; pl.pdfScale = Maps.fitScale(pl); await save('plans', pl); draw(); });
    };
    $('#setsc', s).onchange = async e => { b.pdfScale = e.target.value; await save('buildings', b); draw(); };
    $('#mks', s).onchange = async e => { b.markerSize = e.target.value; await save('buildings', b); };
    draw();
    s.querySelector('[data-a=no]').onclick = () => { s.remove(); res(false); };
    s.querySelector('[data-a=ok]').onclick = () => {
      const N = setN();
      Maps.applyScales(b, sheets);
      s.remove(); res(true);
    };
  });
}
function ask(msg, okLabel = 'OK', danger) {
  return new Promise(res => {
    const s = sheet(`<h3>${E(msg)}</h3><div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn" data-a="no">Cancel</button><button class="btn ${danger ? 'red' : 'pri'}" data-a="ok">${E(okLabel)}</button></div>`, { onClose: () => res(false) });
    s.querySelector('[data-a=no]').onclick = () => { s.remove(); res(false); };
    s.querySelector('[data-a=ok]').onclick = () => { s.remove(); res(true); };
  });
}
function pickFile(accept, capture) {
  return new Promise(res => {
    const i = document.createElement('input'); i.type = 'file'; i.accept = accept || '';
    if (capture) i.setAttribute('capture', 'environment');
    i.style.display = 'none'; document.body.append(i);
    let settled = false;
    i.onchange = () => { settled = true; res(i.files[0] || null); i.remove(); };
    window.addEventListener('focus', () => setTimeout(() => { if (!settled && !i.files.length) { /* keep waiting: iOS fires focus early */ } }, 1500), { once: true });
    i.click();
  });
}
function loadImg(blob) { return new Promise((res, rej) => { const u = URL.createObjectURL(blob); const im = new Image(); im.onload = () => { res(im); setTimeout(() => URL.revokeObjectURL(u), 5000); }; im.onerror = rej; im.src = u; }); }
async function downscale(blob, max, q = 0.84) {
  const im = await loadImg(blob);
  const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return { canvas: c, w: c.width, h: c.height, blob: await canvasBlob(c, 'image/jpeg', q) };
}
async function shareFile(blob, name, info = '') {
  const file = new File([blob], name, { type: blob.type || 'application/octet-stream' });
  const url = URL.createObjectURL(blob);
  const ua = navigator.userAgent, mobile = /iPhone|iPad|iPod|Android/i.test(ua) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(ua));
  const canShare = mobile && navigator.canShare && navigator.canShare({ files: [file] });
  const s = sheet(`<h3>${E(name)}</h3><p class="muted">${(blob.size / 1048576).toFixed(1)} MB ready.${mobile ? '' : ' Download it, then email it or save it to OneDrive. On the phone, tap Import file and pick it from Mail\'s attachment (Save to Files) or from OneDrive.'}</p>${info}
    <div class="row" style="margin-top:12px">${canShare ? '<button class="btn pri grow" data-a="share">Share / Save to Files…</button>' : ''}<a class="btn ${canShare ? '' : 'pri '}grow" style="text-align:center;text-decoration:none" href="${url}" download="${E(name)}" data-a="dl">Download</a></div>
    <button class="btn block" style="margin-top:8px" data-a="close">Done</button>`);
  const sb = s.querySelector('[data-a=share]');
  if (sb) sb.onclick = async () => { try { await navigator.share({ files: [file], title: name }); } catch (e) { if (e.name !== 'AbortError') { toast('Sharing not available here, downloading instead'); s.querySelector('[data-a=dl]').click(); } } };
  s.querySelector('[data-a=close]').onclick = () => s.close();
  $$('[data-copy]', s).forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied'); } catch (e) { toast(b.dataset.copy); } });
}
const fname = s => String(s || '').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim();
// short file names (long OneDrive paths stop Word opening a file): job number first, then a shortened title
const ABBR = { storey: 'St', storeys: 'St', residential: 'Res', residence: 'Res', house: 'Hse', apartment: 'Apt', apartments: 'Apts', building: 'Bldg', buildings: 'Bldgs', commercial: 'Comm', hotel: 'Htl', street: 'St', road: 'Rd', avenue: 'Ave', terrace: 'Tce', north: 'N', south: 'S', east: 'E', west: 'W', 'north-east': 'NE', 'north-west': 'NW', 'south-east': 'SE', 'south-west': 'SW', units: 'Units', carpark: 'Cpk', neighbours: 'Nbrs', the: '', and: '&', of: '' };
const shortTitle = (t, max = 24) => { let o = String(t || '').split(/\s+/).map(w => { const k = w.toLowerCase().replace(/[(),]/g, ''); return k in ABBR ? ABBR[k] : w.replace(/[(),]/g, ''); }).filter(Boolean).join(' ').replace(/\b(\d+) St\b/g, '$1St'); return o.length > max ? o.slice(0, max).trim() : o; };
const repAbbr = t => (String(t || 'Building Condition Report').match(/[A-Za-z]+/g) || []).filter(w => !/^(of|and|the)$/i.test(w)).map(w => w[0].toUpperCase()).join('');
// short address for file names: "165 Leichhardt Street, Spring Hill" -> "165 Leichhardt", "3/62 Astor Tce" -> "3-62 Astor"
const shortAddr = a => { const t = String(a || '').split(',')[0].replace(/\//g, '-').split(/\s+/).filter(Boolean); const i = t.findIndex(w => /\d/.test(w)); if (i < 0) return ''; const nx = t.slice(i + 1).find(w => !/\d/.test(w)); return [t[i], nx].filter(Boolean).join(' '); };
const bShort = b => shortAddr(b.address) || b.name;
const shortName = (P, title, rest) => fname([P.projectNo, shortTitle(title), rest].filter(Boolean).join(' '));

/* ---------- tips: shown until "Got it" on this phone ---------- */
function tip(key, html) { return LS.get('pp_tip_' + key) ? '' : `<div class="warnbox" data-tipbox="${key}" style="margin:6px 8px;padding:8px 10px;font-size:13px;background:#eef5fc;border-color:#b9d3ec;color:#123">💡 ${html} <button class="btn sm" data-gotit="${key}" style="margin-left:6px">Got it</button></div>`; }
document.addEventListener('click', e => { const b = e.target.closest && e.target.closest('[data-gotit]'); if (!b) return; LS.set('pp_tip_' + b.dataset.gotit, '1'); const x = document.querySelector(`[data-tipbox="${b.dataset.gotit}"]`); if (x) x.remove(); });
/* ---------- data ---------- */
// full-size image of a photo (jobs keep only thumbnails in memory)
async function photoBlob(p) { if (!p) return null; if (p.blob) return p.blob; const r = await DB.get('photos', p.id); return r ? r.blob || null : null; }
window.photoBlob = photoBlob;
// one object URL per thumbnail, released when the thumbnail changes
const THUMBS = new Map();
function thumbURL(p) { const b = p.thumb; if (!b) return ''; const c = THUMBS.get(p.id); if (c && c.b === b) return c.u; if (c) URL.revokeObjectURL(c.u); const u = URL.createObjectURL(b); THUMBS.set(p.id, { b, u }); return u; }
async function loadJob(pid) {
  const project = await DB.get('projects', pid);
  if (!project) { S.job = null; return null; }
  const [buildings, levels, plans] = await Promise.all(['buildings', 'levels', 'plans'].map(s => DB.byProject(s, pid)));
  const photos = await DB.photosLight(pid);
  buildings.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  levels.sort((a, b) => a.order - b.order);
  for (const p of photos) if (/^significant/i.test(p.condition || '')) p.condition = 'Major defect'; // renamed in v42
  S.job = { project, buildings, levels, plans, photos };
  number();
  return S.job;
}
function number() {
  const J = S.job; if (!J) return;
  const lo = new Map(J.levels.map(l => [l.id, (l.noReport ? 1e6 : 0) + (l.order ?? 0)]));
  for (const b of J.buildings) {
    const ps = J.photos.filter(p => p.buildingId === b.id).sort((x, y) => (lo.get(x.levelId) ?? 0) - (lo.get(y.levelId) ?? 0) || (x.seq ?? 0) - (y.seq ?? 0) || String(x.takenAt).localeCompare(String(y.takenAt)));
    if (!b.numLock) { ps.forEach((p, i) => { p.num = i + 1; }); continue; }
    // locked (after issue): locked photos keep their number; anything new goes on the end, in the order it was taken
    let n = Math.max(0, ...ps.map(p => p.lockedNum || 0));
    ps.forEach(p => { if (p.lockedNum) p.num = p.lockedNum; });
    ps.filter(p => !p.lockedNum).sort((x, y) => (x.seq ?? 0) - (y.seq ?? 0) || String(x.takenAt).localeCompare(String(y.takenAt))).forEach(p => { p.num = ++n; });
  }
}
// in a locked building, fix the numbers of photos added since the last issue. Done when the report or PDF is made (the issue),
// not on each phone, so two people adding photos on a revisit never claim the same number.
async function freezeLocked() {
  const j = J(); if (!j) return;
  for (const b of j.buildings.filter(b => b.numLock)) for (const p of j.photos.filter(p => p.buildingId === b.id && !p.lockedNum)) { p.lockedNum = p.num; await save('photos', p); }
}
async function save(store, obj) { obj.updatedAt = now(); obj.projectId = obj.projectId || S.pid; await DB.put(store, obj); return obj; }
const J = () => S.job;
const bById = id => J().buildings.find(b => b.id === id);
const lById = id => J().levels.find(l => l.id === id);
const planOf = l => l && J().plans.find(p => p.id === l.planId);
const photoPlanId = (p, l) => Maps.photoPlanId(p, l || lById(p.levelId));
const levelSheets = (l, photos) => Maps.levelSheets(J(), l, photos);
const levelsOf = bid => J().levels.filter(l => l.buildingId === bid).sort((a, b) => a.order - b.order);
// levels ticked "In report" on the Buildings tab, and the photos that go in the report
const repLevels = bid => levelsOf(bid).filter(l => !l.noReport);
const repPhotos = bid => { const off = new Set(J().levels.filter(l => l.noReport).map(l => l.id)); return J().photos.filter(p => p.buildingId === bid && p.include !== false && !off.has(p.levelId)); };

/* ---------- shell ---------- */
const main = $('#main');
function setHeader(title, btn) {
  $('#hdrTitle').textContent = title;
  const b = $('#hdrBtn'); b.hidden = !btn; if (btn) { b.textContent = btn.label; b.onclick = btn.onClick; }
}
$$('#tabs button').forEach(b => b.onclick = () => { S.tab = b.dataset.tab; LS.set('pp_tab', S.tab); render(); });
async function render() {
  if (S.viewer) { S.viewer.destroy(); S.viewer = null; }
  stopCompass(); if (REC) try { REC.abort(); } catch (x) {}
  if (!S.pid || !J()) { $('#tabs').hidden = true; return renderProjects(); }
  $('#tabs').hidden = false;
  $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === S.tab));
  setHeader(J().project.name, { label: 'Jobs', onClick: () => { S.pid = null; LS.set('pp_project', ''); render(); } });
  ({ capture: renderCapture, plans: renderPlans, photos: renderPhotos, report: renderReport })[S.tab]();
}

/* ---------- projects ---------- */
async function renderProjects() {
  setHeader('Jobs', { label: 'Settings', onClick: settingsSheet });
  const ps = (await DB.all('projects')).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  main.innerHTML = `<div class="pad">
    ${!me() ? `<div class="warnbox">Add your name in <b>Settings</b> first. It goes on your photos and tells the team which levels are yours.</div>` : ''}
    <div class="row" style="margin-bottom:12px"><button class="btn pri grow" data-a="new">New job</button><button class="btn grow" data-a="imp" style="line-height:1.15">Import file<br><span class="muted" style="font-size:11px;font-weight:400">Backups, team photos, job setups or polished wording</span></button></div>
    <div class="card list">${ps.length ? ps.map(p => `<div class="it"><div class="grow"><b>${E(p.name)}</b><div class="muted">${E(p.client || '')} ${p.projectNo ? '· ' + E(p.projectNo) : ''}</div></div><button class="btn sm" data-open="${p.id}">Open</button></div>`).join('') : '<div class="empty">No jobs yet. Start a new job, or open a job file the job lead shared with you.</div>'}</div>
    <p class="muted">Everything is stored on this phone only. Add this page to your Home Screen (Share › Add to Home Screen) so iOS keeps the data and the app works offline.</p><p class="muted" style="text-align:center">App version ${APP_VERSION}</p></div>`;
  main.querySelector('[data-a=new]').onclick = newProject;
  main.querySelector('[data-a=imp]').onclick = importFile;
  $$('[data-open]', main).forEach(b => b.onclick = () => openProject(b.dataset.open));
}
async function openProject(id) { S.pid = id; LS.set('pp_project', id); await loadJob(id); S.capB = null; S.capL = null; S.cur = null; render(); setTimeout(safetyChecks, 600); }
async function newProject() {
  const s = sheet(`<h2>New job</h2>
    <label class="f">Job name</label><input type="text" id="np_name" placeholder="157-163 Leichhardt St neighbours">
    <label class="f">Development site (the works next door)</label><input type="text" id="np_site" placeholder="157-163 Leichhardt Street, Spring Hill">
    <label class="f">Client</label><input type="text" id="np_client">
    <label class="f">Projex project no.</label><input type="text" id="np_no">
    <div class="row" style="margin-top:14px"><button class="btn grow" data-a="c">Cancel</button><button class="btn pri grow" data-a="ok">Create</button></div>`);
  s.querySelector('[data-a=c]').onclick = () => s.close();
  s.querySelector('[data-a=ok]').onclick = async () => {
    const name = $('#np_name', s).value.trim() || 'New job';
    const p = { id: DB.uid(), name, site: $('#np_site', s).value.trim(), address: '', client: $('#np_client', s).value.trim(), projectNo: $('#np_no', s).value.trim(),
      reportType: 'Building Condition Report', inspectionDate: todayISO(), author: me(), rev: 'A', team: me() ? [me()] : [], leadName: me(), leadEmail: '', createdAt: now() };
    p.projectId = p.id;
    await save('projects', p); DB.persist(); s.remove();
    S.tab = 'plans'; LS.set('pp_tab', 'plans'); openProject(p.id);
  };
}
const Staff = {
  data() { try { return JSON.parse(LS.get('pp_staff', '') || 'null'); } catch (e) { return null; } },
  list() { const d = this.data(); return d && Array.isArray(d.staff) ? d.staff : []; },
  find(name) { const n = String(name || '').trim().toLowerCase(); return n ? this.list().find(x => x.name.toLowerCase() === n) || null : null; },
  initials(name) { const x = this.find(name); return x && x.initials ? x.initials : ''; },
  // title for the report sign-off: the signature block's title where there is one, else the staff list title
  title(name) { const x = this.find(name); return x ? (x.signTitle || x.title || '') : ''; },
  email(name) { const x = this.find(name); return x && x.email ? x.email : ''; },
  quals(name) { const x = this.find(name); return x && x.quals ? x.quals : ''; },
  signature(name) { const x = this.find(name); return x && x.signature ? x.signature : null; },
  refreshList() {
    let dl = document.getElementById('ppstaff'); if (!dl) { dl = document.createElement('datalist'); dl.id = 'ppstaff'; document.body.append(dl); }
    dl.innerHTML = this.list().map(x => `<option value="${E(x.name)}">${E(x.title || '')}</option>`).join('');
    const more = (id, vals) => { let d = document.getElementById(id); if (!d) { d = document.createElement('datalist'); d.id = id; document.body.append(d); } d.innerHTML = [...new Set(vals.filter(Boolean))].sort().map(v => `<option value="${E(v)}">`).join(''); };
    more('pptitles', this.list().flatMap(x => [x.title, x.signTitle]));
    more('ppemails', this.list().map(x => x.email));
    more('ppquals', this.list().map(x => x.quals));
  },
  async load() {
    const f = await pickFile('.json,application/json,text/plain');
    if (!f) return false;
    try {
      const d = JSON.parse(await f.text());
      if (d.app !== 'pp-dilapp' || d.kind !== 'staff' || !Array.isArray(d.staff)) throw new Error('Not a PP staff file');
      LS.set('pp_staff', JSON.stringify(d)); this.refreshList();
      toast(`Staff list loaded: ${d.staff.length} people${d.version ? ' (' + d.version + ')' : ''}`, 3500); return true;
    } catch (e) { toast('Could not load the staff file: ' + e.message, 5000); return false; }
  }
};
window.Staff = Staff;
function settingsSheet() {
  const s = sheet(`<h2>Settings (this phone)</h2><p class="muted">App version ${APP_VERSION}</p>
    <label class="f">Your name</label><input type="text" id="st_me" list="ppstaff" value="${E(me())}" placeholder="Your full name">
    <label class="f">PP staff list</label><div class="row"><div class="grow muted">${Staff.list().length ? `${Staff.list().length} people${Staff.data().version ? ', ' + E(Staff.data().version) : ''}` : 'Not loaded. Load the PP staff file once on this phone.'}</div><button class="btn sm" data-a="stf">${Staff.list().length ? 'Replace' : 'Load file'}</button></div>
    <label class="f">Compass declination (degrees east). Brisbane is about 11.</label><input type="number" id="st_dec" value="${E(LS.get('pp_decl', '11'))}" step="0.1">
    <label class="f">Tips</label><button class="btn sm" data-a="tips">Show tips again</button>
    <p class="muted">Voice notes are tidied on the phone (units, filler words, capitals). Send the wording file from the Report tab to Claude for a full professional polish, then import it back.</p>
    <div class="row" style="margin-top:12px"><button class="btn pri grow" data-a="ok">Save</button></div>`);
  s.querySelector('[data-a=tips]').onclick = () => { Object.keys(localStorage).filter(k => k.startsWith('pp_tip_')).forEach(k => localStorage.removeItem(k)); LS.set('pp_postip', '0'); toast('Tips will show again'); s.close(); render(); };
  s.querySelector('[data-a=stf]').onclick = async () => { if (await Staff.load()) { s.close(); settingsSheet(); } };
  s.querySelector('[data-a=ok]').onclick = () => {
    LS.set('pp_me', $('#st_me', s).value.trim()); LS.set('pp_decl', $('#st_dec', s).value || '11');
    s.close(); render();
  };
}

/* ---------- compass ---------- */
// Battery: the compass only listens while it is switched on, the Capture screen is showing and the app is in front.
// Screen updates are limited to one per frame and only when the heading moves by half a degree or more.
// It switches itself off after 5 minutes with no taps.
const C = { on: false, want: false, granted: false, mag: null, pitch: null, handler: null, drawn: null, raf: 0, idle: 0 };
function compassIdle() { clearTimeout(C.idle); if (C.want) C.idle = setTimeout(() => { C.want = false; stopCompass(); C.mag = null; if (S.tab === 'capture') render(); toast('Compass switched off to save battery'); }, 5 * 60e3); }
document.addEventListener('pointerdown', () => { if (C.want) compassIdle(); }, { passive: true });
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopCompass(); if (typeof REC !== 'undefined' && REC) try { REC.abort(); } catch (x) {} } else if (C.want && S.tab === 'capture' && S.viewer) startCompass(); });
async function startCompass() {
  if (C.on) return true;
  try {
    if (!C.granted && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
      const r = await DeviceOrientationEvent.requestPermission();
      if (r !== 'granted') { toast('Compass permission was not given. Drag the arrow to set direction.'); return false; }
    }
  } catch (e) { toast('Compass unavailable: ' + e.message); return false; }
  C.granted = true;
  C.handler = e => {
    let hdg = null;
    if (e.webkitCompassHeading != null && !isNaN(e.webkitCompassHeading)) hdg = e.webkitCompassHeading;
    else if (e.absolute && e.alpha != null) hdg = cameraHeading(e.alpha, e.beta, e.gamma);
    if (hdg == null) return;
    C.mag = smooth(C.mag, hdg); C.pitch = e.beta != null ? e.beta - 90 : null;
    if (C.drawn != null && Math.abs(((C.mag - C.drawn + 540) % 360) - 180) < 0.5) return;
    if (C.raf) return;
    C.raf = requestAnimationFrame(() => {
      C.raf = 0; C.drawn = C.mag;
      if (S.viewer && S.manualDir == null) S.viewer.redraw();
      const r = $('#compassRead'); if (r) r.textContent = `${Math.round(trueBearing())}° ${Maps.compassName(trueBearing())}`;
    });
  };
  if ('ondeviceorientationabsolute' in window) window.addEventListener('deviceorientationabsolute', C.handler);
  else window.addEventListener('deviceorientation', C.handler);
  C.on = true; return true;
}
function stopCompass() { if (C.handler) { window.removeEventListener('deviceorientationabsolute', C.handler); window.removeEventListener('deviceorientation', C.handler); } if (C.raf) cancelAnimationFrame(C.raf); C.raf = 0; C.drawn = null; C.on = false; C.handler = null; }
function smooth(prev, v) { if (prev == null) return v; let d = ((v - prev + 540) % 360) - 180; return (prev + d * 0.25 + 360) % 360; }
function cameraHeading(a, b, g) {
  const r = Math.PI / 180, cA = Math.cos(a * r), sA = Math.sin(a * r), cB = Math.cos(b * r), sB = Math.sin(b * r), cG = Math.cos(g * r), sG = Math.sin(g * r);
  const m13 = cA * sG + cG * sA * sB, m23 = sA * sG - cA * sB * cG, m33 = cB * cG;
  let x, y;
  if (Math.abs(m33) > 0.85) { x = -cB * sA; y = cA * cB; } else { x = -m13; y = -m23; }
  return (Math.atan2(x, y) / r + 360) % 360;
}
function trueBearing(level) { const l = level || lById(S.capL); return Maps.norm((C.mag || 0) + parseFloat(LS.get('pp_decl', '11') || 0) + ((l && l.compassOffset) || 0)); }
function liveDir() { const l = lById(S.capL), p = planOf(l); if (S.manualDir != null) return S.manualDir; if (C.on && C.mag != null && p) return Maps.screenFromBearing(p, trueBearing(l)); return null; }

/* ---------- capture ---------- */
async function renderCapture() {
  const j = J();
  if (!j.buildings.length) { main.innerHTML = `<div class="empty">No buildings yet.<br><br><button class="btn pri" id="gob">Set up buildings and levels</button></div>`; $('#gob').onclick = () => { S.tab = 'plans'; render(); }; return; }
  const mine = me();
  if (!S.capB || !bById(S.capB)) S.capB = (j.levels.find(l => l.assignee && l.assignee === mine) || {}).buildingId || j.buildings[0].id;
  const lv = levelsOf(S.capB);
  if (!S.capL || !lv.find(l => l.id === S.capL)) S.capL = ((mine && (lv.find(l => l.assignee === mine && l.planId) || lv.find(l => l.assignee === mine))) || lv.find(l => l.planId) || lv[0] || {}).id;
  const level = lById(S.capL), plan = planOf(level);
  const count = j.photos.filter(p => p.levelId === S.capL).length;
  main.innerHTML = `<div id="cap">
    <div class="sel"><select id="selB">${j.buildings.map(b => `<option value="${b.id}" ${b.id === S.capB ? 'selected' : ''}>${E(b.name)}</option>`).join('')}</select>
      <select id="selL">${lv.map(l => `<option value="${l.id}" ${l.id === S.capL ? 'selected' : ''}>${E(l.name)}${l.assignee ? ' · ' + E(l.assignee) : ''}${l.assignee && l.assignee === mine ? ' (you)' : ''}</option>`).join('')}</select><button class="btn sm" id="lvMore" aria-label="Level options">⋯</button></div>
    ${tip('capture', 'Pick the level, tap where you are standing on the plan, check the red arrow points the way the camera faces (drag it if not), then tap <b>Photo</b>. Describe it by voice or typing after.')}
    ${level && level.assignee && mine && level.assignee !== mine ? `<div class="warnbox" style="margin:4px 8px;padding:6px 10px;font-size:13px">${E(level.name)} is assigned to <b>${E(level.assignee)}</b>. Photos you take here are still saved as yours.</div>` : ''}
    <div id="capView" style="flex:1;position:relative">${plan ? '' : `<div class="empty">No plan for this level yet.<br><br><button class="btn pri" id="setPlan">Add plan (photo of evacuation diagram, PDF, image or grid)</button><br><br><span class="muted">You can still take photos now and place them later.</span></div>`}</div>
    <div class="bar"><button class="round ${C.want ? "on" : ""}" id="cmp" aria-label="Compass"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/></svg></button>
      <div class="compassread" id="compassRead">${S.manualDir != null ? 'manual' : C.want ? '…' : 'compass off'}</div>
      <button class="shoot" id="shoot"><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/></svg>Photo ${nextNum()}</button>
      <button class="round" id="calib" aria-label="Calibrate compass" title="Compass correction"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3v4M12 17v4M3 12h4M17 12h4"/><circle cx="12" cy="12" r="3"/></svg></button></div></div>`;
  $('#selB').onchange = e => { S.capB = e.target.value; S.capL = null; S.cur = null; S.manualDir = null; render(); };
  $('#selL').onchange = async e => {
    const l = lById(e.target.value);
    if (l && l.assignee && mine && l.assignee !== mine && !(await ask(`${l.name} is assigned to ${l.assignee}. Take photos on this level anyway?`, 'Yes, use this level'))) { e.target.value = S.capL; return; }
    S.capL = e.target.value; S.cur = null; S.manualDir = null; render();
  };
  if ($('#setPlan')) $('#setPlan').onclick = () => planWizard(level);
  $('#lvMore').onclick = () => quickLevelSheet(level);
  $('#cmp').onclick = async () => { if (C.want) { C.want = false; stopCompass(); C.mag = null; clearTimeout(C.idle); } else { S.manualDir = null; C.want = await startCompass(); compassIdle(); } render(); };
  $('#calib').onclick = () => calibrateSheet(level);
  $('#shoot').onclick = () => shoot();
  if (plan) {
    const img = await Maps.raster(plan);
    const levelPhotos = () => J().photos.filter(p => p.levelId === S.capL && photoPlanId(p, level) === plan.id);
    S.viewer = new Viewer($('#capView'), {
      hint: S.anchoring ? '' : S.sameSpot && S.cur ? 'Same spot as the last photo? If you have moved, tap your new position on the plan.' : S.cur ? '' : 'Tap where you are standing. Aim the phone (compass on) or drag the arrow tip to set the direction.',
      draw: (svg, v) => {
        Maps.drawMarkersSVG(svg, v, levelPhotos(), { dim: true, selectedId: S.selPhoto });
        if (plan.gps) { const [ax, ay] = v.toS(plan.gps.u, plan.gps.v); svgEl(svg, 'path', { d: `M${ax},${ay} l0,-22 l14,6 l-14,6`, fill: '#2a9d5c', stroke: '#1d6e40', 'stroke-width': 1.5 }); }
        if (S.cur && S.gpsAcc && Maps.mPerPx(plan)) { const [x, y] = v.toS(S.cur.u, S.cur.v); const r = S.gpsAcc / Maps.mPerPx(plan) * v.s; svgEl(svg, 'circle', { cx: x, cy: y, r: Math.max(r, 18), fill: 'rgba(42,157,92,.10)', stroke: '#2a9d5c', 'stroke-width': 1.5, 'stroke-dasharray': '6 4' }); }
        if (S.cur) {
          const d = liveDir();
          const [x, y] = v.toS(S.cur.u, S.cur.v);
          svgEl(svg, 'circle', { cx: x, cy: y, r: 16, fill: 'rgba(0,93,170,.18)', stroke: BLUE, 'stroke-width': 2 });
          svgEl(svg, 'circle', { cx: x, cy: y, r: 4, fill: BLUE });
          if (d != null) {
            const a = d * Math.PI / 180, tx = x + Math.sin(a) * 70, ty = y - Math.cos(a) * 70;
            svgEl(svg, 'line', { x1: x, y1: y, x2: tx, y2: ty, stroke: BLUE, 'stroke-width': 4, 'stroke-linecap': 'round' });
            svgEl(svg, 'circle', { cx: tx, cy: ty, r: 11, fill: '#fff', stroke: BLUE, 'stroke-width': 3 });
            // view cone
            const a1 = a - 0.5, a2 = a + 0.5;
            svgEl(svg, 'path', { d: `M${x},${y} L${x + Math.sin(a1) * 110},${y - Math.cos(a1) * 110} A110,110 0 0 1 ${x + Math.sin(a2) * 110},${y - Math.cos(a2) * 110} Z`, fill: 'rgba(0,93,170,.12)' });
          }
        }
      },
      handles: () => { if (!S.cur) return []; const d = liveDir() ?? 0; const v = S.viewer; const [x, y] = v.toS(S.cur.u, S.cur.v); const a = d * Math.PI / 180; const [u, w] = v.toU(x + Math.sin(a) * 70, y - Math.cos(a) * 70); return [{ u, v: w, r: 30 }]; },
      onHandleMove: (i, u, w) => { const v = S.viewer; const [x, y] = v.toS(S.cur.u, S.cur.v); const [tx, ty] = v.toS(u, w); S.manualDir = Maps.norm(Math.atan2(tx - x, -(ty - y)) * 180 / Math.PI); const r = $('#compassRead'); if (r) r.textContent = 'manual'; },
      onTap: (u, v) => { S.cur = { u, v }; S.gpsAcc = null; S.sameSpot = false; S.viewer.setHint(''); }
    });
    S.viewer.setImage(img, plan.w, plan.h);
    if (S.cur) S.viewer.redraw();
    const gb = document.createElement('button'); gb.type = 'button'; gb.className = 'gpsbtn' + (plan.gps ? '' : ' warn');
    gb.innerHTML = plan.gps ? '◎ GPS' : '◎ Set GPS anchor';
    gb.onclick = e => { e.stopPropagation(); gpsSheet(level, plan); };
    gb.addEventListener('pointerdown', e => e.stopPropagation());
    $('#capView').append(gb);
    if (S.anchoring) { S.viewer.setHint('Tap the exact spot you are standing on (for example the middle of the driveway or the front door), then tap Record anchor.'); anchorBar(plan); }
  }
  if (C.wasOn) C.wasOn = false;
  if (C.want && plan && !document.hidden) startCompass();
}
/* ---------- GPS (optional) ----------
   A plan is tied to real coordinates by one anchor: the user stands at a recognisable spot, taps it on the plan and records GPS there.
   With the plan's scale and north, any later GPS reading can then be placed on the plan. GPS is only switched on when asked for. */
function gpsFix(want = 8, maxMs = 12000) {
  return new Promise((res, rej) => {
    if (!navigator.geolocation) return rej(new Error('GPS is not available on this device'));
    busy('Getting GPS fix');
    let best = null; const t0 = Date.now();
    const id = navigator.geolocation.watchPosition(p => {
      const c = p.coords; if (!best || c.accuracy < best.acc) best = { lat: c.latitude, lon: c.longitude, acc: c.accuracy };
      busy(`Getting GPS fix (±${Math.round(best.acc)} m)`);
      if (best.acc <= want || Date.now() - t0 > maxMs) { navigator.geolocation.clearWatch(id); clearTimeout(to); res(best); }
    }, e => { navigator.geolocation.clearWatch(id); clearTimeout(to); rej(new Error(e.code === 1 ? 'Location permission is off' : e.message)); }, { enableHighAccuracy: true, maximumAge: 0, timeout: maxMs });
    const to = setTimeout(() => { navigator.geolocation.clearWatch(id); best ? res(best) : rej(new Error('No GPS fix. Try outside, away from tall buildings.')); }, maxMs + 1000);
  });
}
function gpsToPlan(plan, fix) {
  const g = plan.gps, mpp = Maps.mPerPx(plan);
  const dN = (fix.lat - g.lat) * 111320, dE = (fix.lon - g.lon) * 111320 * Math.cos(g.lat * Math.PI / 180);
  const dist = Math.hypot(dE, dN), brg = Math.atan2(dE, dN) * 180 / Math.PI;
  const a = Maps.screenFromBearing(plan, brg) * Math.PI / 180, px = dist / mpp;
  return { u: g.u + Math.sin(a) * px / plan.w, v: g.v - Math.cos(a) * px / plan.h, dist };
}
function gpsSheet(level, plan) {
  const ready = Maps.mPerPx(plan) && plan.north != null;
  const s = sheet(`<h3>GPS position (optional)</h3>
    ${!ready ? '<p>This plan needs a scale and north before GPS can be used. Set them up again with ⋯, Add plan.</p>'
    : plan.gps ? `<p class="muted">Anchored ${E(fmtDate(String(plan.gps.at).slice(0, 10)))}, ±${Math.round(plan.gps.acc)} m. GPS gives an approximate spot, usually within 5 to 10 m outside and much worse inside. Check the marker and tap the plan to correct it.</p>
      <button class="btn pri block" data-a="go">Suggest my position</button><button class="btn block" style="margin-top:8px" data-a="anchor">Re-set anchor</button>`
    : `<p><b>First, anchor this plan.</b> Go outside to a spot you can find exactly on the plan, such as the middle of the driveway or the front door on the street. Stand there, tap that spot on the plan, then record the anchor.</p><p class="muted">Do this once per plan. Every later GPS suggestion is measured from it.</p>
      <button class="btn pri block" data-a="anchor">Set the anchor now</button>`}
    <button class="btn block" style="margin-top:8px" data-a="x">Close</button>`);
  s.querySelector('[data-a=x]').onclick = () => s.close();
  const an = s.querySelector('[data-a=anchor]'); if (an) an.onclick = () => { s.close(); S.anchoring = true; S.cur = null; render(); };
  const go = s.querySelector('[data-a=go]'); if (go) go.onclick = async () => {
    s.close();
    try { const f = await gpsFix(8, 10000); done(); const r = gpsToPlan(plan, f); if (r.u < -0.1 || r.u > 1.1 || r.v < -0.1 || r.v > 1.1) return toast(`GPS puts you ${Math.round(r.dist)} m from the anchor, off this plan. Tap your position instead.`, 5000);
      S.cur = { u: Math.max(0, Math.min(1, r.u)), v: Math.max(0, Math.min(1, r.v)) }; S.gpsAcc = f.acc; S.sameSpot = false; render(); toast(`Approximate position (±${Math.round(f.acc)} m). Tap the plan to correct it.`, 4000); }
    catch (e) { done(); toast(e.message + '. Tap your position on the plan instead.', 5000); }
  };
}
function anchorBar(plan) {
  const bar = $('#cap .bar'); if (!bar) return;
  bar.innerHTML = `<div class="grow muted">Stand on a spot you can find on the plan, tap it, then record.</div><button class="btn" id="anC">Cancel</button><button class="btn pri" id="anS">Record anchor</button>`;
  $('#anC').onclick = () => { S.anchoring = false; render(); };
  $('#anS').onclick = async () => {
    if (!S.cur) return toast('Tap the spot you are standing on first');
    try { const f = await gpsFix(6, 15000); done();
      plan.gps = { u: S.cur.u, v: S.cur.v, lat: f.lat, lon: f.lon, acc: f.acc, at: now() }; await save('plans', plan);
      S.anchoring = false; render(); toast(`Anchor saved (±${Math.round(f.acc)} m).${f.acc > 15 ? ' That is a weak fix: re-set it in a more open spot if you can.' : ''}`, 5000); }
    catch (e) { done(); toast(e.message, 5000); }
  };
}
function quickLevelSheet(level) {
  const s = sheet(`<h3>On site changes</h3>
    <label class="f">Rename this level</label><div class="row"><input type="text" id="qr" class="grow" value="${E(level ? level.name : '')}"><button class="btn sm" data-a="ren" ${level ? '' : 'disabled'}>Rename</button></div>
    <label class="f">Add a level to this building</label><div class="row"><input type="text" id="qa" class="grow" placeholder="e.g. Mezzanine, Level 3"><button class="btn sm pri" data-a="add">Add</button></div>
    <div class="row" style="margin-top:12px">${level ? `<button class="btn grow" data-a="plan">${planOf(level) ? 'Replace plan for this level' : 'Add plan for this level'}</button>` : ''}<button class="btn grow" data-a="bld">Add a building</button></div>`);
  s.querySelector('[data-a=ren]').onclick = async () => { const v = $('#qr', s).value.trim(); if (v && level) { level.name = v; await save('levels', level); } s.close(); render(); };
  s.querySelector('[data-a=add]').onclick = async () => {
    const v = $('#qa', s).value.trim(); if (!v) return;
    const l = { id: DB.uid(), buildingId: S.capB, name: v, order: Math.max(0, ...levelsOf(S.capB).map(x => x.order + 1)), planId: null, assignee: me(), compassOffset: 0 };
    await save('levels', l); J().levels.push(l); S.capL = l.id; S.cur = null; s.close(); render(); toast(`${v} added. Move it up or down later under Buildings.`);
  };
  const pb = s.querySelector('[data-a=plan]'); if (pb) pb.onclick = () => { s.close(); planWizard(level); };
  s.querySelector('[data-a=bld]').onclick = () => { s.close(); buildingSheet(); };
}
function nextNum() { const j = J(); if (!S.capB) return ''; return j.photos.filter(p => p.buildingId === S.capB).length + 1; }
function calibrateSheet(level) {
  const plan = planOf(level);
  const s = sheet(`<h3>Compass correction for ${E(level.name)}</h3>
    <p class="muted">Steel and concrete can throw a phone compass out. With the compass on, stand on a known spot, point the phone along a wall or grid line you can see on the plan, and drag the arrow on the plan to match. Then tap <b>Use as correction</b>.</p>
    <p>Current correction: <b>${(level.compassOffset || 0).toFixed(0)}°</b></p>
    <div class="row"><button class="btn grow" data-a="reset">Reset to 0</button><button class="btn pri grow" data-a="use" ${C.on && S.manualDir != null && plan ? '' : 'disabled'}>Use as correction</button></div>`);
  s.querySelector('[data-a=reset]').onclick = async () => { level.compassOffset = 0; await save('levels', level); s.close(); toast('Correction cleared'); };
  s.querySelector('[data-a=use]').onclick = async () => {
    const measured = Maps.screenFromBearing(plan, Maps.norm((C.mag || 0) + parseFloat(LS.get('pp_decl', '11') || 0)));
    let off = ((S.manualDir - measured + 540) % 360) - 180;
    level.compassOffset = off; await save('levels', level); S.manualDir = null; s.close(); toast(`Correction ${off.toFixed(0)}° saved for ${level.name}`); render();
  };
}
async function shoot() {
  const level = lById(S.capL); if (!level) return toast('Pick a level first');
  const plan = planOf(level);
  if (plan && !S.cur && +LS.get('pp_postip', 0) < 3) { LS.set('pp_postip', String(+LS.get('pp_postip', 0) + 1)); toast('Tip: tap your position on the plan first. Saving without a position for now.'); }
  const dir = liveDir();
  const snap = { planId: level.planId || null, u: S.cur ? S.cur.u : null, v: S.cur ? S.cur.v : null, dir: S.cur ? dir : null, heading: C.on && C.mag != null ? trueBearing(level) : null, pitch: C.pitch, manual: S.manualDir != null };
  C.wasOn = C.on; S.manualDir = null; S.sameSpot = true; S.gpsAcc = null; // the next photo follows the compass again
  const f = await pickFile('image/*', true);
  if (!f) return;
  busy('Processing photo');
  try {
    const big = await downscale(f, 1800, 0.82), th = await downscale(big.blob, 360, 0.7);
    done();
    const p = { id: DB.uid(), projectId: S.pid, buildingId: S.capB, levelId: S.capL, ...snap, blob: big.blob, thumb: th.blob, w: big.w, h: big.h, description: '', raw: '', element: '', condition: '',
      inspector: me(), device: DEVICE, takenAt: now(), seq: Date.now(), include: true };
    photoSheet(p, true);
  } catch (e) { done(); toast('Could not read photo: ' + e.message); }
}

/* ---------- photo review / edit ---------- */
let REC = null;
const VLOG = [];
function vlog(m) { const t = new Date(); VLOG.push(`${t.toLocaleTimeString('en-AU', { hour12: false })}.${String(t.getMilliseconds()).padStart(3, '0')} ${m}`); if (VLOG.length > 150) VLOG.shift(); }
const VOICE = {
  ios: /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent)),
  // defaults are the settings that recorded reliably the first time on iPhone (v9/v10); the voice log can change them for testing
  continuous() { return LS.get('pp_vcont', '1') === '1'; },
  interim() { return LS.get('pp_vinterim2', '1') === '1'; },
  used: false, // a recording has heard speech since this page loaded
  stuck: false, // iOS handed over a stuck microphone (starts instantly, hears only silence)
  // On iPhone the speech service only works once per app session: later recordings get a stuck microphone.
  // Apple's keyboard microphone is not affected, so from then on the voice button opens the keyboard.
  keyboard() { return this.ios && (this.used || this.stuck); }
};
vlog(`page loaded; ${navigator.standalone ? 'Home Screen app' : 'browser tab'}; ${navigator.userAgent.replace(/^.*?\((.*?)\).*$/, '$1')}`);
function voiceLogSheet() {
  const s = sheet(`<h3>Voice log</h3><p class="muted">App ${APP_VERSION}. Screenshot this after a recording that fails.</p>
    <label class="f"><input type="checkbox" id="vc" ${VOICE.continuous() ? 'checked' : ''}> Keep listening through pauses</label>
    <label class="f"><input type="checkbox" id="vi" ${VOICE.interim() ? 'checked' : ''}> Show words while speaking</label>
    <pre style="white-space:pre-wrap;font-size:11px;max-height:45vh;overflow:auto;background:#f4f6f8;padding:8px;border-radius:6px">${E(VLOG.join('\n') || 'Nothing yet')}</pre>
    <div class="row"><button class="btn grow" data-a="clr">Clear log</button><button class="btn pri grow" data-a="x">Close</button></div>`);
  $('#vi', s).onchange = e => LS.set('pp_vinterim2', e.target.checked ? '1' : '0');
  $('#vc', s).onchange = e => LS.set('pp_vcont', e.target.checked ? '1' : '0');
  s.querySelector('[data-a=clr]').onclick = () => { VLOG.length = 0; s.close(); };
  s.querySelector('[data-a=x]').onclick = () => s.close();
}
async function photoSheet(p, isNew) {
  const level = lById(p.levelId), b = bById(p.buildingId);
  const full = await photoBlob(p);
  const url = full ? URL.createObjectURL(full) : (p.thumb ? thumbURL(p) : '');
  if (full) setTimeout(() => URL.revokeObjectURL(url), 60000);
  const num = isNew ? J().photos.filter(x => x.buildingId === p.buildingId).length + 1 : p.num;
  const chips = (list, val, name) => list.map(x => `<button type="button" class="btn sm ${x === val ? 'pri' : ''}" data-${name}="${E(x)}">${E(x)}</button>`).join('');
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const s = sheet(`<div class="shead"><button class="btn sm" data-a="cancel">${isNew ? 'Discard' : 'Close'}</button><div class="grow" style="text-align:center"><b style="color:var(--red)">Photo ${num}</b><div class="muted">${E(b.name)} · ${E(level.name)}</div></div><button class="btn sm pri" data-a="save">Save</button></div>
    <div style="overflow:auto;padding:12px;flex:1">
      <img class="photoPrev" id="pv" src="${url}" alt="">
      <div class="row" style="margin:8px 0"><button class="btn sm grow" data-a="retake">Retake photo</button>${!isNew ? '<button class="btn sm grow" data-a="move">Move on plan</button>' : ''}</div>
      <button class="mic" id="mic" type="button">${SR ? '● Tap to talk' : 'Voice: tap the text box and use the keyboard microphone'}</button><div style="text-align:right;margin-top:2px"><a href="#" class="muted" style="font-size:11px" data-a="vlog">voice log</a></div>
      <div class="row" style="margin-top:6px"><button class="btn sm" data-a="clear">Clear and re-record</button><button class="btn sm" data-a="polish">${Wording.enabled() ? 'Rewrite in report language' : 'Tidy wording'}</button><button class="btn sm" data-a="undo" ${p.raw ? '' : 'hidden'}>Undo tidy</button></div>
      <label class="f">Description (schedule of photographs)</label><textarea id="desc" rows="4" placeholder="e.g. Hairline crack approx. 0.2 mm wide, 1.5 m long, in north boundary wall near grid 3">${E(p.description)}</textarea>
      <label class="f">Short caption under the photo (optional, blank uses the description)</label><input type="text" id="cap" value="${E(p.caption || '')}" placeholder="e.g. Ceiling crack, Bedroom 1">
      <label class="f">Element (up to 3)</label><div class="row" id="els"></div>
      <div class="row" style="margin-top:4px"><input type="text" id="elx" class="grow" placeholder="Other element, e.g. Planter box"><button type="button" class="btn sm" data-a="eladd">Add</button></div>
      <label class="f">Condition</label><div class="row" id="cds">${chips(Report.CONDITIONS, p.condition, 'cd')}</div>
      <label class="f" style="margin-top:12px"><input type="checkbox" id="inc" ${p.include !== false ? 'checked' : ''}> Include in report</label>
      ${!isNew ? `<p class="muted">Taken ${new Date(p.takenAt).toLocaleString('en-AU')} by ${E(p.inspector || 'unknown')}${p.heading != null ? ` · facing ${Math.round(p.heading)}° (${Maps.compassName(p.heading)})` : ''}</p><button class="btn red sm" data-a="del">Delete photo</button>` : ''}
    </div>`, { full: true, onClose: () => { if (full) URL.revokeObjectURL(url); } });
  const ta = $('#desc', s);
  // elements: tap chips to pick up to 3 (kept in the order tapped, stored as "Wall, Column"); typed ones are added as extra chips
  const elArr = () => String(p.element || '').split(/\s*,\s*/).filter(Boolean);
  const elDraw = () => {
    const sel = elArr(), list = [...Report.ELEMENTS, ...sel.filter(e => !Report.ELEMENTS.includes(e))];
    $('#els', s).innerHTML = list.map(x => { const i = sel.indexOf(x); return `<button type="button" class="btn sm ${i >= 0 ? 'pri' : ''}" data-el="${E(x)}">${E(x)}${i >= 0 && sel.length > 1 ? ` <sup>${i + 1}</sup>` : ''}</button>`; }).join('');
    $$('[data-el]', $('#els', s)).forEach(x => x.onclick = () => elToggle(x.dataset.el));
  };
  const elToggle = e => { const a = elArr(), i = a.indexOf(e); if (i >= 0) a.splice(i, 1); else if (a.length >= 3) return toast('Up to 3 elements per photo'); else a.push(e); p.element = a.join(', '); elDraw(); };
  elDraw();
  s.querySelector('[data-a=eladd]').onclick = () => { const v = $('#elx', s).value.replace(/,/g, ' ').trim(); if (!v) return; if (!elArr().includes(v)) elToggle(v); $('#elx', s).value = ''; };
  $$('[data-cd]', s).forEach(x => x.onclick = () => { p.condition = p.condition === x.dataset.cd ? '' : x.dataset.cd; $$('[data-cd]', s).forEach(y => y.classList.toggle('pri', y.dataset.cd === p.condition)); });
  s.querySelector('[data-a=cancel]').onclick = async () => {
    if (isNew) { if (!(await ask('Discard this photo?', 'Discard', true))) return; return s.close(); }
    if (REC) { try { REC.stop(); } catch (x) {} }
    if (ta.value.trim() !== (p.description || '') || $('#cap', s).value.trim() !== (p.caption || '') || $('#inc', s).checked !== (p.include !== false)) { p.description = ta.value.trim(); p.caption = $('#cap', s).value.trim(); p.include = $('#inc', s).checked; await save('photos', p); toast(`Photo ${p.num} updated`); }
    s.close(); if (S.tab === 'photos') render();
  };
  s.querySelector('[data-a=retake]').onclick = async () => {
    const f = await pickFile('image/*', true); if (!f) return;
    busy('Processing photo'); const big = await downscale(f, 1800, 0.82), th = await downscale(big.blob, 360, 0.7); done();
    p.blob = big.blob; p.thumb = th.blob; p.w = big.w; p.h = big.h; $('#pv', s).src = URL.createObjectURL(big.blob);
  };
  const mv = s.querySelector('[data-a=move]'); if (mv) mv.onclick = () => { s.close(); S.tab = 'capture'; S.capB = p.buildingId; S.capL = p.levelId; S.selPhoto = p.id; S.cur = p.u != null ? { u: p.u, v: p.v } : null; S.manualDir = p.dir; S.moving = p.id; render().then(() => moveBar(p)); };
  const polish = async () => {
    const txt = ta.value.trim(); if (!txt) return;
    if (!p.raw) p.raw = txt;
    s.querySelector('[data-a=undo]').hidden = false;
    if (Wording.enabled()) {
      const btn = s.querySelector('[data-a=polish]'); btn.disabled = true; btn.textContent = 'Rewriting…';
      try { ta.value = await Wording.polish(txt, { level: level.name, element: p.element, condition: p.condition }); }
      catch (e) { ta.value = Wording.tidy(txt); toast('Offline tidy used (' + e.message + ')'); }
      btn.disabled = false; btn.textContent = 'Rewrite in report language';
    } else ta.value = Wording.tidy(txt);
  };
  s.querySelector('[data-a=polish]').onclick = polish;
  s.querySelector('[data-a=undo]').onclick = () => { if (p.raw) { const cur = ta.value; ta.value = p.raw; p.raw = cur; } };
  s.querySelector('[data-a=clear]').onclick = async () => { if (ta.value.trim() && !(await ask('Clear this description and record it again? The current text will be lost.', 'Clear and re-record', true))) return; ta.value = ''; p.raw = ''; if (SR && VOICE.keyboard()) { vlog('re-record: keyboard dictation'); kbDictate(); } else toast('Cleared. Record again with the voice button.'); };
  const kbDictate = () => { ta.focus(); try { ta.setSelectionRange(ta.value.length, ta.value.length); } catch (x) {} ta.scrollIntoView({ block: 'center' }); toast('Tap 🎤 on the keyboard and speak, then tap Done.', 6000); };
  const mic = $('#mic', s);
  if (SR) {
    // Voice notes. On iPhone the default is tap to start / tap to stop: a tap is a full user gesture, which iOS wants
    // before it will listen, and a press-and-hold is not always treated as one. After each recording on iOS the mic is
    // briefly opened and closed to put the phone's audio back into recording mode, because iOS can leave it in a state
    // where the next recording silently hears nothing. Every step is written to the voice log (link under the button).
    const IOS = VOICE.ios;
    let startAt = 0, firstEv = false, downDid = '';
    let ready = false, latched = false, pressT = 0;
    let base = '', committed = '', current = '', active = false, gen = 0, endTimer = 0, dog = 0, startDog = 0, gotAny = false;
    const show = () => { ta.value = [base, committed, current].map(x => x.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' '); };
    const idleLabel = () => VOICE.keyboard() ? '🎤 Tap to dictate with the keyboard' : '● Tap to talk';
    const busyLabel = () => !ready ? 'Get ready…' : '■ Listening, speak now. Tap to finish';
    const setBusy = () => { if (active) { mic.classList.add('rec'); mic.textContent = busyLabel(); } };
    const idle = () => { mic.classList.remove('rec'); mic.textContent = idleLabel(); };
    idle();
    const wrapUp = () => {
      clearTimeout(endTimer); clearTimeout(dog); clearTimeout(startDog); idle(); active = false; ready = false; latched = false;
      committed = (committed + ' ' + current).trim(); current = ''; show();
      vlog(`finished, ${committed.length} chars`); if (!gotAny && VOICE.ios) toast('Nothing heard. Tap the voice button again to dictate with the keyboard 🎤.', 5000);
      if (committed) polish();
    };
    const session = () => {
      const g = ++gen;
      const rec = new SR();
      rec.lang = 'en-AU'; rec.continuous = VOICE.continuous(); rec.interimResults = VOICE.interim();
      vlog(`new recogniser #${g} (continuous ${rec.continuous}, interim ${rec.interimResults})`);
      ['start', 'audiostart', 'soundstart', 'speechstart', 'speechend', 'soundend', 'audioend', 'nomatch'].forEach(t => rec['on' + t] = () => { if (t === 'speechstart') VOICE.used = true; if ((t === 'start' || t === 'audiostart') && !firstEv && g === gen) { firstEv = true; const dt = Date.now() - startAt; vlog(`#${g} ${t} after ${dt} ms`); if (VOICE.ios && dt < 150) return stuckMic(rec, g); } if (t === 'start' || t === 'audiostart') { clearTimeout(startDog); if (!ready && g === gen) { ready = true; setBusy(); try { navigator.vibrate && navigator.vibrate(40); } catch (x) {} } } vlog(`#${g} ${t}`); });
      rec.onresult = ev => { if (g !== gen) return; VOICE.used = true; let t = ''; for (let i = 0; i < ev.results.length; i++) t += ev.results[i][0].transcript + ' '; current = t; gotAny = true; vlog(`#${g} result (${ev.results.length}${ev.results[ev.results.length - 1].isFinal ? ', final' : ''})`); show(); };
      rec.onerror = ev => { vlog(`#${g} error: ${ev.error}${ev.message ? ' ' + ev.message : ''}`); if (g !== gen) return; if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') { active = false; toast('Microphone or speech permission is off. Tap the text box and use the keyboard microphone instead.', 5000); } else if (ev.error !== 'aborted' && ev.error !== 'no-speech') toast('Voice: ' + ev.error); };
      rec.onend = () => {
        vlog(`#${g} end`);
        if (g !== gen) return; REC = null;
        committed = (committed + ' ' + current).trim(); current = '';
        if (active) setTimeout(() => { if (active && !REC) session(); else if (!REC) wrapUp(); }, 150); // still recording: keep listening
        else wrapUp();
      };
      REC = rec;
      firstEv = false; startAt = Date.now();
      try { rec.start(); vlog(`#${g} start() called`); setBusy(); }
      catch (x) { vlog(`#${g} start() threw: ${x.message}`); REC = null; active = false; idle(); toast('Voice not available: ' + x.message); return; }
      clearTimeout(startDog);
      startDog = setTimeout(() => { if (g !== gen || !REC) return; vlog(`#${g} did not start within 3 s`); gen++; const r = REC; REC = null; r.onend = r.onresult = r.onerror = null; try { r.abort(); } catch (x) {} active = false; idle(); fallback(); }, 3000);
    };
    // the phone started 'listening' instantly: that is the stuck microphone that only ever hears silence
    const stuckMic = (r, g) => {
      vlog(`#${g} stuck microphone: switching to keyboard dictation`);
      gen++; REC = null; r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch (x) {}
      clearTimeout(startDog); clearTimeout(dog); clearTimeout(endTimer);
      VOICE.stuck = true; active = false; ready = false; latched = false; ta.value = base; idle();
      if (downDid !== 'begin') kbDictate(); // otherwise the click that ends this tap opens the keyboard
    };
    const fallback = () => { toast('Voice did not start. Tap the microphone on the keyboard to dictate instead.', 6000); ta.focus(); };
    const begin = async () => {
      active = true; ready = false; latched = false; pressT = Date.now(); gotAny = false; clearTimeout(endTimer); clearTimeout(dog);
      base = ta.value.trim(); committed = ''; current = '';
      vlog('begin');
      dog = setTimeout(() => { if (active && !gotAny) toast('Not hearing anything yet. If this keeps happening, tap the text box and use the keyboard microphone.', 5000); }, 7000);
      if (REC) { // a previous session has not ended yet: abort it and start once it has
        vlog('previous recogniser still open: aborting');
        const old = REC; gen++; REC = null; old.onresult = old.onerror = null;
        mic.textContent = 'One moment…';
        let started = false; const go = () => { if (started) return; started = true; if (active) session(); };
        old.onend = go; try { old.abort(); } catch (x) {} setTimeout(go, 500);
        return;
      }
      session();
    };
    // iOS recognises speech late: results often arrive after the mic closes, and a stop() before any speech has been
    // recognised makes it discard everything ("No speech detected"). So finishing keeps listening a little longer
    // (0.8 s after words have come through, 2.5 s if none yet) before asking iOS to stop, then waits for its last result.
    let finishing = false;
    const finish = () => {
      if (finishing) return;
      active = false;
      if (!REC) return wrapUp();
      finishing = true;
      const r = REC, g = gen, wait = gotAny ? 800 : 2500;
      vlog(`finish pressed: stopping in ${wait} ms`);
      mic.textContent = 'Finishing…';
      setTimeout(() => { finishing = false; if (g !== gen || REC !== r) return; stopNow(r, g); }, wait);
    };
    const stopNow = (r, g) => {
      vlog(`#${g} stop()`);
      try { r.stop(); } catch (x) {}
      clearTimeout(endTimer);
      endTimer = setTimeout(() => { if (g !== gen || REC !== r) return; vlog(`#${g} no end after stop: aborting`); gen++; REC = null; r.onresult = r.onerror = r.onend = null; try { r.abort(); } catch (x) {} wrapUp(); }, 1500);
    };
    mic.addEventListener('pointerdown', e => {
      e.preventDefault(); downDid = '';
      if (finishing) return;
      if (active) { downDid = 'finish'; vlog('tap to finish'); return finish(); }
      if (VOICE.keyboard()) { downDid = 'kb'; return; }
      try { mic.setPointerCapture(e.pointerId); } catch (x) {}
      downDid = 'begin'; begin();
    });
    // a tap always keeps listening until the next tap
    mic.addEventListener('pointerup', () => { if (active && !latched) { latched = true; vlog(`released after ${Date.now() - pressT} ms: listening until the next tap`); setBusy(); } });
    mic.addEventListener('pointercancel', () => { if (active && !latched) { latched = true; vlog('touch cancelled by the phone: listening until the next tap'); setBusy(); } });
    // keyboard dictation needs the tap itself to focus the text box, so it happens on click
    mic.addEventListener('click', e => { e.preventDefault(); if (!active && VOICE.keyboard() && (downDid === 'kb' || downDid === 'begin')) { vlog('keyboard dictation'); kbDictate(); } downDid = ''; });
    mic.addEventListener('contextmenu', e => e.preventDefault());
    const lg = s.querySelector('[data-a=vlog]'); if (lg) lg.onclick = () => voiceLogSheet();
  } else mic.onclick = () => ta.focus();
  s.querySelector('[data-a=save]').onclick = async () => {
    p.description = ta.value.trim(); p.caption = $('#cap', s).value.trim(); p.include = $('#inc', s).checked;
    if (isNew) J().photos.push(p);
    await save('photos', p); number(); DB.persist();
    s.close(); toast(`Photo ${p.num} saved`); if (S.tab === 'capture') render(); else render();
  };
  const del = s.querySelector('[data-a=del]');
  if (del) del.onclick = async () => { if (!(await ask(`Delete photo ${p.num}? Later photos are renumbered.`, 'Delete', true))) return; await DB.del('photos', p.id); J().photos = J().photos.filter(x => x.id !== p.id); number(); s.close(); render(); };
}
function moveBar(p) {
  const bar = $('#cap .bar'); if (!bar) return;
  bar.innerHTML = `<div class="grow muted">Moving photo ${p.num}: tap the new position and drag the arrow.</div><button class="btn" id="mvC">Cancel</button><button class="btn pri" id="mvS">Save</button>`;
  $('#mvC').onclick = () => { S.moving = null; S.selPhoto = null; S.cur = null; S.manualDir = null; render(); };
  $('#mvS').onclick = async () => { if (S.cur) { p.u = S.cur.u; p.v = S.cur.v; p.planId = (lById(p.levelId) || {}).planId || p.planId; } p.dir = liveDir(); await save('photos', p); S.moving = null; S.selPhoto = null; S.cur = null; S.manualDir = null; toast('Position saved'); render(); };
}

/* ---------- buildings, levels, team ---------- */
function renderPlans() {
  const j = J(), P = j.project;
  main.innerHTML = `<div class="pad">${backupBanner()}${tip('plans', 'Set up before site: add each building, its levels, a plan for each level (PDF, photo of the evacuation diagram or a grid), then assign levels to people and <b>Share job setup</b> with the team.')}
    <div class="card"><h3>Team files</h3>
      <p class="muted">Job lead receives everyone's photos: <b>${E(P.leadName || '-')}</b>${P.leadEmail ? ' · ' + E(P.leadEmail) : ''}</p>
      <div class="row">${(P.team || []).map(n => `<span class="pill">${E(n)}</span>`).join('')}<button class="btn sm" data-a="team">Edit team</button></div>
      <div class="row" style="margin-top:10px"><button class="btn sm grow" data-a="shareSetup">Share job setup to team</button><button class="btn sm grow" data-a="sendMine">Send my photos to lead</button><button class="btn sm grow" data-a="imp" style="line-height:1.15">Import file<br><span class="muted" style="font-size:11px;font-weight:400">Backups, team photos, job setups or polished wording</span></button></div></div>
    ${j.buildings.map(b => `<div class="card"><div class="row"><h3 class="grow">${E(b.name)}</h3><button class="btn sm" data-eb="${b.id}">Edit</button></div>
      <div class="muted">${E(b.address || '')}</div>
      <div class="list">${levelsOf(b.id).map(l => { const pl = planOf(l); const n = j.photos.filter(p => p.levelId === l.id).length; return `<div class="it"${l.noReport ? ' style="opacity:.55"' : ''}><label title="Include this level and its photos in the report" style="display:flex;flex-direction:column;align-items:center;font-size:10px;color:#667;margin-right:4px;opacity:1"><input type="checkbox" data-inr="${l.id}" ${l.noReport ? '' : 'checked'} style="width:20px;height:20px;margin:0">In report</label><div class="grow"><b>${E(l.name)}</b> <span class="muted">${n} photo${n === 1 ? '' : 's'}</span>${l.noReport ? ' <span class="pill warn">not in report</span>' : ''}<div class="row" style="gap:4px;margin-top:3px">${pl ? `<span class="pill ok">plan</span>${pl.scale ? '<span class="pill ok">scaled</span>' : '<span class="pill warn">no scale</span>'}${pl.shared ? '<span class="pill">typical</span>' : ''}` : '<span class="pill warn">no plan</span>'}${l.assignee ? `<span class="pill">${E(l.assignee)}</span>` : ''}</div></div>
        <button class="btn sm" data-pl="${l.id}">Plan</button><button class="btn sm" data-el="${l.id}">⋯</button></div>`; }).join('') || '<div class="muted" style="padding:8px 0">No levels yet.</div>'}</div>
      <div class="row" style="margin-top:8px"><button class="btn sm" data-al="${b.id}">Add levels</button><button class="btn sm" data-asg="${b.id}">Assign levels to people</button>${levelsOf(b.id).filter(l => l.planId).length > 1 ? `<button class="btn sm" data-lun="${b.id}">Line up north on all levels</button>` : ''}</div></div>`).join('')}
    <button class="btn pri block" data-a="addB">Add building</button>
    <p class="muted" style="margin-top:14px">For each level, add a plan before going on site, or take a photo of the fire evacuation diagram when you arrive on that level and scale it there. A typical floor plan can be reused for other levels.</p></div>`;
  main.querySelector('[data-a=addB]').onclick = () => buildingSheet();
  main.querySelector('[data-a=team]').onclick = teamSheet;
  main.querySelector('[data-a=shareSetup]').onclick = () => exportJob('setup');
  main.querySelector('[data-a=sendMine]').onclick = () => exportJob('photos');
  main.querySelector('[data-a=imp]').onclick = importFile;
  $$('[data-eb]', main).forEach(x => x.onclick = () => buildingSheet(bById(x.dataset.eb)));
  $$('[data-al]', main).forEach(x => x.onclick = () => addLevelsSheet(bById(x.dataset.al)));
  $$('[data-asg]', main).forEach(x => x.onclick = () => assignSheet(bById(x.dataset.asg)));
  $$('[data-lun]', main).forEach(x => x.onclick = async () => { const b = bById(x.dataset.lun); if (await ask(`Turn the plans of ${b.name} by quarter turns so north points the same way on every level? Photos, arrows and detail boxes turn with each plan.`, 'Line up north')) lineUpNorth(b); });
  $$('[data-pl]', main).forEach(x => x.onclick = () => planWizard(lById(x.dataset.pl)));
  $$('[data-el]', main).forEach(x => x.onclick = () => levelSheet(lById(x.dataset.el)));
  $$('[data-inr]', main).forEach(x => x.onchange = async () => {
    const l = lById(x.dataset.inr), n = j.photos.filter(p => p.levelId === l.id).length;
    if (!x.checked && n && !(await ask(`${l.name} has ${n} photo${n === 1 ? '' : 's'}. Leave this level and its photos out of the report? Nothing is deleted, and you can tick it again at any time.`, 'Leave out'))) { x.checked = true; return; }
    if (x.checked) delete l.noReport; else l.noReport = true;
    await save('levels', l); number(); render();
    toast(x.checked ? `${l.name} is in the report` : `${l.name} left out of the report`);
  });
}
function teamSheet() {
  const P = J().project;
  const s = sheet(`<h2>Team</h2><label class="f">People on this job (one per line)</label><textarea id="tm">${E((P.team || []).join('\n'))}</textarea>
    <label class="f">Job lead (receives photo files)</label><input type="text" id="ln" list="ppstaff" value="${E(P.leadName || '')}">
    <label class="f">Job lead email</label><input type="text" id="le" list="ppemails" value="${E(P.leadEmail || '')}" inputmode="email" autocapitalize="off">
    <label class="f">Job folder link (SharePoint / OneDrive), optional</label><input type="text" id="lf" value="${E(P.folder || '')}" autocapitalize="off">
    <button class="btn pri block" style="margin-top:12px" data-a="ok">Save</button>`);
  $('#ln', s).onchange = () => { const em = Staff.email($('#ln', s).value), le = $('#le', s); if (em && (!le.value.trim() || Staff.list().some(x => x.email === le.value.trim()))) le.value = em; };
  s.querySelector('[data-a=ok]').onclick = async () => {
    P.team = $('#tm', s).value.split('\n').map(x => x.trim()).filter(Boolean); P.leadName = $('#ln', s).value.trim(); P.leadEmail = $('#le', s).value.trim(); P.folder = $('#lf', s).value.trim();
    await save('projects', P); s.close(); render();
  };
}
function buildingSheet(b) {
  const isNew = !b; b = b || { id: DB.uid(), name: '', address: '', order: J().buildings.length };
  const s = sheet(`<h2>${isNew ? 'Add building' : 'Edit building'}</h2>
    <label class="f">Name (as it should appear in the report)</label><input type="text" id="bn" value="${E(b.name)}" placeholder="11 Storey Apartment Building">
    <label class="f">Address</label><input type="text" id="ba" value="${E(b.address || '')}" placeholder="165 Leichhardt Street, Spring Hill">
    <div class="row"><div class="grow"><label class="f">Storeys</label><input type="text" id="bs" value="${E(b.storeys || '')}"></div><div class="grow"><label class="f">Approx. age</label><input type="text" id="bg" list="ppages" autocomplete="off" value="${E(b.age || '')}" placeholder="Pick or type"><datalist id="ppages">${Report.AGES.map(x => `<option value="${E(x)}">`).join('')}</datalist></div></div>
    <label class="f">Construction</label><input type="text" id="bc" list="ppconst" autocomplete="off" value="${E(b.construction || '')}" placeholder="Pick from the list or type your own"><datalist id="ppconst">${Report.CONSTRUCTION.map(x => `<option value="${E(x)}">`).join('')}</datalist>
    <label class="f">Report no. / client ref. for this building (optional)</label><input type="text" id="br" value="${E(b.reportNo || '')}">
    <div class="row" style="margin-top:12px">${!isNew ? '<button class="btn red" data-a="del">Delete</button>' : ''}<button class="btn pri grow" data-a="ok">Save</button></div>`);
  s.querySelector('[data-a=ok]').onclick = async () => {
    Object.assign(b, { name: $('#bn', s).value.trim() || 'Building', address: $('#ba', s).value.trim(), storeys: $('#bs', s).value.trim(), age: $('#bg', s).value.trim(), construction: $('#bc', s).value.trim(), reportNo: $('#br', s).value.trim() });
    await save('buildings', b); if (isNew) J().buildings.push(b); s.close();
    if (isNew) addLevelsSheet(b); else render();
  };
  const d = s.querySelector('[data-a=del]');
  if (d) d.onclick = async () => {
    if (!(await ask(`Delete ${b.name} with its levels and photos?`, 'Delete', true))) return;
    for (const p of J().photos.filter(p => p.buildingId === b.id)) await DB.del('photos', p.id);
    for (const l of levelsOf(b.id)) await DB.del('levels', l.id);
    await DB.del('buildings', b.id); await loadJob(S.pid); s.close(); render();
  };
}
function addLevelsSheet(b) {
  const s = sheet(`<h2>Levels in ${E(b.name)}</h2><p class="muted">Set out the levels before the inspection so they can be shared out. Add more later if needed.</p>
    <div class="row"><div class="grow"><label class="f">Basements</label><input type="number" id="nb" value="0" min="0"></div><div class="grow"><label class="f">Upper levels above ground</label><input type="number" id="nu" value="0" min="0"></div></div>
    <label class="f"><input type="checkbox" id="ng" checked> Ground level</label>
    <label class="f"><input type="checkbox" id="nr"> Roof</label>
    <label class="f"><input type="checkbox" id="ne" checked> External / street frontage</label>
    <label class="f">Or type level names, one per line (lowest first)</label><textarea id="nl" rows="3" placeholder="Carpark&#10;Podium"></textarea>
    <button class="btn pri block" style="margin-top:12px" data-a="ok">Add levels</button>`);
  s.querySelector('[data-a=ok]').onclick = async () => {
    const names = [];
    const nb = +$('#nb', s).value || 0, nu = +$('#nu', s).value || 0;
    if ($('#ne', s).checked) names.push('External');
    for (let i = nb; i >= 1; i--) names.push(`Basement ${i}`);
    if ($('#ng', s).checked) names.push('Ground');
    for (let i = 1; i <= nu; i++) names.push(`Level ${i}`);
    if ($('#nr', s).checked) names.push('Roof');
    $('#nl', s).value.split('\n').map(x => x.trim()).filter(Boolean).forEach(n => names.push(n));
    let ord = Math.max(0, ...levelsOf(b.id).map(l => l.order + 1));
    for (const n of names) { const l = { id: DB.uid(), buildingId: b.id, name: n, order: ord++, planId: null, assignee: '', compassOffset: 0 }; await save('levels', l); J().levels.push(l); }
    s.close(); render();
  };
}
function assignSheet(b) {
  const team = J().project.team || [];
  const s = sheet(`<h2>Who is doing which level</h2>${team.length ? '' : '<div class="warnbox">Add people under Team first.</div>'}
    <div class="list">${levelsOf(b.id).map(l => `<div class="it"><div class="grow">${E(l.name)}</div><select data-l="${l.id}" style="width:55%"><option value="">Unassigned</option>${team.map(n => `<option ${n === l.assignee ? 'selected' : ''}>${E(n)}</option>`).join('')}</select></div>`).join('')}</div>
    <button class="btn pri block" style="margin-top:12px" data-a="ok">Save</button>`);
  s.querySelector('[data-a=ok]').onclick = async () => { for (const sel of $$('select[data-l]', s)) { const l = lById(sel.dataset.l); if (l.assignee !== sel.value) { l.assignee = sel.value; await save('levels', l); } } s.close(); render(); };
}
function levelSheet(l) {
  const others = J().levels.filter(x => x.buildingId === l.buildingId && x.id !== l.id);
  const s = sheet(`<h2>${E(l.name)}</h2><label class="f">Level name</label><input type="text" id="ln" value="${E(l.name)}">
    ${l.planId ? `<label class="f">Use this level's plan as the typical plan for:</label><div class="list">${others.map(o => `<label class="it"><input type="checkbox" data-o="${o.id}" ${o.planId === l.planId ? 'checked' : ''}> ${E(o.name)}</label>`).join('')}</div>` : ''}
    ${l.planId ? `<label class="f" style="margin-top:12px">Saved plan</label><div class="row" style="gap:6px"><button class="btn sm" data-turn="3">⟲ 90°</button><button class="btn sm" data-turn="1">⟳ 90°</button><button class="btn sm grow" data-a="north">Set north</button></div><p class="muted" style="font-size:13px;margin:4px 0 0">Turning moves the photos, arrows and detail boxes with the plan${J().levels.filter(x => x.planId === l.planId).length > 1 ? ' (this plan is shared, so every level using it turns)' : ''}.</p>` : ''}
    ${l.planId ? `<button class="btn block" data-a="det" style="margin-top:12px">Detail areas for the plans PDF${(l.details || []).length ? ` (${l.details.length})` : ''}</button><p class="muted" style="font-size:13px;margin:4px 0 0">Box a busy part of the plan: the PDF and Word report add a close-up sheet of it at a larger scale.</p>` : ''}
    <div class="row" style="margin-top:12px"><button class="btn red" data-a="del">Delete level</button><button class="btn" data-a="up">Move up</button><button class="btn pri grow" data-a="ok">Save</button></div>`);
  s.querySelector('[data-a=ok]').onclick = async () => {
    l.name = $('#ln', s).value.trim() || l.name; await save('levels', l);
    for (const c of $$('[data-o]', s)) { const o = lById(c.dataset.o); if (c.checked && o.planId !== l.planId) { o.planId = l.planId; await save('levels', o); } else if (!c.checked && o.planId === l.planId) { o.planId = null; await save('levels', o); } }
    const pl = planOf(l); if (pl) { pl.shared = J().levels.filter(x => x.planId === pl.id).length > 1; await save('plans', pl); }
    s.close(); render();
  };
  const det = s.querySelector('[data-a=det]'); if (det) det.onclick = () => { s.close(); detailSheet(l); };
  $$('[data-turn]', s).forEach(b => b.onclick = async () => { busy('Turning plan'); try { await turnPlan(planOf(l), +b.dataset.turn); done(); toast('Plan turned'); } catch (e) { done(); toast('Could not turn the plan: ' + e.message); } });
  const nb = s.querySelector('[data-a=north]'); if (nb) nb.onclick = () => { s.close(); northSheet(planOf(l), l); };
  s.querySelector('[data-a=up]').onclick = async () => { const lv = levelsOf(l.buildingId); const i = lv.findIndex(x => x.id === l.id); if (i > 0) { const o = lv[i - 1]; [o.order, l.order] = [l.order, o.order]; await save('levels', o); await save('levels', l); J().levels.sort((a, b) => a.order - b.order); number(); } s.close(); render(); };
  s.querySelector('[data-a=del]').onclick = async () => {
    const n = J().photos.filter(p => p.levelId === l.id).length;
    if (!(await ask(`Delete ${l.name}${n ? ` and its ${n} photos` : ''}?`, 'Delete', true))) return;
    for (const p of J().photos.filter(p => p.levelId === l.id)) await DB.del('photos', p.id);
    await DB.del('levels', l.id); await loadJob(S.pid); s.close(); render();
  };
}

// detail areas: boxes on a level's plan that get their own close-up sheet in the plans PDF and Word Appendix A
async function detailSheet(l) {
  const plan = planOf(l); if (!plan) return toast('This level has no plan yet');
  const D = (l.details || []).filter(d => d.planId === plan.id).map(d => ({ ...d }));
  let cur = D.length ? 0 : -1;
  const s = sheet(`<div class="shead"><button class="btn sm" data-a="x">Cancel</button><div class="grow" style="text-align:center"><b>Detail areas: ${E(l.name)}</b></div><button class="btn sm pri" data-a="ok">Save</button></div><div class="sbody" id="dbody"><div id="dv" style="flex:1;position:relative"></div></div><div class="sfoot" id="dfoot"></div>`, { full: true });
  const img = await Maps.raster(plan);
  const photos = J().photos.filter(p => p.levelId === l.id && photoPlanId(p, l) === plan.id);
  const v = new Viewer($('#dv', s), {
    hint: 'Tap Add detail area, then drag the two corner handles around the busy part of the plan. Each box becomes a close-up sheet in the plans PDF.',
    draw: (svg, vv) => {
      Maps.drawMarkersSVG(svg, vv, photos, { dim: true });
      D.forEach((d, i) => {
        const [x0, y0] = vv.toS(d.u0, d.v0), [x1, y1] = vv.toS(d.u1, d.v1), on = i === cur;
        svgEl(svg, 'rect', { x: x0, y: y0, width: x1 - x0, height: y1 - y0, fill: on ? 'rgba(0,93,170,.10)' : 'none', stroke: BLUE, 'stroke-width': on ? 3 : 2, 'stroke-dasharray': on ? '' : '8 5' });
        svgEl(svg, 'text', { x: x0 + 6, y: y0 + 18, 'font-size': 15, 'font-weight': 700, fill: BLUE }, `Detail ${i + 1}`);
        if (on) [[x0, y0], [x1, y1]].forEach(([x, y]) => svgEl(svg, 'circle', { cx: x, cy: y, r: 13, fill: '#fff', stroke: BLUE, 'stroke-width': 3 }));
      });
    },
    handles: () => cur < 0 ? [] : [{ u: D[cur].u0, v: D[cur].v0 }, { u: D[cur].u1, v: D[cur].v1 }],
    onHandleMove: (i, u, w) => { const d = D[cur]; u = Math.max(0, Math.min(1, u)); w = Math.max(0, Math.min(1, w)); if (i === 0) { d.u0 = Math.min(u, d.u1 - 0.02); d.v0 = Math.min(w, d.v1 - 0.02); } else { d.u1 = Math.max(u, d.u0 + 0.02); d.v1 = Math.max(w, d.v0 + 0.02); } },
    onTap: (u, w) => { const i = D.findIndex(d => u >= d.u0 && u <= d.u1 && w >= d.v0 && w <= d.v1); if (i >= 0) { cur = i; foot(); v.redraw(); } }
  });
  v.setImage(img, plan.w, plan.h);
  const foot = () => {
    const n = d => photos.filter(p => p.u != null && p.u >= d.u0 && p.u <= d.u1 && p.v >= d.v0 && p.v <= d.v1).length;
    $('#dfoot', s).innerHTML = `${D.map((d, i) => `<button class="btn sm ${i === cur ? 'pri' : ''}" data-d="${i}">Detail ${i + 1} <span style="font-weight:400">(${n(d)} photos)</span></button>`).join('')}
      <span class="grow"></span>${cur >= 0 ? '<button class="btn sm red" data-a="rm">Remove</button>' : ''}<button class="btn sm" data-a="add">Add detail area</button>`;
    $$('[data-d]', s).forEach(b => b.onclick = () => { cur = +b.dataset.d; foot(); v.redraw(); });
    $('[data-a=add]', s).onclick = () => { D.push({ id: DB.uid(), planId: plan.id, u0: 0.35, v0: 0.35, u1: 0.65, v1: 0.65 }); cur = D.length - 1; foot(); v.redraw(); };
    const rm = $('[data-a=rm]', s); if (rm) rm.onclick = () => { D.splice(cur, 1); cur = D.length - 1; foot(); v.redraw(); };
  };
  foot();
  $('[data-a=x]', s).onclick = () => { v.destroy(); s.close(); };
  $('[data-a=ok]', s).onclick = async () => {
    l.details = [...(l.details || []).filter(d => d.planId !== plan.id), ...D.map(d => ({ id: d.id, planId: d.planId, u0: +d.u0.toFixed(4), v0: +d.v0.toFixed(4), u1: +d.u1.toFixed(4), v1: +d.v1.toFixed(4) }))];
    if (!l.details.length) delete l.details;
    await save('levels', l); v.destroy(); s.close(); render(); toast(D.length ? `${D.length} detail area${D.length > 1 ? 's' : ''} saved` : 'No detail areas');
  };
}

// turn a saved plan by quarter turns clockwise; everything placed on it turns with it
function rotCanvas(src, q) {
  q = ((q % 4) + 4) % 4; if (!q) return src;
  const o = document.createElement('canvas'); o.width = q % 2 ? src.height : src.width; o.height = q % 2 ? src.width : src.height;
  const x = o.getContext('2d'); x.translate(o.width / 2, o.height / 2); x.rotate(q * Math.PI / 2); x.drawImage(src, -src.width / 2, -src.height / 2); return o;
}
async function turnPlan(plan, q) {
  q = ((q % 4) + 4) % 4; if (!plan || !q) return;
  const img = await Maps.raster(plan); if (!img) throw new Error('this device cannot read the plan image');
  const c = document.createElement('canvas'); c.width = plan.w; c.height = plan.h; c.getContext('2d').drawImage(img, 0, 0, plan.w, plan.h);
  const out = rotCanvas(c, q);
  const cw = ([u, v]) => [1 - v, u], T = pt => { for (let i = 0; i < q; i++) pt = cw(pt); return pt; };
  plan.raster = await canvasBlob(out, 'image/jpeg', 0.9); plan.w = out.width; plan.h = out.height; plan.rv = Date.now();
  plan.north = Maps.norm((plan.north || 0) + 90 * q);
  if (plan.kind === 'pdf') plan.turn = ((plan.turn || 0) + 90 * q) % 360; // the PDF sheet then uses the turned image
  if (plan.gps && plan.gps.u != null) [plan.gps.u, plan.gps.v] = T([plan.gps.u, plan.gps.v]);
  await save('plans', plan);
  const j = J();
  for (const p of j.photos.filter(p => photoPlanId(p, lById(p.levelId)) === plan.id)) {
    if (p.u != null) [p.u, p.v] = T([p.u, p.v]);
    if (p.dir != null) p.dir = Maps.norm(p.dir + 90 * q);
    await save('photos', p);
  }
  for (const l of j.levels.filter(l => (l.details || []).some(d => d.planId === plan.id))) {
    l.details = l.details.map(d => { if (d.planId !== plan.id) return d; const a = T([d.u0, d.v0]), b = T([d.u1, d.v1]); return { ...d, u0: Math.min(a[0], b[0]), u1: Math.max(a[0], b[0]), v0: Math.min(a[1], b[1]), v1: Math.max(a[1], b[1]) }; });
    await save('levels', l);
  }
  render();
}
// turn each plan in a building by the quarter turns that bring its north closest to the first plan's north
async function lineUpNorth(b) {
  const ids = []; for (const l of levelsOf(b.id)) { if (l.planId && !ids.includes(l.planId)) ids.push(l.planId); for (const p of J().photos.filter(p => p.levelId === l.id && p.planId && !ids.includes(p.planId))) ids.push(p.planId); }
  const plans = ids.map(id => J().plans.find(p => p.id === id)).filter(Boolean);
  if (plans.length < 2) return toast('Only one plan in this building');
  const target = plans[0].north || 0; let n = 0;
  busy('Lining up north');
  try { for (const pl of plans.slice(1)) { const q = Math.round(Maps.norm(target - (pl.north || 0)) / 90) % 4; if (q) { await turnPlan(pl, q); n++; } } done(); }
  catch (e) { done(); return toast('Could not turn a plan: ' + e.message); }
  const off = plans.map(p => Math.round(Maps.norm((p.north || 0) - target + 180) - 180)).filter(d => Math.abs(d) > 10);
  toast(n ? `${n} plan${n > 1 ? 's' : ''} turned so north matches ${levelsOf(b.id).find(l => l.planId === plans[0].id)?.name || 'the first level'}${off.length ? '. Some north points still differ by more than 10°: check them with Set north.' : ''}` : 'North already lines up on every plan', 5000);
  render();
}
// change the north point of a saved plan (photo arrows stay where they are on the plan)
async function northSheet(plan, l) {
  if (!plan) return;
  let north = plan.north || 0;
  const s = sheet(`<div class="shead"><button class="btn sm" data-a="x">Cancel</button><div class="grow" style="text-align:center"><b>North: ${E(l.name)}</b></div><button class="btn sm pri" data-a="ok">Save</button></div><div class="sbody"><div id="nvw" style="flex:1;position:relative"></div></div>
    <div class="sfoot"><button class="btn sm" data-r="-15">⟲15</button><button class="btn sm" data-r="-1">−1</button><input type="range" id="nr" min="0" max="359" value="${Math.round(north)}" style="flex:1;min-width:120px"><button class="btn sm" data-r="1">+1</button><button class="btn sm" data-r="15">⟳15</button><span id="nv" class="muted">${Math.round(north)}°</span></div>`, { full: true });
  const img = await Maps.raster(plan);
  const v = new Viewer($('#nvw', s), {
    hint: 'Turn the arrow to match north on the drawing.',
    draw: (svg, vv) => {
      const r = vv.el.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2, a = north * Math.PI / 180, L = 70;
      svgEl(svg, 'circle', { cx, cy, r: L + 10, fill: 'rgba(255,255,255,.7)', stroke: '#333', 'stroke-width': 1.5 });
      svgEl(svg, 'line', { x1: cx, y1: cy, x2: cx + Math.sin(a) * L, y2: cy - Math.cos(a) * L, stroke: '#111', 'stroke-width': 5, 'stroke-linecap': 'round' });
      svgEl(svg, 'text', { x: cx + Math.sin(a) * (L + 24), y: cy - Math.cos(a) * (L + 24) + 7, 'text-anchor': 'middle', 'font-size': 22, 'font-weight': 700 }, 'N');
    }
  });
  v.setImage(img, plan.w, plan.h);
  const set = d => { north = Maps.norm(d); $('#nr', s).value = Math.round(north); $('#nv', s).textContent = Math.round(north) + '°'; v.redraw(); };
  $('#nr', s).oninput = e => set(+e.target.value);
  $$('[data-r]', s).forEach(b => b.onclick = () => set(north + +b.dataset.r));
  $('[data-a=x]', s).onclick = () => { v.destroy(); s.close(); };
  $('[data-a=ok]', s).onclick = async () => { plan.north = north; await save('plans', plan); v.destroy(); s.close(); render(); toast('North saved'); };
}

/* ---------- plan wizard ---------- */
function planWizard(level) {
  const W = { level, step: 'source', quad: null, mode: 'quad' };
  const s = sheet(`<div class="shead"><button class="btn sm" data-a="x">Cancel</button><div class="grow" style="text-align:center"><b>Plan for ${E(level.name)}</b></div><span style="width:70px"></span></div><div class="steps" id="wsteps"></div><div class="sbody" id="wbody"></div><div class="sfoot" id="wfoot"></div>`, { full: true });
  s.querySelector('[data-a=x]').onclick = () => { if (W.v) W.v.destroy(); s.close(); };
  const body = $('#wbody', s), foot = $('#wfoot', s);
  const steps = ['Source', 'Scale and north', 'Straighten / crop'];
  const stepIdx = { source: 0, scale: 1, crop: 2, north: 1 };
  function chips() { $('#wsteps', s).innerHTML = steps.map((t, i) => `<span class="${i === stepIdx[W.step] ? 'on' : ''}">${i + 1}. ${t}</span>`).join(''); }
  function viewer(opts) { if (W.v) W.v.destroy(); body.innerHTML = '<div id="wv" style="flex:1;position:relative"></div>'; W.v = new Viewer($('#wv', s), opts); return W.v; }

  async function stepSource() {
    W.step = 'source'; chips();
    const srcs = (await DB.byProject('sources', S.pid));
    const plansHere = J().plans.filter(p => J().levels.some(l => l.planId === p.id && l.buildingId === level.buildingId));
    body.innerHTML = `<div style="padding:12px;overflow:auto"><div class="srcgrid">
      <button class="hero" data-k="evac"><b>Photo of the fire evacuation diagram</b>Take a photo on this level. You'll straighten it, then scale it from two points.</button>
      <button data-k="image"><b>Image or screenshot</b>A plan image, sketch photo or screenshot.</button>
      <button data-k="pdf"><b>PDF drawing</b>Pick a page and crop to this building.</button>
      <button data-k="grid"><b>Blank scaled grid</b>No plan? Use a grid sized to the building.</button>
      <button data-k="copy" ${plansHere.length ? '' : 'disabled'}><b>Same as another level</b>Reuse a typical floor plan.</button>
    </div>${srcs.length ? `<h3 style="margin-top:16px">PDFs already loaded</h3>${srcs.map(x => `<button class="btn block" style="margin-bottom:6px;text-align:left" data-src="${x.id}">${E(x.name)}</button>`).join('')}` : ''}</div>`;
    foot.innerHTML = '';
    $$('[data-k]', body).forEach(b => b.onclick = () => pickSource(b.dataset.k, plansHere));
    $$('[data-src]', body).forEach(b => b.onclick = async () => { const src = await DB.get('sources', b.dataset.src); if (!src || !(await blobBytes(src.blob))) { toast('This phone can no longer read that saved PDF. Choose "PDF" and pick the file again.', 5000); return; } openPdf(src); });
  }
  async function pickSource(k, plansHere) {
    if (k === 'evac' || k === 'image') {
      const f = await pickFile('image/*', k === 'evac'); if (!f) return;
      busy('Loading image'); const d = await downscale(f, 3000, 0.9); done();
      W.kind = k; setSrc(d.canvas); W.mode = 'quad'; W.quad = k === 'evac' ? [[.08, .08], [.92, .08], [.92, .92], [.08, .92]] : [[0, 0], [1, 0], [1, 1], [0, 1]];
      stepScale();
    } else if (k === 'pdf') {
      const f = await pickFile('application/pdf,.pdf'); if (!f) return;
      busy('Saving PDF'); const src = { id: DB.uid(), projectId: S.pid, name: f.name, blob: new Blob([await f.arrayBuffer()], { type: 'application/pdf' }) };
      await save('sources', src); done();
      openPdf(src);
    } else if (k === 'grid') gridSheet();
    else if (k === 'copy') {
      body.innerHTML = `<div style="padding:12px"><h3>Use the plan from</h3>${J().levels.filter(l => l.buildingId === level.buildingId && l.planId && l.id !== level.id).map(l => `<button class="btn block" style="margin-bottom:6px" data-cp="${l.id}">${E(l.name)}</button>`).join('')}</div>`;
      $$('[data-cp]', body).forEach(b => b.onclick = async () => { const o = lById(b.dataset.cp); level.planId = o.planId; await save('levels', level); const pl = planOf(level); pl.shared = true; await save('plans', pl); finish(); });
    }
  }
  async function openPdf(src) {
    busy('Opening PDF');
    try {
      const doc = await pdfjsLib.getDocument({ data: new Uint8Array(await src.blob.arrayBuffer()) }).promise;
      W.pdf = { doc, src, page: 1, n: doc.numPages }; W.kind = 'pdf'; done(); pdfPage();
    } catch (e) { done(); toast('Could not open PDF: ' + e.message); }
  }
  async function pdfPage() {
    W.step = 'crop'; chips();
    busy(`Rendering page ${W.pdf.page}`);
    const page = await W.pdf.doc.getPage(W.pdf.page);
    const vp1 = page.getViewport({ scale: 1 });
    const sc = Math.min(2400 / vp1.width, 2400 / vp1.height);
    const vp = page.getViewport({ scale: sc });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
    await page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
    done();
    W.pdf.pageObj = page; W.pdf.vp1 = vp1; setSrc(c); W.mode = 'rect'; W.quad = [[.25, .25], [.75, .25], [.75, .75], [.25, .75]];
    stepScale();
  }
  // small north arrow in the top-right corner of the screen
  // small north arrow in the bottom-left corner of the plan view (it turns with the plan)
  function northBadge(svg, vv, deg) {
    const r = vv.el.getBoundingClientRect(), cx = 50, cy = r.height - 50, a = deg * Math.PI / 180, sx = Math.sin(a), sy = -Math.cos(a);
    svgEl(svg, 'circle', { cx, cy, r: 38, fill: 'rgba(255,255,255,.9)', stroke: '#333', 'stroke-width': 1.5 });
    svgEl(svg, 'line', { x1: cx - sx * 16, y1: cy - sy * 16, x2: cx + sx * 14, y2: cy + sy * 14, stroke: '#111', 'stroke-width': 4, 'stroke-linecap': 'round' });
    svgEl(svg, 'polygon', { points: [[cx + sx * 20, cy + sy * 20], [cx + sx * 8 - sy * 7, cy + sy * 8 + sx * 7], [cx + sx * 8 + sy * 7, cy + sy * 8 - sx * 7]].map(q => q.join(',')).join(' '), fill: '#111' });
    svgEl(svg, 'text', { x: cx + sx * 29, y: cy + sy * 29 + 5, 'text-anchor': 'middle', 'font-size': 14, 'font-weight': 700, fill: RED }, 'N');
  }
  function setSrc(cv) { W.srcBase = cv; W.srcCanvas = W.tilt ? tiltCanvas(cv, W.tilt) : cv; }
  function stepCrop(isPdf) {
    W.step = 'crop'; chips();
    const c = W.srcCanvas;
    const v = viewer({
      hint: isPdf ? 'Drag the corners around this building. Pinch to zoom. The N arrow turns with the plan.' : 'Drag the four corners onto the corners of the diagram to straighten it. The N arrow turns with the plan.',
      draw: (svg, vv) => {
        { // faint square grid to judge whether the plan is straight
          const [x0, y0] = vv.toS(0, 0), [x1, y1] = vv.toS(1, 1), step = Math.max(24, Math.min(x1 - x0, y1 - y0) / 8);
          for (let x = x0; x <= x1 + 0.5; x += step) svgEl(svg, 'line', { x1: x, y1: y0, x2: x, y2: y1, stroke: BLUE, 'stroke-width': 0.6, opacity: 0.35 });
          for (let y = y0; y <= y1 + 0.5; y += step) svgEl(svg, 'line', { x1: x0, y1: y, x2: x1, y2: y, stroke: BLUE, 'stroke-width': 0.6, opacity: 0.35 });
        }
        northBadge(svg, vv, Maps.norm((W.northB || 0) + (W.tilt || 0) + (isPdf ? W.turn || 0 : 0)));
        const pts = W.quad.map(q => vv.toS(q[0], q[1]));
        svgEl(svg, 'polygon', { points: pts.map(p => p.join(',')).join(' '), fill: 'rgba(0,93,170,.12)', stroke: BLUE, 'stroke-width': 2 });
        pts.forEach(p => svgEl(svg, 'circle', { cx: p[0], cy: p[1], r: 13, fill: '#fff', stroke: BLUE, 'stroke-width': 3 }));
      },
      handles: () => W.quad.map(q => ({ u: q[0], v: q[1] })),
      onHandleMove: (i, u, w) => {
        if (W.mode === 'rect') { const o = (i + 2) % 4; const q = W.quad[o]; const x0 = Math.min(u, q[0]), x1 = Math.max(u, q[0]), y0 = Math.min(w, q[1]), y1 = Math.max(w, q[1]); W.quad = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]; }
        else W.quad[i] = [u, w];
      }
    });
    v.setImage(c, c.width, c.height);
    const tb = d => `<button class="btn sm" data-tilt="${d}">${d > 0 ? '+' : '−'}${Math.abs(d)}</button>`;
    foot.innerHTML = `${isPdf ? `<button class="btn sm" data-a="pp">‹</button><span class="muted">Page ${W.pdf.page} of ${W.pdf.n}</span><button class="btn sm" data-a="pn">›</button>` : `<button class="btn sm" data-a="mode">${W.mode === 'quad' ? 'Crop only (no straightening)' : 'Straighten (4 corners)'}</button>`}
      <div class="row" style="width:100%;gap:4px;align-items:center;flex-wrap:wrap"><span class="muted">Straighten</span>${[-10, -5, -1].map(tb).join('')}<b style="min-width:44px;text-align:center">${(W.tilt || 0) > 0 ? '+' : ''}${W.tilt || 0}°</b>${[1, 5, 10].map(tb).join('')}${W.tilt ? '<button class="btn sm" data-tilt="0">Reset</button>' : ''}</div>
      <button class="btn sm" data-a="all">Whole ${isPdf ? 'page' : 'image'}</button><button class="btn sm" data-a="rot" title="Rotate 90° clockwise">⟳ 90°${isPdf && W.turn ? ` (${W.turn}°)` : ''}</button><span class="grow"></span><button class="btn pri" data-a="next">Save plan</button>`;
    if (isPdf) {
      foot.querySelector('[data-a=pp]').onclick = () => { if (W.pdf.page > 1) { W.pdf.page--; pdfPage(); } };
      foot.querySelector('[data-a=pn]').onclick = () => { if (W.pdf.page < W.pdf.n) { W.pdf.page++; pdfPage(); } };
    } else foot.querySelector('[data-a=mode]').onclick = () => { W.mode = W.mode === 'quad' ? 'rect' : 'quad'; if (W.mode === 'rect') { const xs = W.quad.map(q => q[0]), ys = W.quad.map(q => q[1]); W.quad = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)], [Math.min(...xs), Math.max(...ys)]]; } stepCrop(false); };
    $$('[data-tilt]', foot).forEach(bt => bt.onclick = () => { const d = +bt.dataset.tilt; W.tilt = d === 0 ? 0 : Math.max(-45, Math.min(45, (W.tilt || 0) + d)); setSrc(W.srcBase || W.srcCanvas); stepCrop(isPdf); });
    foot.querySelector('[data-a=all]').onclick = () => { W.quad = [[0, 0], [1, 0], [1, 1], [0, 1]]; v.redraw(); };
    foot.querySelector('[data-a=rot]').onclick = () => {
      if (isPdf) { W.turn = ((W.turn || 0) + 90) % 360; toast(W.turn ? `Plan will be turned ${W.turn}° clockwise after cropping` : 'No rotation'); stepCrop(true); return; }
      setSrc(rot90(W.srcBase || W.srcCanvas)); W.northB = Maps.norm((W.northB || 0) + 90);
      if (W.scaleIn && W.scaleIn.a) { const r = ([u, w]) => [1 - w, u]; W.scaleIn.a = r(W.scaleIn.a); W.scaleIn.b = r(W.scaleIn.b); }
      W.quad = W.quad.map(([u, w]) => [1 - w, u]); if (W.mode === 'quad') W.quad = [W.quad[3], W.quad[0], W.quad[1], W.quad[2]];
      else { const xs = W.quad.map(q => q[0]), ys = W.quad.map(q => q[1]); W.quad = [[Math.min(...xs), Math.min(...ys)], [Math.max(...xs), Math.min(...ys)], [Math.max(...xs), Math.max(...ys)], [Math.min(...xs), Math.max(...ys)]]; }
      stepCrop(false);
    };
    foot.querySelector('[data-a=next]').onclick = async () => {
      busy('Preparing plan');
      try {
        if (isPdf) {
          if (W.tilt) { await pdfTiltedCrop(); done(); finishScale(); finishNorth(); return savePlan(); }
          const xs = W.quad.map(q => q[0]), ys = W.quad.map(q => q[1]);
          const cr = { u0: Math.max(0, Math.min(...xs)), v0: Math.max(0, Math.min(...ys)), u1: Math.min(1, Math.max(...xs)), v1: Math.min(1, Math.max(...ys)) };
          const vp1 = W.pdf.vp1, cw = (cr.u1 - cr.u0) * vp1.width, ch = (cr.v1 - cr.v0) * vp1.height;
          const sc = Math.min(3000 / cw, 3000 / ch, 10);
          const vp = W.pdf.pageObj.getViewport({ scale: sc, offsetX: -cr.u0 * vp1.width * sc, offsetY: -cr.v0 * vp1.height * sc });
          const out = document.createElement('canvas'); out.width = Math.round(cw * sc); out.height = Math.round(ch * sc);
          const ctx = out.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, out.width, out.height);
          await W.pdf.pageObj.render({ canvasContext: ctx, viewport: vp }).promise;
          W.out = out; W.crop = cr; W.pxPerPt = sc; W.view = W.pdf.pageObj.view; W.rot = W.pdf.pageObj.rotate;
          for (let t = 0; t < (W.turn || 0); t += 90) W.out = rot90(W.out);
        } else if (W.mode === 'quad') W.out = warp(W.srcCanvas, W.quad);
        else { const xs = W.quad.map(q => q[0]), ys = W.quad.map(q => q[1]); const x0 = Math.min(...xs) * c.width, y0 = Math.min(...ys) * c.height, w = (Math.max(...xs) - Math.min(...xs)) * c.width, h = (Math.max(...ys) - Math.min(...ys)) * c.height; const o = document.createElement('canvas'); o.width = Math.round(w); o.height = Math.round(h); o.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, o.width, o.height); W.out = o; }
        done(); finishScale(); finishNorth(); await savePlan();
      } catch (e) { done(); toast('Could not prepare plan: ' + e.message); console.error(e); }
    };
  }
  // crop box drawn on the turned preview -> page area -> sharp render -> turn -> cut the box out
  async function pdfTiltedCrop() {
    const B = W.srcBase, T = W.srcCanvas, a = W.tilt * Math.PI / 180, co = Math.cos(a), si = Math.sin(a);
    const toBase = (X, Y) => { const dx = X - T.width / 2, dy = Y - T.height / 2; return [dx * co + dy * si + B.width / 2, -dx * si + dy * co + B.height / 2]; };
    const xs = W.quad.map(q => q[0] * T.width), ys = W.quad.map(q => q[1] * T.height);
    const X0 = Math.min(...xs), X1 = Math.max(...xs), Y0 = Math.min(...ys), Y1 = Math.max(...ys);
    const corners = [[X0, Y0], [X1, Y0], [X1, Y1], [X0, Y1]].map(p => toBase(...p));
    const bu = corners.map(p => p[0] / B.width), bv = corners.map(p => p[1] / B.height);
    const cr = { u0: Math.max(0, Math.min(...bu)), v0: Math.max(0, Math.min(...bv)), u1: Math.min(1, Math.max(...bu)), v1: Math.min(1, Math.max(...bv)) };
    const vp1 = W.pdf.vp1, cw = (cr.u1 - cr.u0) * vp1.width, ch = (cr.v1 - cr.v0) * vp1.height;
    const sc = Math.min(3000 / cw, 3000 / ch, 10);
    const vp = W.pdf.pageObj.getViewport({ scale: sc, offsetX: -cr.u0 * vp1.width * sc, offsetY: -cr.v0 * vp1.height * sc });
    const R = document.createElement('canvas'); R.width = Math.round(cw * sc); R.height = Math.round(ch * sc);
    const rx = R.getContext('2d'); rx.fillStyle = '#fff'; rx.fillRect(0, 0, R.width, R.height);
    await W.pdf.pageObj.render({ canvasContext: rx, viewport: vp }).promise;
    const k = sc * vp1.width / B.width; // render pixels per preview pixel
    const R2 = tiltCanvas(R, W.tilt);
    const [cbx, cby] = toBase((X0 + X1) / 2, (Y0 + Y1) / 2);
    const px = (cbx - cr.u0 * B.width) * k - R.width / 2, py = (cby - cr.v0 * B.height) * k - R.height / 2;
    const cx = px * co - py * si + R2.width / 2, cy = px * si + py * co + R2.height / 2;
    const w = Math.round((X1 - X0) * k), h = Math.round((Y1 - Y0) * k);
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const ox = out.getContext('2d'); ox.fillStyle = '#fff'; ox.fillRect(0, 0, w, h); ox.drawImage(R2, cx - w / 2, cy - h / 2, w, h, 0, 0, w, h);
    W.out = out; W.crop = cr; W.pxPerPt = sc; W.view = W.pdf.pageObj.view; W.rot = W.pdf.pageObj.rotate;
    for (let t = 0; t < (W.turn || 0); t += 90) W.out = rot90(W.out);
  }
  function stepScale() {
    W.step = 'scale'; chips();
    const o = W.srcBase || W.srcCanvas, isPdf = W.kind === 'pdf'; W.a = W.a || [0.3, 0.5]; W.b = W.b || [0.7, 0.5];
    const v = viewer({
      hint: 'Drag the A and B bubbles. The fine line ends (shown magnified while you drag) go on two points a known distance apart, such as door to door or grid lines. Enter the distance, then turn the N arrow to match north on the drawing.',
      loupe: true,
      draw: (svg, vv) => {
        northBadge(svg, vv, W.northB || 0);
        const [ax, ay] = vv.toS(...W.a), [bx, by] = vv.toS(...W.b), OFF = 46;
        svgEl(svg, 'line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: '#fff', 'stroke-width': 4, opacity: 0.7 });
        svgEl(svg, 'line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: RED, 'stroke-width': 1.5 });
        const L = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / L * 12, ny = (bx - ax) / L * 12; // end ticks square to the line
        [[ax, ay, 'A'], [bx, by, 'B']].forEach(([x, y, t]) => {
          svgEl(svg, 'line', { x1: x - nx, y1: y - ny, x2: x + nx, y2: y + ny, stroke: RED, 'stroke-width': 1.5 });
          svgEl(svg, 'circle', { cx: x, cy: y, r: 2, fill: RED });
          svgEl(svg, 'line', { x1: x, y1: y + 4, x2: x, y2: y + OFF - 13, stroke: RED, 'stroke-width': 1, 'stroke-dasharray': '3 3' });
          svgEl(svg, 'circle', { cx: x, cy: y + OFF, r: 13, fill: '#fff', stroke: RED, 'stroke-width': 3 });
          svgEl(svg, 'text', { x, y: y + OFF + 5, 'text-anchor': 'middle', 'font-weight': 700, fill: RED, 'font-size': 14 }, t);
        });
      },
      handles: () => [{ u: W.a[0], v: W.a[1], dy: 46 }, { u: W.b[0], v: W.b[1], dy: 46 }],
      onHandleMove: (i, u, w) => { if (i === 0) W.a = [u, w]; else W.b = [u, w]; }
    });
    v.setImage(o, o.width, o.height);
    foot.innerHTML = `${isPdf ? `<div class="row" style="width:100%;gap:6px;align-items:center"><button class="btn sm" data-a="pp">‹</button><span class="muted">Page ${W.pdf.page} of ${W.pdf.n}</span><button class="btn sm" data-a="pn">›</button></div>` : ''}<label class="muted">A–B distance (m)</label><input type="number" id="dist" step="0.01" inputmode="decimal" style="width:100px" value="${W.dist || ''}">
      ${W.kind === 'pdf' ? `<label class="muted">or drawing scale 1:</label><input type="number" id="dscale" style="width:80px" placeholder="200" inputmode="numeric">` : ''}
      <div class="row" style="width:100%;gap:4px;align-items:center;flex-wrap:wrap"><span class="muted">North</span><button class="btn sm" data-r="-15">⟲15</button><button class="btn sm" data-r="-1">−1</button><input type="range" id="nr" min="0" max="359" value="${Math.round(W.northB || 0)}" style="flex:1;min-width:90px"><button class="btn sm" data-r="1">+1</button><button class="btn sm" data-r="15">⟳15</button><span id="nv" class="muted" style="min-width:36px">${Math.round(W.northB || 0)}°</span><button class="btn sm" data-a="phone">From phone</button></div>
      <span class="grow"></span><button class="btn sm" data-a="skip">Skip scale</button><button class="btn pri" data-a="next">Next</button>`;
    const setN = d => { W.northB = Maps.norm(d); $('#nr', s).value = Math.round(W.northB); $('#nv', s).textContent = Math.round(W.northB) + '°'; v.redraw(); };
    $('#nr', s).oninput = e => setN(+e.target.value);
    $$('[data-r]', foot).forEach(b => b.onclick = () => setN((W.northB || 0) + +b.dataset.r));
    foot.querySelector('[data-a=phone]').onclick = async () => {
      if (!C.on) { const ok = await startCompass(); if (!ok) return; await new Promise(r => setTimeout(r, 900)); }
      if (C.mag == null) return toast('No compass reading yet. Try again.');
      const up = Maps.norm(C.mag + parseFloat(LS.get('pp_decl', '11') || 0)); setN(-up); toast(`Top of the sheet faces ${Math.round(up)}° (${Maps.compassName(up)})`);
    };
    if (isPdf) { foot.querySelector('[data-a=pp]').onclick = () => { if (W.pdf.page > 1) { W.pdf.page--; pdfPage(); } }; foot.querySelector('[data-a=pn]').onclick = () => { if (W.pdf.page < W.pdf.n) { W.pdf.page++; pdfPage(); } }; }
    foot.querySelector('[data-a=skip]').onclick = () => { W.scaleIn = null; stepCrop(isPdf); };
    foot.querySelector('[data-a=next]').onclick = () => {
      const ds = $('#dscale', s) && +$('#dscale', s).value, dist = +$('#dist', s).value;
      if (ds) W.scaleIn = { ds };
      else if (dist > 0) { W.scaleIn = { a: [...W.a], b: [...W.b], dist }; W.dist = dist; }
      else return toast('Enter the distance between A and B, or tap Skip');
      stepCrop(isPdf);
    };
  }
  // the scale was measured on the whole sheet; carry it through the turn, straighten and crop to the finished plan
  function finishScale() {
    const si = W.scaleIn; W.scale = null; if (!si) return;
    if (si.ds) { W.scale = { mPerPx: (1 / W.pxPerPt) * 0.000352778 * si.ds, drawingScale: si.ds }; return; }
    const B = W.srcBase || W.srcCanvas, A0 = [si.a[0] * B.width, si.a[1] * B.height], B0 = [si.b[0] * B.width, si.b[1] * B.height];
    let px;
    if (W.kind === 'pdf') px = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]) * W.pxPerPt * W.pdf.vp1.width / B.width; // preview px -> plan px
    else if (W.mode === 'quad') {
      const T = W.srcCanvas, a = (W.tilt || 0) * Math.PI / 180, co = Math.cos(a), sn = Math.sin(a);
      const toT = ([x, y]) => { const dx = x - B.width / 2, dy = y - B.height / 2; return [dx * co - dy * sn + T.width / 2, dx * sn + dy * co + T.height / 2]; };
      const P = W.quad.map(q => [q[0] * T.width, q[1] * T.height]), w = W.out.width, h = W.out.height;
      const Hm = homography(P, [[0, 0], [w, 0], [w, h], [0, h]]);
      const map = ([x, y]) => { const z = Hm[6] * x + Hm[7] * y + 1; return [(Hm[0] * x + Hm[1] * y + Hm[2]) / z, (Hm[3] * x + Hm[4] * y + Hm[5]) / z]; };
      const a2 = map(toT(A0)), b2 = map(toT(B0)); px = Math.hypot(b2[0] - a2[0], b2[1] - a2[1]);
    } else px = Math.hypot(B0[0] - A0[0], B0[1] - A0[1]); // turning and cropping keep the pixel size
    W.scale = { mPerPx: si.dist / px, dist: si.dist };
  }
  function finishNorth() {
    let n = (W.northB || 0) + (W.tilt || 0) + (W.kind === 'pdf' ? W.turn || 0 : 0);
    if (W.kind !== 'pdf' && W.mode === 'quad') { // perspective straightening can bend directions: map a short north line from the middle of the corners
      const B = W.srcBase || W.srcCanvas, T = W.srcCanvas, a = (W.tilt || 0) * Math.PI / 180, co = Math.cos(a), sn = Math.sin(a);
      const fromT = ([X, Y]) => { const dx = X - T.width / 2, dy = Y - T.height / 2; return [dx * co + dy * sn + B.width / 2, -dx * sn + dy * co + B.height / 2]; };
      const toT = ([x, y]) => { const dx = x - B.width / 2, dy = y - B.height / 2; return [dx * co - dy * sn + T.width / 2, dx * sn + dy * co + T.height / 2]; };
      const P = W.quad.map(q => [q[0] * T.width, q[1] * T.height]), w = W.out.width, h = W.out.height;
      const Hm = homography(P, [[0, 0], [w, 0], [w, h], [0, h]]);
      const map = ([x, y]) => { const z = Hm[6] * x + Hm[7] * y + 1; return [(Hm[0] * x + Hm[1] * y + Hm[2]) / z, (Hm[3] * x + Hm[4] * y + Hm[5]) / z]; };
      const c = fromT([P.reduce((t, p) => t + p[0], 0) / 4, P.reduce((t, p) => t + p[1], 0) / 4]), r = (W.northB || 0) * Math.PI / 180, L = Math.min(B.width, B.height) / 20;
      const p0 = map(toT(c)), p1 = map(toT([c[0] + Math.sin(r) * L, c[1] - Math.cos(r) * L]));
      n = Math.atan2(p1[0] - p0[0], -(p1[1] - p0[1])) * 180 / Math.PI;
    }
    W.north = Maps.norm(n);
  }
  function stepNorth() {
    W.step = 'north'; chips();
    W.north = W.north ?? 0;
    const o = W.out;
    const v = viewer({
      hint: 'Turn the arrow to match north on the drawing. On an evacuation diagram with no north point, hold the phone flat with its top pointing the same way as the top of the diagram and tap "From phone".',
      draw: (svg, vv) => {
        const r = vv.el.getBoundingClientRect(), cx = r.width / 2, cy = r.height / 2, a = W.north * Math.PI / 180, L = 70;
        svgEl(svg, 'circle', { cx, cy, r: L + 10, fill: 'rgba(255,255,255,.7)', stroke: '#333', 'stroke-width': 1.5 });
        svgEl(svg, 'line', { x1: cx, y1: cy, x2: cx + Math.sin(a) * L, y2: cy - Math.cos(a) * L, stroke: '#111', 'stroke-width': 5, 'stroke-linecap': 'round' });
        svgEl(svg, 'text', { x: cx + Math.sin(a) * (L + 24), y: cy - Math.cos(a) * (L + 24) + 7, 'text-anchor': 'middle', 'font-size': 22, 'font-weight': 700 }, 'N');
      }
    });
    v.setImage(o, o.width, o.height);
    foot.innerHTML = `<button class="btn sm" data-r="-15">⟲15</button><button class="btn sm" data-r="-1">−1</button><input type="range" id="nr" min="0" max="359" value="${Math.round(W.north)}" style="flex:1;min-width:120px"><button class="btn sm" data-r="1">+1</button><button class="btn sm" data-r="15">⟳15</button>
      <button class="btn sm" data-a="phone">From phone</button><span id="nv" class="muted">${Math.round(W.north)}°</span><button class="btn pri" data-a="save">Save plan</button>`;
    const set = d => { W.north = Maps.norm(d); $('#nr', s).value = Math.round(W.north); $('#nv', s).textContent = Math.round(W.north) + '°'; v.redraw(); };
    $('#nr', s).oninput = e => set(+e.target.value);
    $$('[data-r]', foot).forEach(b => b.onclick = () => set(W.north + +b.dataset.r));
    foot.querySelector('[data-a=phone]').onclick = async () => {
      if (!C.on) { const ok = await startCompass(); if (!ok) return; await new Promise(r => setTimeout(r, 900)); }
      if (C.mag == null) return toast('No compass reading yet. Try again.');
      const up = Maps.norm(C.mag + parseFloat(LS.get('pp_decl', '11') || 0)); set(-up); toast(`Top of plan faces ${Math.round(up)}° (${Maps.compassName(up)})`);
    };
    foot.querySelector('[data-a=save]').onclick = savePlan;
  }
  async function savePlan() {
    busy('Saving plan');
    const blob = await canvasBlob(W.out, 'image/jpeg', 0.88);
    const plan = { id: DB.uid(), projectId: S.pid, name: `${bById(level.buildingId).name} ${level.name}`, kind: W.kind === 'pdf' ? 'pdf' : W.kind, raster: blob, w: W.out.width, h: W.out.height, scale: W.scale || null, north: W.north || 0, rv: Date.now() };
    if (W.tilt) plan.tilt = W.tilt;
    if (W.kind === 'pdf') Object.assign(plan, { sourceId: W.pdf.src.id, pageIndex: W.pdf.page - 1, view: W.view, crop: W.crop, rot: W.rot, turn: W.turn || 0 });
    await save('plans', plan); J().plans.push(plan);
    for (const p of J().photos.filter(p => p.levelId === level.id && (!p.planId || p.planId === level.planId))) { p.planId = plan.id; await save('photos', p); }
    level.planId = plan.id; await save('levels', level);
    done(); finish();
  }
  function gridSheet() {
    body.innerHTML = `<div style="padding:12px"><h3>Blank scaled grid</h3><p class="muted">Size it to the building footprint (from the site plan or paced out). You can sketch the layout later in Bluebeam on the exported plan.</p>
      <div class="row"><div class="grow"><label class="f">Width east–west (m)</label><input type="number" id="gw" value="30"></div><div class="grow"><label class="f">Depth north–south (m)</label><input type="number" id="gd" value="20"></div></div>
      <label class="f">Grid spacing (m)</label><input type="number" id="gs" value="5"></div>`;
    foot.innerHTML = '<span class="grow"></span><button class="btn pri" data-a="mk">Create grid</button>';
    foot.querySelector('[data-a=mk]').onclick = () => {
      const gw = +$('#gw', s).value || 30, gd = +$('#gd', s).value || 20, gs = +$('#gs', s).value || 5;
      const ppm = Math.min(2400 / gw, 2400 / gd, 60), m = 40;
      const c = document.createElement('canvas'); c.width = Math.round(gw * ppm + 2 * m); c.height = Math.round(gd * ppm + 2 * m);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
      x.strokeStyle = '#c8d3df'; x.lineWidth = 1; x.font = '14px Arial'; x.fillStyle = '#7a8794';
      let n = 0; for (let i = 0; i <= gw + 1e-6; i += gs) { const X = m + i * ppm; x.beginPath(); x.moveTo(X, m); x.lineTo(X, c.height - m); x.stroke(); x.fillText(String(++n), X - 4, m - 10); }
      const L = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'; n = 0; for (let j = 0; j <= gd + 1e-6; j += gs) { const Y = m + j * ppm; x.beginPath(); x.moveTo(m, Y); x.lineTo(c.width - m, Y); x.stroke(); x.fillText(L[n++ % 26], 12, Y + 5); }
      x.strokeStyle = '#333'; x.lineWidth = 3; x.strokeRect(m, m, gw * ppm, gd * ppm);
      W.kind = 'grid'; W.out = c; W.scale = { mPerPx: 1 / ppm, grid: { gw, gd, gs } }; W.north = 0; stepNorth();
    };
  }
  async function finish() { if (W.v) W.v.destroy(); s.remove(); await loadJob(S.pid); toast('Plan saved'); render(); }
  stepSource();
}
// rotate a canvas 90 degrees clockwise
// turn a plan by a few degrees (positive = clockwise); the canvas grows to fit and the corners are white
function tiltCanvas(src, deg) {
  if (!deg) return src;
  const a = deg * Math.PI / 180, c = Math.abs(Math.cos(a)), sn = Math.abs(Math.sin(a));
  const o = document.createElement('canvas'); o.width = Math.round(src.width * c + src.height * sn); o.height = Math.round(src.width * sn + src.height * c);
  const x = o.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, o.width, o.height); x.translate(o.width / 2, o.height / 2); x.rotate(a); x.drawImage(src, -src.width / 2, -src.height / 2); return o;
}
function rot90(src) {
  const o = document.createElement('canvas'); o.width = src.height; o.height = src.width;
  const x = o.getContext('2d'); x.translate(o.width, 0); x.rotate(Math.PI / 2); x.drawImage(src, 0, 0); return o;
}
// perspective warp of a quad (normalised corners TL,TR,BR,BL) to a rectangle
function warp(src, quad) {
  const W0 = src.width, H0 = src.height;
  const P = quad.map(q => [q[0] * W0, q[1] * H0]);
  const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  let w = Math.max(d(P[0], P[1]), d(P[3], P[2])), h = Math.max(d(P[0], P[3]), d(P[1], P[2]));
  const k = Math.min(1, 2400 / Math.max(w, h)); w = Math.round(w * k); h = Math.round(h * k);
  const Hm = homography([[0, 0], [w, 0], [w, h], [0, h]], P);
  const sd = src.getContext('2d').getImageData(0, 0, W0, H0).data;
  const out = document.createElement('canvas'); out.width = w; out.height = h;
  const oc = out.getContext('2d'), od = oc.createImageData(w, h), o = od.data;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const z = Hm[6] * x + Hm[7] * y + 1, sx = (Hm[0] * x + Hm[1] * y + Hm[2]) / z, sy = (Hm[3] * x + Hm[4] * y + Hm[5]) / z;
    const i = (y * w + x) * 4;
    if (sx < 0 || sy < 0 || sx >= W0 - 1 || sy >= H0 - 1) { o[i] = o[i + 1] = o[i + 2] = 255; o[i + 3] = 255; continue; }
    const x0 = sx | 0, y0 = sy | 0, fx = sx - x0, fy = sy - y0, j = (y0 * W0 + x0) * 4, j2 = j + W0 * 4;
    for (let c = 0; c < 3; c++) o[i + c] = (sd[j + c] * (1 - fx) + sd[j + 4 + c] * fx) * (1 - fy) + (sd[j2 + c] * (1 - fx) + sd[j2 + 4 + c] * fx) * fy;
    o[i + 3] = 255;
  }
  oc.putImageData(od, 0, 0); return out;
}
function homography(from, to) {
  const A = [], b = [];
  for (let i = 0; i < 4; i++) { const [x, y] = from[i], [u, v] = to[i]; A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u); A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
  for (let i = 0; i < 8; i++) { let m = i; for (let r = i + 1; r < 8; r++) if (Math.abs(A[r][i]) > Math.abs(A[m][i])) m = r; [A[i], A[m]] = [A[m], A[i]]; [b[i], b[m]] = [b[m], b[i]]; for (let r = i + 1; r < 8; r++) { const f = A[r][i] / A[i][i]; for (let c = i; c < 8; c++) A[r][c] -= f * A[i][c]; b[r] -= f * b[i]; } }
  const x = Array(8).fill(0); for (let i = 7; i >= 0; i--) { let s = b[i]; for (let c = i + 1; c < 8; c++) s -= A[i][c] * x[c]; x[i] = s / A[i][i]; }
  return x;
}

/* ---------- photos tab ---------- */
function renderPhotos() {
  const j = J();
  S.repB = S.repB && bById(S.repB) ? S.repB : (j.buildings[0] || {}).id;
  const ps = j.photos.filter(p => p.buildingId === S.repB).sort((a, b) => a.num - b.num);
  const mine = me();
  main.innerHTML = `<div class="pad"><div class="row" style="margin-bottom:10px"><select id="pb" class="grow">${j.buildings.map(b => `<option value="${b.id}" ${b.id === S.repB ? 'selected' : ''}>${E(b.name)} (${j.photos.filter(p => p.buildingId === b.id).length})</option>`).join('')}</select></div>
    ${Wording.enabled() && ps.length ? '<button class="btn block" style="margin-bottom:10px" id="harm">Make all descriptions read in one voice</button>' : ''}
    ${levelsOf(S.repB).map(l => { const lp = ps.filter(p => p.levelId === l.id); if (!lp.length) return ''; return `<h3 style="margin:14px 0 8px">${E(l.name)} <span class="muted">${lp.length}</span></h3><div class="thumbs">${lp.map(p => { const u = thumbURL(p); return `<button class="thumb" data-p="${p.id}"><img src="${u}" alt="" loading="lazy" onerror="window.ppFixThumb && ppFixThumb('${p.id}')"><div><b>${p.num}</b> ${E((p.description || 'No description').slice(0, 70))}${p.u == null ? ' <span class="pill warn">no position</span>' : ''}${p.include === false ? ' <span class="pill warn">excluded</span>' : ''}${p.inspector && p.inspector !== mine ? ` <span class="muted">· ${E(p.inspector)}</span>` : ''}</div></button>`; }).join('')}</div>`; }).join('') || '<div class="empty">No photos for this building yet.</div>'}</div>`;
  $('#pb').onchange = e => { S.repB = e.target.value; render(); };
  $$('[data-p]', main).forEach(b => b.onclick = () => photoSheet(j.photos.find(p => p.id === b.dataset.p), false));
  const hb = $('#harm'); if (hb) hb.onclick = async () => {
    busy('Rewriting descriptions in one voice');
    try {
      const items = ps.filter(p => p.description).map(p => ({ id: p.id, num: p.num, text: p.description, level: (lById(p.levelId) || {}).name }));
      const out = await Wording.harmonise(items);
      let n = 0; for (const p of ps) if (out[p.id] && out[p.id] !== p.description) { p.raw = p.raw || p.description; p.description = out[p.id]; await save('photos', p); n++; }
      done(); toast(`${n} descriptions updated`); render();
    } catch (e) { done(); toast('Could not rewrite: ' + e.message); }
  };
}

/* ---------- report tab ---------- */
function renderReport() {
  const j = J(), P = j.project;
  S.repB = S.repB && bById(S.repB) ? S.repB : (j.buildings[0] || {}).id;
  const b = bById(S.repB);
  const f = (id, label, val, type = 'text', ph = '') => `<label class="f">${label}</label><input type="${type}" data-pf="${id}" ${({ author: 'ppstaff', checked: 'ppstaff', approved: 'ppstaff', authorTitle: 'pptitles', authorQuals: 'ppquals' })[id] ? `list="${({ author: 'ppstaff', checked: 'ppstaff', approved: 'ppstaff', authorTitle: 'pptitles', authorQuals: 'ppquals' })[id]}" autocomplete="off"` : ''} value="${E(val || '')}" placeholder="${E(ph)}">`;
  const bt = (id, label, def) => `<label class="f">${label}</label><textarea data-bf="${id}" rows="5" placeholder="${E(def ? 'Leave blank to use the standard text' : '')}">${E(b[id] || '')}</textarea>`;
  main.innerHTML = `<div class="pad">${backupBanner()}${tip('report', 'Fill in the job details once, then for each building: <b>Word report</b> and <b>Photo plans PDF</b>. Send the wording file and Word draft to Claude to polish, import it back, and make the report again. Make a <b>Full backup</b> at the end of each site day.')}
    <div class="card"><h3>Job details (all reports)</h3>
      ${f('name', 'Job name', P.name)}${f('site', 'Development site', P.site)}${f('client', 'Client', P.client)}${f('clientRef', 'Client reference no.', P.clientRef)}${f('projectNo', 'Projex project no.', P.projectNo)}
      <label class="f">Report type</label><select data-pf="reportType">${['Building Condition Report', 'Dilapidation Report', 'Pre-construction Dilapidation Report', 'Post-construction Dilapidation Report'].map(x => `<option ${x === P.reportType ? 'selected' : ''}>${x}</option>`).join('')}</select>
      <div class="row"><div class="grow">${f('inspectionDate', 'Inspection date', P.inspectionDate, 'date')}</div><div class="grow">${f('reportDate', 'Report date', P.reportDate || todayISO(), 'date')}</div></div>
      <div class="row"><div class="grow">${f('author', 'Prepared by (report voice)', P.author)}</div><div class="grow">${f('authorTitle', 'Title', P.authorTitle, 'text', 'Senior Structural Engineer')}</div></div>
      ${f('authorQuals', 'Qualifications and registration (under the signature)', P.authorQuals, 'text', 'e.g. BEng (Hons) | CPEng | RPEQ 12345')}
      <div class="row"><div class="grow">${f('checked', 'Checked', P.checked)}</div><div class="grow">${f('approved', 'Approved', P.approved)}</div><div style="width:80px">${f('rev', 'Rev', P.rev || 'A')}</div></div>
      ${f('weather', 'Weather on the day (tap to add, or type)', P.weather, 'text', 'e.g. Overcast and windy')}
      <div class="row" style="gap:4px;margin-top:4px;flex-wrap:wrap" id="wx_chips">${Report.WEATHER.map(w => `<button class="btn sm${weatherHas(P.weather, w) ? ' pri' : ''}" data-wx="${w}">${w}</button>`).join('')}</div>
      <label class="f">Photos per row in the report</label><select data-pf="perRow"><option value="2" ${+P.perRow !== 1 ? 'selected' : ''}>2 (compact)</option><option value="1" ${+P.perRow === 1 ? 'selected' : ''}>1 (large)</option></select>
    </div>
    ${b ? `<div class="card"><div class="row"><h3 class="grow">Report for</h3><select id="rb" style="width:60%">${j.buildings.map(x => `<option value="${x.id}" ${x.id === b.id ? 'selected' : ''}>${E(x.name)}</option>`).join('')}</select></div>
      <p class="muted">${j.photos.filter(p => p.buildingId === b.id).length} photos. Each building gets its own report and its own photo plan set.</p>
      ${Wording.enabled() ? '<button class="btn block" id="draft">Draft description, observations and conclusions from the photos</button>' : ''}
      ${bt('description', 'Building description', 1)}${bt('observations', 'Observations', 1)}${bt('conclusions', 'Conclusions', 1)}
      <label class="f" style="margin-top:12px"><input type="checkbox" id="numLock" ${b.numLock ? 'checked' : ''}> Lock photo numbers (after the report is issued)</label><p class="muted" style="margin-top:2px">${b.numLock ? 'Locked: existing photos keep their numbers. Photos added later go on the end.' : 'Off: photos are numbered in level order and renumber as photos are added.'}</p>
      <div class="row" style="margin-top:12px"><button class="btn pri grow" id="mkDoc">Word report</button><button class="btn pri grow" id="mkPdf">Photo plans PDF</button></div></div>` : '<div class="empty">Add a building first.</div>'}
    <div class="card"><h3>Polish the wording with Claude</h3><p class="muted">Export the wording file for this building and give it (with the Word draft) to Claude in your Dilapp project. Claude returns the same file with polished, single-voice text. Import it here and regenerate the report.</p>
      <div class="row"><button class="btn grow" id="wx">Export wording file</button><button class="btn grow" id="wi">Import polished wording</button></div></div>
    <div class="card"><h3>Files</h3><p class="muted">Last full backup: ${P.lastBackup ? new Date(P.lastBackup).toLocaleString('en-AU', { dateStyle: 'medium', timeStyle: 'short' }) : 'never'}</p><div class="row"><button class="btn grow" id="bk">Full backup of this job</button></div>
      <button class="btn red sm" style="margin-top:10px" id="delJob">Delete this job from this phone</button></div></div>`;
  $$('[data-wx]', main).forEach(bt => bt.onclick = async () => {
    const i = $('[data-pf=weather]', main); i.value = weatherToggle(i.value, bt.dataset.wx); P.weather = i.value; await save('projects', P);
    $$('[data-wx]', main).forEach(x => x.classList.toggle('pri', weatherHas(i.value, x.dataset.wx)));
  });
  $$('[data-pf]', main).forEach(i => i.onchange = async () => {
    P[i.dataset.pf] = i.value;
    if (i.dataset.pf === 'author') {
      const t = Staff.title(i.value), q = Staff.quals(i.value);
      if (t) { P.authorTitle = t; const ti = $('[data-pf=authorTitle]', main); if (ti) ti.value = t; }
      if (Staff.find(i.value)) { P.authorQuals = q; const qi = $('[data-pf=authorQuals]', main); if (qi) qi.value = q; }
    }
    await save('projects', P); if (i.dataset.pf === 'name') setHeader(P.name);
  });
  if (b) {
    $('#rb').onchange = e => { S.repB = e.target.value; render(); };
    $$('[data-bf]', main).forEach(i => i.onchange = async () => { b[i.dataset.bf] = i.value; await save('buildings', b); });
    const dr = $('#draft'); if (dr) dr.onclick = async () => {
      const lv = repLevels(b.id), ps = repPhotos(b.id).sort((x, y) => x.num - y.num);
      if (!ps.length) return toast('No photos yet');
      if ((b.observations || b.conclusions) && !(await ask('Replace the text already in these boxes?', 'Replace'))) return;
      busy('Drafting report text');
      try { const o = await Wording.draftSections(b, P, lv, ps); Object.assign(b, o); await save('buildings', b); done(); render(); toast('Drafted. Please review before issuing.'); }
      catch (e) { done(); toast('Could not draft: ' + e.message); }
    };
    $('#numLock').onchange = async e => {
      if (e.target.checked) { b.numLock = true; await save('buildings', b); number(); await freezeLocked(); toast('Photo numbers locked for ' + b.name); }
      else {
        if (!(await ask('Unlock photo numbers? All photos in this building will be renumbered in level order.', 'Unlock'))) { e.target.checked = true; return; }
        b.numLock = false; await save('buildings', b); for (const p of j.photos.filter(p => p.buildingId === b.id && p.lockedNum)) { delete p.lockedNum; await save('photos', p); } number();
      }
      render();
    };
    $('#mkDoc').onclick = async () => {
      if (!(await exportCheck(b, 'Word report'))) return;
      // every box in the schedule of photographs should be filled: flag photos missing a rating, description or element
      const miss = repPhotos(b.id).filter(p => (!p.condition || !String(p.description || '').trim() || !p.element)).sort((x, y) => x.num - y.num);
      if (miss.length && !(await ask(`${miss.length} photo${miss.length > 1 ? 's are' : ' is'} missing a condition rating, description or element (photo ${miss.slice(0, 12).map(p => p.num).join(', ')}${miss.length > 12 ? '…' : ''}). Those boxes will show "Not rated", "No description recorded." or "General". Make the report anyway?`, 'Make report'))) return;
      await freezeLocked();
      busy('Building Word report');
      try { const blob = await Docx.build(j, b, { progress: busy, perRow: +P.perRow || 2 }); done(); shareFile(blob, shortName(P, bShort(b), `${repAbbr(P.reportType)} Rev ${P.rev || 'A'}.docx`)); }
      catch (e) { done(); console.error(e); toast('Report failed: ' + e.message, 5000); }
    };
    $('#mkPdf').onclick = async () => {
      await freezeLocked();
      const sheets = repLevels(b.id).flatMap(l => levelSheets(l, j.photos.filter(p => p.levelId === l.id && p.include !== false)).map(x => ({ building: b, ...x }))).filter(x => x.photos.length);
      if (!sheets.length) return toast('No levels with a plan and photos yet');
      if (!(await pdfScales(b, sheets))) return;
      busy('Building photo plans');
      try { const bytes = await Maps.buildPdf(j, sheets, { title: b.name, date: new Date(P.reportDate || Date.now()).toLocaleDateString('en-AU') }); done(); shareFile(new Blob([bytes], { type: 'application/pdf' }), shortName(P, bShort(b), `Plans Rev ${P.rev || 'A'}.pdf`)); }
      catch (e) { done(); console.error(e); toast('PDF failed: ' + e.message, 5000); }
    };
  }
  $('#bk').onclick = () => exportJob('backup');
  $('#wx').onclick = async () => { if (b && await exportCheck(b, 'wording file')) exportWording(b); };
  $('#wi').onclick = () => importWording(); // not the click event: importWording(file) would treat it as the file
  $('#delJob').onclick = async () => {
    const n = J().photos.length;
    if (!(await ask(`Delete "${P.name}" and its ${n} photo${n === 1 ? '' : 's'} from this phone? This cannot be undone. Only do this once your photos have been sent to the job lead (or you are the lead and have saved a full backup and the reports).`, 'Delete', true))) return;
    busy('Deleting job');
    for (const st of ['photos', 'levels', 'plans', 'sources', 'buildings']) for (const r of await DB.byProject(st, S.pid)) await DB.del(st, r.id);
    await DB.del('projects', S.pid); S.pid = null; S.job = null; LS.set('pp_project', ''); done(); render();
    try { const u = await DB.usage(); toast(u && u.usage != null ? `Job deleted. App now uses about ${Math.round(u.usage / 1048576)} MB.` : 'Job deleted.'); } catch (e) { toast('Job deleted.'); }
  };
}


/* weather words <-> "Overcast and windy" */
function weatherParts(v) { return String(v || '').split(/\s*,\s*|\s+and\s+/i).map(x => x.trim()).filter(Boolean); }
function weatherHas(v, w) { return weatherParts(v).some(x => x.toLowerCase() === w.toLowerCase()); }
function weatherToggle(v, w) {
  let ps = weatherParts(v); ps = weatherHas(v, w) ? ps.filter(x => x.toLowerCase() !== w.toLowerCase()) : [...ps, w];
  ps = ps.map((x, i) => i ? (Report.WEATHER.some(k => k.toLowerCase() === x.toLowerCase()) ? x.toLowerCase() : x) : Report.cap(x));
  return ps.length < 2 ? ps.join('') : ps.slice(0, -1).join(', ') + ' and ' + ps[ps.length - 1];
}
/* ---------- wording round trip (polish outside the app, then re-import) ---------- */
function exportWording(b) {
  const j = J(), P = j.project;
  const T = Report.tokens(P, b, repLevels(b.id), repPhotos(b.id));
  const data = {
    app: 'pp-dilapp-wording', version: 1, projectId: P.id, buildingId: b.id, building: b.name, address: b.address || P.address || '', client: P.client || '', site: P.site || '',
    inspectionDate: P.inspectionDate || '', reportType: P.reportType || '', exportedAt: now(),
    instructions: 'Concise, factual, third-person Australian engineering language in one consistent voice. Less is more: cover the key points only and never repeat what the schedule of photographs already records. Keep facts, photo numbers and ids unchanged. Photo "condition" may be set or corrected to one of Good, Reasonable, Minor defect, Moderate defect, Major defect or NA (general views that are not rated) where the photo and dictation support it, and "element" may be corrected (up to 3 elements, separated by commas, e.g. "Wall, Column"); both are imported back into the app. Photo "description" (schedule of photographs): one or two brief sentences giving the element, location and defect with its extent (e.g. crack width and length). Photo "caption" (under the photo): a concise subject label of about 3 to 8 words, e.g. "Ceiling crack, Bedroom 1"; never the condition rating, direction of view or level, which already print under each photo. Building description: two or three short sentences from building_facts and what the photos in the Word draft show (form, storeys, main construction, setting); no address repeat, no photo-by-photo detail. Observations: brief, a short overall summary then at most a sentence or two per area on the main defect types and any notable items, with photo numbers in brackets; do not list every photo. Conclusions: brief and specific to what was found (main defect types, typical crack widths, any moderate or major items), then the point-in-time record and monitoring statement. Refer to a building named like "2 Storey Residential House" as "the 2 Storey Residential House". Return this same JSON structure.',
    building_facts: { storeys: b.storeys || '', age: b.age || '', construction: b.construction || '', weather: P.weather || '' },
    sections: {
      intro: Report.fill(b.intro || P.intro || Report.DEFAULTS.intro, T), description: b.description || Report.fill(Report.DEFAULTS.description, T),
      observations: b.observations || Report.autoObservations(b, repLevels(b.id), repPhotos(b.id).sort((x, y) => x.num - y.num)),
      conclusions: b.conclusions || Report.fill(Report.DEFAULTS.conclusions, T)
    },
    photos: (() => { const off = new Set(j.levels.filter(l => l.noReport).map(l => l.id)); return j.photos.filter(p => p.buildingId === b.id && !off.has(p.levelId)); })().sort((x, y) => x.num - y.num).map(p => ({ id: p.id, photo: p.num, level: (lById(p.levelId) || {}).name, element: p.element || '', condition: p.condition || '', include: p.include !== false, inspector: p.inspector || '', as_dictated: p.raw || p.description || '', description: p.description || '', caption: p.caption || '' }))
  };
  shareFile(new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' }), shortName(J().project, bShort(b), `wording ${todayISO().slice(2).replace(/-/g, '')}.json`), '<p class="muted">Upload this to Claude in your project with "polish the wording", then import the file Claude gives back.</p>');
}
async function importWording(file) {
  const f = file || await pickFile('.json,application/json,text/plain'); if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (d.app !== 'pp-dilapp-wording') throw new Error('Not a Dilapp wording file');
    if (d.projectId !== S.pid) { const p = await DB.get('projects', d.projectId); if (!p) throw new Error('That job is not on this phone'); await openProject(d.projectId); }
    const b = bById(d.buildingId); if (!b) throw new Error('Building not found in this job');
    const sec = d.sections || {};
    for (const k of ['intro', 'description', 'observations', 'conclusions']) if (typeof sec[k] === 'string' && sec[k].trim()) b[k] = sec[k].trim();
    await save('buildings', b);
    let n = 0, nc = 0, ne = 0;
    // condition ratings and elements come back too (only recognised ratings; a blank value leaves the photo as it is)
    const cond = c => { const k = String(c || '').trim().split(/\s+/)[0].toLowerCase(); return { good: 'Good', reasonable: 'Reasonable', minor: 'Minor defect', moderate: 'Moderate defect', major: 'Major defect', significant: 'Major defect', na: 'NA', 'n/a': 'NA', not: 'NA' }[k] || null; };
    for (const x of d.photos || []) {
      const p = J().photos.find(q => q.id === x.id); if (!p) continue;
      let ch = false;
      const c = cond(x.condition); if (c && c !== p.condition) { p.condition = c; nc++; ch = true; }
      if (typeof x.element === 'string' && x.element.trim() && x.element.trim() !== (p.element || '')) { p.element = x.element.trim(); ne++; ch = true; }
      if (typeof x.description === 'string' && x.description.trim() && x.description.trim() !== p.description) { if (!p.raw) p.raw = p.description; p.description = x.description.trim(); ch = true; }
      if (typeof x.caption === 'string' && x.caption.trim() !== (p.caption || '')) { p.caption = x.caption.trim(); ch = true; }
      if (typeof x.include === 'boolean' && x.include !== (p.include !== false)) { p.include = x.include; ch = true; }
      if (ch) { await save('photos', p); n++; }
    }
    S.repB = b.id; toast(`Wording imported for ${b.name}: ${n} photo${n === 1 ? '' : 's'} updated (${nc} condition rating${nc === 1 ? '' : 's'} and ${ne} element${ne === 1 ? '' : 's'} changed) and the report sections`, 6000); render();
  } catch (e) { toast('Import failed: ' + e.message, 5000); }
}

/* ---------- safety checks ---------- */
async function readable(b) { if (!b) return false; try { await (b.slice ? b.slice(0, 16) : b).arrayBuffer(); return true; } catch (e) { return false; } }
async function healthCheck(j, buildingId) {
  const ph = j.photos.filter(p => !buildingId || p.buildingId === buildingId), bad = [];
  for (const p of ph) { if (!p.blob && p._img === 'bytes') continue; if ((!p.blob && p._img === 'none') || !(await readable(await photoBlob(p)))) bad.push(p); } // images kept as bytes cannot be lost
  const planIds = new Set(j.levels.filter(l => !buildingId || l.buildingId === buildingId).map(l => l.planId).filter(Boolean));
  const badPlans = []; for (const pl of j.plans.filter(p => planIds.has(p.id))) if (!(await readable(pl.raster))) badPlans.push(pl);
  return { count: ph.length, photos: bad.sort((x, y) => x.num - y.num), plans: badPlans };
}
const RESTORE_TIP = 'Send the latest Word draft or a Full backup to Claude in the Dilapp project to get them restored.';
// before a Word report or wording file: warn about no photos, or images this device cannot read
async function exportCheck(b, what) {
  const h = await healthCheck(J(), b.id);
  if (!h.count) return ask(`${b.name} has no photos on this device. Photos stay on the device that took them: to work on another device, make a Full backup on the phone and open it there. Make the ${what} anyway?`, 'Make it anyway');
  if (h.photos.length || h.plans.length) return ask(`This device can no longer read ${[h.photos.length && `${h.photos.length} photo${h.photos.length > 1 ? 's' : ''} (${h.photos.slice(0, 12).map(p => p.num).join(', ')}${h.photos.length > 12 ? '…' : ''})`, h.plans.length && `${h.plans.length} plan${h.plans.length > 1 ? 's' : ''}`].filter(Boolean).join(' and ')}. ${RESTORE_TIP} Make the ${what} anyway?`, 'Make it anyway');
  return true;
}
// when the app opens: flag unreadable photos or plans in the open job (once per job per session)
const CHECKED = new Set();
// rebuild a photo's small preview from its full image (old previews could be lost by iOS before v25)
async function fixThumb(p) {
  try { const full = await photoBlob(p); if (!full) return false; const th = await downscale(full, 360, 0.7); p.thumb = th.blob; await DB.put('photos', p); return true; } catch (e) { return false; }
}
window.ppFixThumb = async id => { const p = J() && J().photos.find(x => x.id === id); if (!p || p._fixing) return; p._fixing = true; if (await fixThumb(p)) render(); };
// previews that cannot be read are rebuilt, and full images still kept the old way are moved to the safe form
async function repairPreviews(j) {
  let n = 0;
  for (const p of j.photos) {
    if (p._img === 'blob') { try { const r = await DB.get('photos', p.id); if (r && await readable(r.blob)) { await DB.put('photos', r); p._img = 'bytes'; } } catch (e) {} }
    if (!(await readable(p.thumb)) && await fixThumb(p)) n++;
  }
  return n;
}
async function openCheck() {
  const j = J(); if (!j || CHECKED.has(S.pid)) return; CHECKED.add(S.pid);
  if (await repairPreviews(j)) render();
  const h = await healthCheck(j);
  if (h.photos.length || h.plans.length) await ask(`Check this job: this phone can no longer read ${[h.photos.length && `${h.photos.length} photo${h.photos.length > 1 ? 's' : ''} (${h.photos.slice(0, 12).map(p => p.num).join(', ')}${h.photos.length > 12 ? '…' : ''})`, h.plans.length && `${h.plans.length} plan${h.plans.length > 1 ? 's' : ''}`].filter(Boolean).join(' and ')}. They show as a blank or "?". ${RESTORE_TIP}`, 'OK');
}
// end of the site day: photos taken since the last Full backup
// end of the site day: a banner on Buildings and Report (never a pop-up over the camera or a photo)
function backupBanner() {
  const j = J(); if (!j) return '';
  const P = j.project, since = P.lastBackup || '', fresh = j.photos.filter(p => String(p.takenAt || p.updatedAt || '') > since);
  if (!fresh.length) return '';
  const newest = Math.max(...fresh.map(p => Date.parse(p.takenAt || p.updatedAt) || 0)), hr = new Date().getHours();
  if (!(hr >= 15 || Date.now() - newest > 2 * 3600e3)) return '';
  return `<div class="warnbox" style="margin:6px 8px;padding:8px 10px;font-size:13px">${fresh.length} photo${fresh.length > 1 ? 's' : ''} taken since the last Full backup. <button class="btn sm pri" data-bknow style="margin-left:6px">Back up now</button></div>`;
}
document.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-bknow]')) exportJob('backup'); });
async function safetyChecks() { try { await openCheck(); } catch (e) { console.error(e); } }

/* ---------- job files (team sharing, backup) ---------- */
// Read a stored blob; null if the phone can no longer find it (iOS "The object can not be found here.")
async function blobBytes(b) { if (!b) return null; try { return new Uint8Array(b.arrayBuffer ? await b.arrayBuffer() : await new Response(b).arrayBuffer()); } catch (e) { return null; } }
async function exportJob(kind) {
  const j = J(), P = j.project;
  if (kind === 'photos' && !me()) { toast('Add your name in Settings first, so only your photos are sent.', 4500); settingsSheet(); return; }
  busy('Packing file');
  try {
    const zip = new JSZip();
    const strip = (o, keys) => { const c = { ...o }; keys.forEach(k => delete c[k]); return c; };
    const lost = { plans: 0, sources: 0, photos: 0 };
    const add = async (path, b, kindLost) => { const u = await blobBytes(b); if (u) { zip.file(path, u); return true; } if (b && kindLost) lost[kindLost]++; return false; };
    const data = { app: 'pp-dilapp', version: 1, kind, exportedAt: now(), exportedBy: me(), device: DEVICE, project: P, buildings: [], levels: [], plans: [], sources: [], photos: [] };
    if (kind !== 'photos') {
      data.buildings = j.buildings; data.levels = j.levels;
      for (const p of j.plans) { busy('Packing plans'); await add(`plans/${p.id}.jpg`, p.raster, 'plans'); data.plans.push(strip(p, ['raster'])); }
      for (const s of await DB.byProject('sources', S.pid)) { if (await add(`sources/${s.id}.pdf`, s.blob, 'sources')) data.sources.push(strip(s, ['blob'])); }
    } else {
      data.buildings = j.buildings; data.levels = j.levels; // so ids resolve even if the lead renamed things
      const mine = j.photos.filter(p => !me() || !p.inspector || p.inspector === me());
      const ids = new Set(mine.map(p => photoPlanId(p)).filter(Boolean));
      for (const p of j.plans.filter(p => ids.has(p.id))) { await add(`plans/${p.id}.jpg`, p.raster, 'plans'); data.plans.push(strip(p, ['raster'])); }
    }
    let photos = j.photos;
    if (kind === 'setup') photos = [];
    if (kind === 'photos') photos = j.photos.filter(p => !me() || !p.inspector || p.inspector === me());
    let k = 0;
    for (const p of photos) { busy(`Packing photo ${++k} of ${photos.length}`); await add(`photos/${p.id}.jpg`, await photoBlob(p), 'photos'); await add(`thumbs/${p.id}.jpg`, p.thumb); data.photos.push(strip(p, ['blob', 'thumb', 'num', '_lazy', '_img'])); }
    zip.file('job.json', JSON.stringify(data));
    const blob = await zip.generateAsync({ type: 'blob', mimeType: 'application/zip', compression: 'STORE' }, m => busy(`Packing ${Math.round(m.percent)}%`));
    done();
    if (kind === 'backup') { P.lastBackup = now(); await save('projects', P); }
    const label = { setup: 'setup', photos: `photos ${(me() || 'me').split(/\s+/)[0]}`, backup: 'backup' }[kind];
    const name = shortName(P, P.projectNo ? '' : P.name, `${label} ${todayISO().slice(2).replace(/-/g, '')}.dilapp.zip`);
    let info = '';
    if (kind === 'photos') info = `<p>${photos.length} photos. Send to <b>${E(P.leadName || 'the job lead')}</b>${P.leadEmail ? ` <button class="btn sm" data-copy="${E(P.leadEmail)}">Copy ${E(P.leadEmail)}</button>` : ''}${P.folder ? `<br>or save into the job folder: <a href="${E(P.folder)}" target="_blank" rel="noopener">open folder</a>` : ''}</p>`;
    const lostTxt = [lost.photos && `${lost.photos} photo${lost.photos > 1 ? 's' : ''}`, lost.plans && `${lost.plans} plan image${lost.plans > 1 ? 's' : ''}`, lost.sources && `${lost.sources} original plan PDF${lost.sources > 1 ? 's' : ''}`].filter(Boolean).join(', ');
    if (lostTxt) info += `<p class="muted"><b>Note:</b> this phone could no longer read ${lostTxt}, so ${lost.photos + lost.plans + lost.sources > 1 ? 'they are' : 'it is'} not in the file. Everything else is.${lost.sources && !lost.photos && !lost.plans ? ' The plans themselves are fine; the original PDF is only needed to re-crop a plan.' : ''}</p>`;
    if (kind === 'setup') info += `<p class="muted">Send this to each person on the team. They open the app, tap <b>Import file</b> and choose it. Their levels are assigned in the file.</p>`;
    shareFile(blob, name, info);
  } catch (e) { done(); toast('Export failed: ' + e.message, 5000); }
}
async function importFile() {
  const f = await pickFile('.zip,application/zip,application/x-zip-compressed,.json,application/json');
  if (!f) return;
  if (/\.json$/i.test(f.name) || /json/.test(f.type)) return importWording(f);
  busy('Reading file');
  try {
    const zip = await JSZip.loadAsync(f);
    const jf = zip.file('job.json'); if (!jf) throw new Error('Not a Dilapp job file');
    const d = JSON.parse(await jf.async('string'));
    if (d.kind === 'repair') {
      let n = 0, i = 0;
      for (const x of d.photos || []) {
        busy(`Restoring photo ${++i} of ${d.photos.length}`);
        const p = await DB.get('photos', x.id), a = zip.file(`photos/${x.id}.jpg`); if (!p || !a) continue;
        const blob = new Blob([await a.async('uint8array')], { type: 'image/jpeg' });
        const th = await downscale(blob, 360, 0.7); const im = await loadImg(blob);
        p.blob = blob; p.thumb = th.blob; p.w = im.naturalWidth; p.h = im.naturalHeight; delete p.lostImage;
        await DB.put('photos', p); n++;
      }
      done(); toast(`${n} photo image${n === 1 ? '' : 's'} restored`, 4000); await openProject(d.projectId || S.pid); return;
    }
    const pid = d.project.id;
    const newer = async (store, rec) => { const ex = await DB.get(store, rec.id); return !ex || String(rec.updatedAt || '') >= String(ex.updatedAt || ''); };
    // a job setup or backup is the lead's master copy: its project, buildings, levels and plans replace this phone's copy
    const master = d.kind !== 'photos';
    if (master && await DB.get('projects', pid)) {
      const who = d.exportedBy && d.exportedBy !== me() ? `${d.exportedBy}'s` : 'a';
      done();
      if (!(await ask(`This is ${who} ${d.kind === 'setup' ? 'job setup' : 'Full backup'} file, not a photos file. It replaces this phone's job details, buildings, levels and plans with the ones in the file (photos are merged, none are removed). Use it?`, 'Replace and merge'))) return;
      busy('Reading file');
    }
    { const ex = await DB.get('projects', pid); if (!ex || (master && (d.kind === 'setup' || await newer('projects', d.project)))) await DB.put('projects', master ? d.project : ex || d.project); }
    for (const st of ['buildings', 'levels']) for (const r of d[st] || []) {
      const ex = await DB.get(st, r.id);
      if (!ex) { await DB.put(st, r); continue; }
      if (master) { if (st === 'levels' && ex.compassOffset && !r.compassOffset) r.compassOffset = ex.compassOffset; if (st === 'levels' && !r.planId && ex.planId) r.planId = ex.planId; await DB.put(st, r); }
      else if (st === 'levels' && !ex.planId && r.planId) { ex.planId = r.planId; await DB.put(st, ex); }
    }
    const sentLv = new Map((d.levels || []).map(l => [l.id, l]));
    if (!master) for (const p of d.photos || []) if (!p.planId && sentLv.get(p.levelId)) p.planId = sentLv.get(p.levelId).planId || null;
    for (const p of d.plans || []) if (master ? true : !(await DB.get('plans', p.id))) { const fz = zip.file(`plans/${p.id}.jpg`); if (fz) p.raster = new Blob([await fz.async('uint8array')], { type: 'image/jpeg' }); await DB.put('plans', p); }
    for (const s of d.sources || []) { const fz = zip.file(`sources/${s.id}.pdf`); if (fz) { s.blob = new Blob([await fz.async('uint8array')], { type: 'application/pdf' }); await DB.put('sources', s); } }
    let np = 0, nAdd = 0, nUpd = 0, nSame = 0, i = 0;
    for (const p of d.photos || []) {
      busy(`Importing photo ${++i} of ${d.photos.length}`);
      if (!(await newer('photos', p))) { nSame++; continue; }
      const ex = await DB.get('photos', p.id);
      if (ex && ex.lockedNum && !p.lockedNum) p.lockedNum = ex.lockedNum;
      const a = zip.file(`photos/${p.id}.jpg`), t = zip.file(`thumbs/${p.id}.jpg`);
      if (a) p.blob = new Blob([await a.async('uint8array')], { type: 'image/jpeg' });
      else if (ex && ex.blob) { p.blob = ex.blob; p.w = ex.w; p.h = ex.h; } // the file has no image for it: keep ours
      if (t) p.thumb = new Blob([await t.async('uint8array')], { type: 'image/jpeg' });
      else if (ex && ex.thumb) p.thumb = ex.thumb;
      if (ex && JSON.stringify({ ...ex, blob: 0, thumb: 0, updatedAt: 0, num: 0 }) === JSON.stringify({ ...p, blob: 0, thumb: 0, updatedAt: 0, num: 0 }) && !a) { nSame++; continue; }
      await DB.put('photos', p); np++; if (ex) nUpd++; else nAdd++;
    }
    done(); DB.persist();
    const from = d.kind === 'photos' ? ` from ${d.exportedBy || 'a team member'}` : '';
    const summary = `${d.kind === 'photos' ? 'Photos merged' : 'Job loaded'}${from}: ${nAdd} new photo${nAdd === 1 ? '' : 's'} added, ${nUpd} updated, ${nSame} already up to date. Nothing was removed.`;
    await openProject(pid); ask(summary, 'OK');
  } catch (e) { done(); toast('Import failed: ' + e.message, 5000); console.error(e); }
}

/* ---------- start ---------- */
(async () => {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    const had = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(r => r.update()).catch(() => {});
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (had && !reloaded && !REC) { reloaded = true; location.reload(); } });
  }
  try { Staff.refreshList(); } catch (e) {}
  if (!LS.get('pp_bytes_v25')) {
    try { const m = await DB.migrateBlobs(); LS.set('pp_bytes_v25', '1'); if (m.lost) setTimeout(() => toast(`${m.lost} stored image${m.lost > 1 ? 's' : ''} could not be read by this phone. See the note in the Dilapp project about restoring them.`, 7000), 1500); } catch (e) { console.error(e); }
  }
  try { if (S.pid) await loadJob(S.pid); } catch (e) { console.error(e); }
  if (S.pid && !S.job) S.pid = null;
  render(); setTimeout(safetyChecks, 1200);
})();
window.PPApp = { S, loadJob, render, exportJob };
}
