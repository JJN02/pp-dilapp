/* Plan rasters, photo markers, and the editable PDF photo map export. */
const RED = '#D62828', BLUE = '#005DAA';
const Maps = {
  rasterCache: new Map(),
  async raster(plan) {
    if (!plan || !plan.raster) return null;
    const key = plan.id + ':' + (plan.rv || 0);
    if (this.rasterCache.has(key)) return this.rasterCache.get(key);
    const bmp = await blobToImage(plan.raster);
    this.rasterCache.set(key, bmp);
    return bmp;
  },
  norm(d) { d = d % 360; return d < 0 ? d + 360 : d; },
  // plan.north: screen angle (deg clockwise from "up" on the plan) that true north points to
  screenFromBearing(plan, b) { return this.norm((plan.north || 0) + b); },
  bearingFromScreen(plan, s) { return this.norm(s - (plan.north || 0)); },
  compassName(b) { return ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(this.norm(b) / 45) % 8]; },
  mPerPx(plan) { return plan && plan.scale && plan.scale.mPerPx ? plan.scale.mPerPx : null; },

  // ----- SVG markers for the live viewer (screen space) -----
  drawMarkersSVG(svg, v, photos, opts = {}) {
    const z = Math.max(0.6, Math.min(1.4, Math.sqrt(v.s * Math.max(v.W, v.H) / 1500)));
    const r = 11 * z, L = 22 * z;
    for (const p of photos) {
      if (p.u == null) continue;
      const sel = opts.selectedId === p.id;
      this._svgMarker(svg, v, p.u, p.v, p.dir, String(p.num), r, L, sel ? '#1f8a4c' : RED, opts.dim && !sel ? 0.55 : 1);
    }
  },
  _svgMarker(svg, v, u, w, dir, label, r, L, col, op) {
    const [x, y] = v.toS(u, w);
    const g = svgEl(svg, 'g', { opacity: op });
    if (dir != null) {
      const a = dir * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
      const x1 = x + dx * r, y1 = y + dy * r, x2 = x + dx * (r + L), y2 = y + dy * (r + L);
      svgEl(g, 'line', { x1, y1, x2, y2, stroke: col, 'stroke-width': 3, 'stroke-linecap': 'round' });
      const hx = -dy, hy = dx, h = 9 * (r / 11);
      svgEl(g, 'path', { d: `M${x2 + dx * 2},${y2 + dy * 2} L${x2 - dx * h + hx * h * 0.6},${y2 - dy * h + hy * h * 0.6} L${x2 - dx * h - hx * h * 0.6},${y2 - dy * h - hy * h * 0.6}Z`, fill: col });
    }
    svgEl(g, 'circle', { cx: x, cy: y, r, fill: '#fff', stroke: col, 'stroke-width': 2.5 });
    svgEl(g, 'text', { x, y: y + r * 0.38, 'text-anchor': 'middle', 'font-size': r * (label.length > 2 ? 0.85 : 1.05), 'font-weight': 700, fill: col, 'font-family': 'Arial,sans-serif' }, label);
  },

  // ----- canvas render (used for the Word report figures and previews) -----
  // which plan a photo was placed on (older photos: the level's plan)
  photoPlanId(p, l) { return p.planId || (l || {}).planId; },
  // one map sheet per plan used on a level: normally one, two if two people set different plans for the same level
  levelSheets(job, l, photos) {
    const groups = new Map();
    for (const p of photos) { const pid = this.photoPlanId(p, l); if (!pid) continue; if (!groups.has(pid)) groups.set(pid, []); groups.get(pid).push(p); }
    const ids = [...groups.keys()].sort((a, b) => (a === l.planId ? -1 : b === l.planId ? 1 : 0));
    return ids.map((id, i) => ({ plan: job.plans.find(x => x.id === id), photos: groups.get(id), level: ids.length > 1 ? { ...l, name: `${l.name} (plan ${i + 1})` } : l })).filter(x => x.plan);
  },
  async renderCanvas(plan, photos, opts = {}) {
    const img = await this.raster(plan);
    const maxW = opts.maxW || 2200;
    const k = Math.min(1, maxW / plan.w, maxW / plan.h);
    const W = Math.round(plan.w * k), H = Math.round(plan.h * k);
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    if (img) { ctx.globalAlpha = opts.fade ?? 0.85; ctx.drawImage(img, 0, 0, W, H); ctx.globalAlpha = 1; }
    const D = Math.max(W, H), r = D * 0.011, L = r * 2;
    for (const p of photos) {
      if (p.u == null) continue;
      this._ctxMarker(ctx, p.u * W, p.v * H, p.dir, String(p.num), r, L);
    }
    this._ctxNorth(ctx, W - D * 0.05, D * 0.055, D * 0.03, plan.north || 0);
    const mpp = this.mPerPx(plan);
    if (mpp) this._ctxScale(ctx, D * 0.025, H - D * 0.03, mpp / k, D * 0.2, D);
    return c;
  },
  _ctxMarker(ctx, x, y, dir, label, r, L) {
    ctx.save();
    if (dir != null) {
      const a = dir * Math.PI / 180, dx = Math.sin(a), dy = -Math.cos(a);
      const x2 = x + dx * (r + L), y2 = y + dy * (r + L);
      ctx.strokeStyle = RED; ctx.lineWidth = r * 0.28; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(x + dx * r, y + dy * r); ctx.lineTo(x2 - dx * r * 0.4, y2 - dy * r * 0.4); ctx.stroke();
      const hx = -dy, hy = dx, h = r * 0.95;
      ctx.fillStyle = RED; ctx.beginPath();
      ctx.moveTo(x2 + dx * r * 0.2, y2 + dy * r * 0.2);
      ctx.lineTo(x2 - dx * h + hx * h * 0.6, y2 - dy * h + hy * h * 0.6);
      ctx.lineTo(x2 - dx * h - hx * h * 0.6, y2 - dy * h - hy * h * 0.6); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#fff'; ctx.strokeStyle = RED; ctx.lineWidth = r * 0.22;
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = RED; ctx.font = `bold ${r * (label.length > 2 ? 0.85 : 1.05)}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, x, y + r * 0.05);
    ctx.restore();
  },
  _ctxNorth(ctx, x, y, R, north) {
    ctx.save(); ctx.translate(x, y);
    ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.beginPath(); ctx.arc(0, 0, R * 1.25, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#333'; ctx.lineWidth = R * 0.06; ctx.stroke();
    ctx.rotate(north * Math.PI / 180);
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(R * 0.35, R * 0.6); ctx.lineTo(0, R * 0.3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#222'; ctx.beginPath(); ctx.moveTo(0, -R); ctx.lineTo(-R * 0.35, R * 0.6); ctx.lineTo(0, R * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.rotate(-north * Math.PI / 180);
    ctx.fillStyle = '#222'; ctx.font = `bold ${R * 0.55}px Arial`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const a = north * Math.PI / 180; ctx.fillText('N', Math.sin(a) * R * 1.0 * 0 + 0, 0);
    ctx.restore();
  },
  niceLen(target) { const c = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500]; let best = c[0]; for (const x of c) if (x <= target) best = x; return best; },
  _ctxScale(ctx, x, y, mPerPx, maxLenPx, D) {
    const Lm = this.niceLen(maxLenPx * mPerPx), Lp = Lm / mPerPx, h = D * 0.008;
    ctx.save(); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.fillRect(x - h, y - h * 3.5, Lp + h * 2 + D * 0.04, h * 5.5);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = i % 2 ? '#fff' : '#222'; ctx.fillRect(x + i * Lp / 4, y - h / 2, Lp / 4, h); }
    ctx.strokeStyle = '#222'; ctx.lineWidth = 1; ctx.strokeRect(x, y - h / 2, Lp, h);
    ctx.fillStyle = '#222'; ctx.font = `${h * 1.6}px Arial`; ctx.textBaseline = 'bottom';
    ctx.fillText('0', x - h * 0.4, y - h); ctx.fillText(Lm + ' m', x + Lp - h, y - h);
    ctx.restore();
  },

  // ----- print scale on the A3 sheet -----
  SCALES: [20, 25, 50, 75, 100, 150, 200, 250, 300, 400, 500, 750, 1000, 1250, 1500, 2000, 2500, 5000],
  FRAME: { w: 1155 - 62, h: 805 - 142 }, // drawing frame inside the A3 title block, in points
  ptPerPx(plan, N) { const m = this.mPerPx(plan); return m ? m * 1000 / N / 0.352778 : null; },
  // the largest standard scale (smallest N) at which the plan fits the frame
  fitScale(plan) {
    const m = this.mPerPx(plan); if (!m) return null;
    for (const N of this.SCALES) { const k = this.ptPerPx(plan, N); if (plan.w * k <= this.FRAME.w * 1.005 && plan.h * k <= this.FRAME.h * 1.005) return N; }
    return this.SCALES[this.SCALES.length - 1];
  },
  fits(plan, N) { const k = this.ptPerPx(plan, N); return !k || (plan.w * k <= this.FRAME.w * 1.005 && plan.h * k <= this.FRAME.h * 1.005); },
  // one scale for the whole set: the largest standard scale every scaled plan fits at
  commonScale(plans) { const f = plans.map(p => this.fitScale(p)).filter(Boolean); return f.length ? Math.max(...f) : null; },

  // print scale for each sheet from the building's set scale and any per-plan override
  applyScales(b, sheets) {
    const common = this.commonScale(sheets.map(x => x.plan).filter(p => this.mPerPx(p)));
    const N = b.pdfScale === 'fit' ? null : (b.pdfScale && b.pdfScale !== 'auto' ? +b.pdfScale : common);
    sheets.forEach(x => { x.scaleN = this.mPerPx(x.plan) ? (x.plan.pdfScale || N || null) : null; });
    return sheets;
  },
  // render each page of a PDF to a JPEG (for the A3 sheets in the Word report). 250 dpi keeps an A3 page
  // (about 4100 x 2900 px) under the iPhone canvas limit.
  async pdfToJpegs(bytes, dpi = 250, progress) {
    const pdf = await pdfjsLib.getDocument({ data: new Uint8Array(bytes) }).promise;
    const out = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      progress && progress(`Rendering A3 plan ${i} of ${pdf.numPages}`);
      const page = await pdf.getPage(i), vp = page.getViewport({ scale: dpi / 72 });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp }).promise;
      const blob = await canvasBlob(c, 'image/jpeg', 0.9);
      out.push({ bytes: new Uint8Array(await blob.arrayBuffer()), w: c.width, h: c.height });
      c.width = c.height = 0; page.cleanup();
    }
    await pdf.destroy();
    return out;
  },

  // ----- editable PDF (A3 landscape) on the Projex Partners A3 title block, one sheet per level -----
  async buildPdf(job, sheets, meta = {}) {
    // sheets: [{building, level, plan, photos, scaleN?}] (scaleN: print at 1:scaleN; none = fit to the sheet)
    const { PDFDocument, StandardFonts, rgb, PDFName, PDFHexString, PDFNumber } = PDFLib;
    const doc = await PDFDocument.create();
    const P = job.project;
    doc.setTitle(`${meta.title || P.name} - Photo location plans`); doc.setAuthor('Projex Partners'); doc.setCreator('PP Dilapp');
    const font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold);
    this._fonts = { Helv: font, HeBo: bold };
    let tbPage = null;
    try { const tbDoc = await PDFDocument.load(await (await fetch('titleblock-a3.pdf')).arrayBuffer()); [tbPage] = await doc.embedPages([tbDoc.getPage(0)]); } catch (e) { console.warn('title block missing', e); }
    const srcDocs = new Map();
    const PW = 1191, PH = 842;
    const FX0 = 62, FX1 = 1155, FY0 = 142, FY1 = 805; // drawing frame inside the title block border
    const ctx = doc.context;
    const date = meta.date || new Date().toLocaleDateString('en-AU');
    const ini = s => (window.Staff && Staff.initials(s)) || String(s || '').split(/\s+/).filter(Boolean).map(x => x[0].toUpperCase()).join('');
    // each level sheet is followed by its detail sheets (close-ups of boxed areas, at a larger scale)
    const all = [];
    for (const sh of sheets) {
      const main = { ...sh, dets: [] }; all.push(main);
      ((sh.level && sh.level.details) || []).filter(d => d.planId === sh.plan.id).forEach((d, i) => {
        const ph = sh.photos.filter(p => p.u != null && p.u >= d.u0 && p.u <= d.u1 && p.v >= d.v0 && p.v <= d.v1);
        if (!ph.length) return;
        const ds = { ...sh, photos: ph, detail: d, detailNo: i + 1, level: { ...sh.level, name: `${sh.level.name} - Detail ${i + 1}` } };
        main.dets.push(ds); all.push(ds);
      });
    }
    all.forEach((x, i) => { x.no = i + 1; });
    let sheetNo = 0;
    for (const sh of all) {
      sheetNo++;
      const { plan, photos, building, level } = sh;
      const dt = sh.detail;
      const page = doc.addPage([PW, PH]);
      if (tbPage) page.drawPage(tbPage, { x: 0, y: 0, width: PW, height: PH });
      const aw = FX1 - FX0, ah = FY1 - FY0;
      let N = sh.scaleN && this.mPerPx(plan) ? sh.scaleN : null, k, w, h, px, py, over, clip;
      if (dt) {
        // detail: the largest standard scale at which the boxed area fits the frame (no closer than 1:20)
        const cw = (dt.u1 - dt.u0) * plan.w, ch = (dt.v1 - dt.v0) * plan.h;
        N = null;
        if (this.mPerPx(plan)) for (const n of this.SCALES) { const kk = this.ptPerPx(plan, n); if (cw * kk <= aw * 0.96 && ch * kk <= ah * 0.96) { N = n; break; } }
        k = N ? this.ptPerPx(plan, N) : Math.min(aw * 0.96 / cw, ah * 0.96 / ch);
        w = plan.w * k; h = plan.h * k;
        px = FX0 + (aw - cw * k) / 2 - dt.u0 * w; py = FY0 + (ah - ch * k) / 2 - (1 - dt.v1) * h;
        clip = [px + dt.u0 * w, py + (1 - dt.v1) * h, cw * k, ch * k]; over = true;
      } else {
        k = N ? this.ptPerPx(plan, N) : Math.min(aw / plan.w, ah / plan.h);
        w = plan.w * k; h = plan.h * k; px = FX0 + (aw - w) / 2; py = FY0 + (ah - h) / 2;
        over = w > aw + 1 || h > ah + 1; // larger than the frame at this scale: crop to the frame
        clip = [FX0, FY0, aw, ah];
      }
      if (over) page.pushOperators(PDFLib.pushGraphicsState(), PDFLib.rectangle(...clip), PDFLib.clip(), PDFLib.endPath());
      let drawn = false;
      if (plan.kind === 'pdf' && plan.sourceId && plan.view) {
        try {
          let sd = srcDocs.get(plan.sourceId);
          if (!sd) { const src = await DB.get('sources', plan.sourceId); sd = await PDFDocument.load(await src.blob.arrayBuffer(), { ignoreEncryption: true }); srcDocs.set(plan.sourceId, sd); }
          const sp = sd.getPage(plan.pageIndex || 0);
          if (!sp.getRotation().angle && !plan.turn && !plan.tilt) {
            const [x0, y0, x1, y1] = plan.view, c = plan.crop || { u0: 0, v0: 0, u1: 1, v1: 1 };
            const bb = { left: x0 + c.u0 * (x1 - x0), right: x0 + c.u1 * (x1 - x0), top: y1 - c.v0 * (y1 - y0), bottom: y1 - c.v1 * (y1 - y0) };
            const [ep] = await doc.embedPages([sp], [bb]);
            page.drawPage(ep, { x: px, y: py, width: w, height: h, opacity: 0.75 });
            drawn = true;
          }
        } catch (e) { console.warn('vector embed failed, using raster', e); }
      }
      if (!drawn && plan.raster) {
        const bytes = new Uint8Array(await plan.raster.arrayBuffer());
        const im = plan.raster.type === 'image/png' ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
        page.drawImage(im, { x: px, y: py, width: w, height: h, opacity: 0.75 });
      }
      if (over) page.pushOperators(PDFLib.popGraphicsState());
      if (dt) page.drawRectangle({ x: clip[0], y: clip[1], width: clip[2], height: clip[3], borderColor: rgb(0, 0.365, 0.667), borderWidth: 1 });
      // detail boxes on the level sheet, with the sheet number of each close-up
      for (const ds of sh.dets || []) {
        const d = ds.detail, bx = px + d.u0 * w, by = py + (1 - d.v1) * h, bw = (d.u1 - d.u0) * w, bh = (d.v1 - d.v0) * h;
        page.drawRectangle({ x: bx, y: by, width: bw, height: bh, borderColor: rgb(0, 0.365, 0.667), borderWidth: 1.2, borderDashArray: [6, 3] });
        const t = `DETAIL ${ds.detailNo} - SEE PL-${String(ds.no).padStart(2, '0')}`, tw = bold.widthOfTextAtSize(t, 7);
        page.drawRectangle({ x: bx, y: by + bh, width: tw + 6, height: 10, color: rgb(1, 1, 1), opacity: 0.85 });
        page.drawText(t, { x: bx + 3, y: by + bh + 2.5, size: 7, font: bold, color: rgb(0, 0.365, 0.667) });
      }
      // north arrow (top right of frame) and scale bar (bottom left of frame)
      page.drawRectangle({ x: FX1 - 62, y: FY1 - 72, width: 58, height: 68, color: rgb(1, 1, 1), opacity: 0.85 });
      this._pdfNorth(page, FX1 - 33, FY1 - 42, 20, plan.north || 0, bold);
      const mpp = this.mPerPx(plan);
      let mPerPt = null, scaleTxt = 'NTS';
      if (mpp) {
        mPerPt = mpp / k;
        const ratio = mPerPt / 0.000352778; // paper mm per pt
        scaleTxt = N ? `1:${N} @ A3` : `1:${Math.round(ratio / 5) * 5} @ A3 (approx.)`;
        const Lm = this.niceLen(160 * mPerPt), Lp = Lm / mPerPt, sx = FX0 + 10, sy = FY0 + 12;
        page.drawRectangle({ x: sx - 6, y: sy - 14, width: Lp + 50, height: 36, color: rgb(1, 1, 1), opacity: 0.85 });
        for (let i = 0; i < 4; i++) page.drawRectangle({ x: sx + i * Lp / 4, y: sy, width: Lp / 4, height: 5, color: i % 2 ? rgb(1, 1, 1) : rgb(0.1, 0.1, 0.1), borderColor: rgb(0.1, 0.1, 0.1), borderWidth: 0.5 });
        page.drawText('0', { x: sx - 2, y: sy + 9, size: 7, font }); page.drawText(`${Lm} m`, { x: sx + Lp - 8, y: sy + 9, size: 7, font });
        page.drawText(N ? `Scale 1:${N} at A3` : 'Scale bar (calibrated on site plan)', { x: sx, y: sy - 10, size: 6.5, font, color: rgb(0.35, 0.35, 0.35) });
        const nf = ctx.obj({ Type: 'NumberFormat', U: PDFHexString.fromText('m'), C: PDFNumber.of(mPerPt), D: PDFNumber.of(1000), SS: PDFHexString.fromText('') });
        const af = ctx.obj({ Type: 'NumberFormat', U: PDFHexString.fromText('sq m'), C: PDFNumber.of(1), D: PDFNumber.of(100) });
        const measure = ctx.obj({ Type: 'Measure', Subtype: 'RL', R: PDFHexString.fromText(scaleTxt), X: [nf], D: [nf], A: [af] });
        const vp = ctx.obj({ Type: 'Viewport', BBox: [px, py, px + w, py + h], Name: PDFHexString.fromText('Plan'), Measure: measure });
        page.node.set(PDFName.of('VP'), ctx.obj([vp]));
      }
      // legend (bottom right of frame)
      const lx = FX1 - 170, ly = FY0 + 6;
      page.drawRectangle({ x: lx, y: ly, width: 166, height: 30, color: rgb(1, 1, 1), opacity: 0.85, borderColor: rgb(0.75, 0.75, 0.75), borderWidth: 0.5 });
      page.drawCircle({ x: lx + 12, y: ly + 15, size: 6, color: rgb(1, 1, 1), borderColor: rgb(0.84, 0.157, 0.157), borderWidth: 1.2 });
      page.drawText('1', { x: lx + 9.8, y: ly + 12, size: 7, font: bold, color: rgb(0.84, 0.157, 0.157) });
      page.drawLine({ start: { x: lx + 18, y: ly + 15 }, end: { x: lx + 34, y: ly + 15 }, thickness: 1.5, color: rgb(0.84, 0.157, 0.157) });
      page.drawSvgPath('M 0 0 L -6 -3.2 L -6 3.2 Z', { x: lx + 38, y: ly + 15, color: rgb(0.84, 0.157, 0.157) });
      page.drawText('Photo number, location and', { x: lx + 46, y: ly + 17, size: 7, font });
      page.drawText('direction of view', { x: lx + 46, y: ly + 8, size: 7, font });
      // editable title block fields (FreeText markups)
      // each field is shrunk to fit its box (width in points); long level names wrap to a second line
      const F = (x, y, t, size, b, maxW) => { if (!t) return; const r = this._fit(String(t), size, b, maxW); this._freeText(doc, page, x, y, r.text, r.size, b); };
      F(346, 104, P.client, 9, false, 258);
      F(346, 70, 'PHOTO LOCATION PLAN', 10.5, true, 258);
      { const lv = this._wrap(String(level.name || ''), 10, true, 258, 8); lv.lines.forEach((ln, i) => F(346, 55 - i * lv.size * 1.25, ln, lv.size, true, 258)); }
      F(621, 104, building.name, 9, true, 266);
      F(621, 92, building.address || P.address, 8.5, false, 266);
      F(621, 80, P.name, 8.5, false, 266);
      F(621, 68, P.reportType || 'Building Condition Report', 8.5, false, 266);
      F(903, 103, date, 9, false, 72);
      F(986, 103, ini(meta.design || P.author), 9, false, 72);
      F(1069, 103, ini(P.checked), 9, false, 86);
      F(903, 67, scaleTxt, 9, false, 72);
      F(986, 67, ini(P.author), 9, false, 72);
      F(1069, 67, P.projectNo || '', 9, false, 86);
      F(903, 37, P.approved || '', 8, false, 72);
      F(986, 30, `PL-${String(sheetNo).padStart(2, '0')}`, 16, false, 110);
      F(1121, 30, meta.rev || P.rev || 'A', 16, false, 36);
      F(60, 74, meta.rev || P.rev || 'A', 7, false, 20); F(84, 74, date, 7, false, 46); F(135, 74, meta.revDesc || 'ISSUED WITH CONDITION REPORT', 7, false, 150); F(292, 74, ini(P.author), 7, false, 22); F(318, 74, ini(P.approved), 7, false, 20);
      F(183, 19.5, new Date().toLocaleString('en-AU'), 5.5);
      // photo marker annotations
      const r = building.markerSize === 'normal' ? 7.5 : 5, Ln = r * 2.1;
      const pos = this._spread(photos.filter(p => p.u != null).map(p => ({ p, x: px + p.u * w, y: py + (1 - p.v) * h, rx: String(p.num).length > 2 ? r * 1.35 : r })), r, Ln);
      for (const m of pos) {
        const p = m.p, ax = m.x, ay = m.y, cx = m.lx, cy = m.ly, moved = m.moved;
        if (moved) { // leader line and dot from the exact spot to the moved number
          const L = Math.hypot(cx - ax, cy - ay) || 1, ex = cx - (cx - ax) / L * r, ey = cy - (cy - ay) / L * r;
          page.drawLine({ start: { x: ax, y: ay }, end: { x: ex, y: ey }, thickness: 0.6, color: rgb(0.84, 0.157, 0.157) });
          page.drawCircle({ x: ax, y: ay, size: 1.4, color: rgb(0.84, 0.157, 0.157) });
        }
        const desc = `Photo ${p.num}: ${p.description || ''}`.trim();
        const rx = m.rx; // three-digit numbers get a wider oval so they read clearly
        this._annot(doc, page, {
          Subtype: 'Circle', Rect: [cx - rx, cy - r, cx + rx, cy + r], C: [0.84, 0.157, 0.157], IC: [1, 1, 1],
          BS: { W: 1.4 }, Contents: desc, T: 'Projex Partners', Subj: 'Photo marker', NM: `pm-${p.id}-c`
        }, `q 1 1 1 rg 0.84 0.157 0.157 RG 1.4 w ${circlePath(rx, r, rx - 0.7, r - 0.7)} B Q`, [0, 0, 2 * rx, 2 * r]);
        const fs = r * (String(p.num).length > 2 ? 1.05 : 1.15), tw = bold.widthOfTextAtSize(String(p.num), fs);
        this._annot(doc, page, {
          Subtype: 'FreeText', Rect: [cx - rx, cy - r, cx + rx, cy + r], Contents: String(p.num), DA: `/HeBo ${fs.toFixed(2)} Tf 0.84 0.157 0.157 rg`, Q: 1,
          BS: { W: 0 }, T: 'Projex Partners', Subj: 'Photo number', NM: `pm-${p.id}-n`
        }, `BT /HeBo ${fs.toFixed(2)} Tf 0.84 0.157 0.157 rg ${(rx - tw / 2).toFixed(2)} ${(r - fs * 0.35).toFixed(2)} Td (${String(p.num)}) Tj ET`, [0, 0, 2 * rx, 2 * r], { Font: { HeBo: bold.ref } });
        if (p.dir != null) {
          const a = p.dir * Math.PI / 180, dx = Math.sin(a), dy = Math.cos(a); // pdf y is up
          const e = 1 / Math.hypot(dx / rx, dy / r); // distance from the centre to the edge of the oval along the arrow
          const x1 = moved ? ax : cx + dx * e, y1 = moved ? ay : cy + dy * e, x2 = moved ? ax + dx * (r + Ln) : cx + dx * (e + Ln), y2 = moved ? ay + dy * (r + Ln) : cy + dy * (e + Ln);
          const pad = 6, bx0 = Math.min(x1, x2) - pad, by0 = Math.min(y1, y2) - pad, bx1 = Math.max(x1, x2) + pad, by1 = Math.max(y1, y2) + pad;
          const hl = r * 0.95, hw = r * 0.5, hx = -dy, hy = dx;
          const L = (X, Y) => `${(X - bx0).toFixed(2)} ${(Y - by0).toFixed(2)}`;
          const ap = `q 0.84 0.157 0.157 RG 0.84 0.157 0.157 rg 1.6 w 1 J ${L(x1, y1)} m ${L(x2 - dx * hl * 0.6, y2 - dy * hl * 0.6)} l S ` +
            `${L(x2, y2)} m ${L(x2 - dx * hl + hx * hw, y2 - dy * hl + hy * hw)} l ${L(x2 - dx * hl - hx * hw, y2 - dy * hl - hy * hw)} l h f Q`;
          this._annot(doc, page, {
            Subtype: 'Line', Rect: [bx0, by0, bx1, by1], L: [x1, y1, x2, y2], LE: ['None', 'ClosedArrow'], C: [0.84, 0.157, 0.157], IC: [0.84, 0.157, 0.157],
            BS: { W: 1.6 }, Contents: `${desc} (looking ${this.compassName(this.bearingFromScreen(plan, p.dir))})`, T: 'Projex Partners', Subj: 'Photo direction', NM: `pm-${p.id}-a`
          }, ap, [0, 0, bx1 - bx0, by1 - by0]);
        }
      }
    }
    doc.catalog.set(PDFName.of('AcroForm'), ctx.obj({ Fields: [], DR: { Font: { Helv: font.ref, HeBo: bold.ref } }, DA: PDFLib.PDFString.of('/Helv 9 Tf 0 g') }));
    return await doc.save();
  },
  // move photo numbers apart where their circles would overlap each other or the direction arrows (positions in points, y up)
  _spread(ms, r, Ln) {
    const arr = ms.map(m => { const a = m.p.dir == null ? null : m.p.dir * Math.PI / 180; return a == null ? [] : [-0.45, 0, 0.35, 0.7, 1].map(f => [m.x + Math.sin(a) * (r + Ln * f), m.y + Math.cos(a) * (r + Ln * f), f < 0.3]); });
    ms.forEach(m => { m.lx = m.x; m.ly = m.y; });
    const gapOf = (a, b) => Math.max(a.rx || r, b.rx || r) + r + 1.2;
    for (let it = 0; it < 120; it++) {
      let hit = false;
      for (let i = 0; i < ms.length; i++) {
        const a = ms[i];
        for (let j = i + 1; j < ms.length; j++) {
          const b = ms[j], gap = gapOf(a, b); let dx = b.lx - a.lx, dy = b.ly - a.ly, d = Math.hypot(dx, dy);
          if (d >= gap) continue;
          hit = true; if (d < 0.01) { const t = (i * 2.4 + j) % 6.283; dx = Math.cos(t); dy = Math.sin(t); d = 1; }
          const push = (gap - d) / 2 + 0.05; a.lx -= dx / d * push; a.ly -= dy / d * push; b.lx += dx / d * push; b.ly += dy / d * push;
        }
        for (let j = 0; j < ms.length; j++) for (const [qx, qy, near] of arr[j]) {
          if (near && j === i) continue; // the start of its own arrow sits under its own circle
          let dx = a.lx - qx, dy = a.ly - qy, d = Math.hypot(dx, dy), need = (a.rx || r) + 1.5;
          if (d >= need) continue;
          hit = true; if (d < 0.01) { dx = 1; dy = 0; d = 1; }
          a.lx += dx / d * (need - d); a.ly += dy / d * (need - d);
        }
      }
      if (!hit) break;
    }
    ms.forEach(m => { m.moved = Math.hypot(m.lx - m.x, m.ly - m.y) > r * 0.35; if (!m.moved) { m.lx = m.x; m.ly = m.y; } });
    return ms;
  },
  _safe(t) { return String(t).replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\x20-\x7E]/g, '-'); },
  _w(t, size, b) { return (b ? this._fonts.HeBo : this._fonts.Helv).widthOfTextAtSize(this._safe(t), size); },
  // shrink to fit (down to 70%), then cut with an ellipsis
  _fit(text, size, b, maxW) {
    if (!maxW) return { text, size };
    let s = size; while (s > size * 0.7 && this._w(text, s, b) > maxW) s -= 0.25;
    let t = text; if (this._w(t, s, b) > maxW) { while (t.length > 1 && this._w(t + '...', s, b) > maxW) t = t.slice(0, -1); t = t.trimEnd() + '...'; }
    return { text: t, size: s };
  },
  // one line if it fits at the full size, otherwise two lines at up to minSize
  _wrap(text, size, b, maxW, minSize) {
    if (this._w(text, size, b) <= maxW) return { lines: [text], size };
    const words = text.split(/\s+/);
    for (let s = size; s >= minSize; s -= 0.5) {
      let l1 = ''; let i = 0;
      for (; i < words.length; i++) { const t = (l1 ? l1 + ' ' : '') + words[i]; if (this._w(t, s, b) > maxW) break; l1 = t; }
      const l2 = words.slice(i).join(' ');
      if (l1 && this._w(l2, s, b) <= maxW) return { lines: [l1, l2], size: s };
    }
    let l1 = ''; let i = 0;
    for (; i < words.length; i++) { const t = (l1 ? l1 + ' ' : '') + words[i]; if (this._w(t, minSize, b) > maxW) break; l1 = t; }
    return { lines: [l1 || text, words.slice(l1 ? i : words.length).join(' ')].filter(Boolean), size: minSize };
  },
  _freeText(doc, page, x, y, text, size, isBold) {
    const f = isBold ? this._fonts.HeBo : this._fonts.Helv, fn = isBold ? 'HeBo' : 'Helv';
    const safe = this._safe(text);
    const tw = f.widthOfTextAtSize(safe, size), pad = 2;
    const bw = tw + pad * 2 + 2, bh = size * 1.35 + pad;
    const rect = [x - pad, y - size * 0.3 - pad, x - pad + bw, y - size * 0.3 - pad + bh];
    const pdfStr = safe.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');
    this._annot(doc, page, {
      Subtype: 'FreeText', Rect: rect, Contents: text, DA: `/${fn} ${size} Tf 0 0 0 rg`, Q: 0, BS: { W: 0 },
      T: 'Projex Partners', Subj: 'Title block text', NM: 'tb-' + Math.random().toString(36).slice(2, 10)
    }, `BT /${fn} ${size} Tf 0 0 0 rg ${pad} ${(size * 0.3 + pad).toFixed(2)} Td (${pdfStr}) Tj ET`, [0, 0, bw, bh], { Font: { [fn]: f.ref } });
  },
  _annot(doc, page, d, apContent, bbox, resources) {
    const { PDFName, PDFHexString, PDFNumber } = PDFLib;
    const ctx = doc.context;
    const ap = ctx.stream(apContent, { Type: 'XObject', Subtype: 'Form', BBox: bbox, Resources: resources || {} });
    const apRef = ctx.register(ap);
    const dict = { Type: 'Annot', F: 4, P: page.ref, AP: { N: apRef }, M: PDFHexString.fromText(pdfDate()), CreationDate: PDFHexString.fromText(pdfDate()) };
    for (const k in d) {
      const v = d[k];
      if (k === 'Contents' || k === 'T' || k === 'Subj' || k === 'NM' || k === 'DA') dict[k] = PDFHexString.fromText(String(v));
      else if (k === 'LE') dict[k] = v.map(x => PDFName.of(x));
      else if (k === 'BS') dict[k] = ctx.obj({ Type: 'Border', W: v.W, S: PDFName.of('S') });
      else dict[k] = v;
    }
    if (d.DA) dict.DA = PDFLib.PDFString.of(d.DA);
    const ref = ctx.register(ctx.obj(dict));
    page.node.addAnnot(ref);
  },
  _pdfNorth(page, x, y, R, north, bold) {
    const { rgb, degrees } = PDFLib;
    page.drawCircle({ x, y, size: R, borderColor: rgb(0.2, 0.2, 0.2), borderWidth: 0.8, color: rgb(1, 1, 1) });
    const a = -north * Math.PI / 180; // pdf rotation counter-clockwise
    const rot = (px, py) => [x + px * Math.cos(a) - py * Math.sin(a), y + px * Math.sin(a) + py * Math.cos(a)];
    const tip = rot(0, R * 0.85), l = rot(-R * 0.32, -R * 0.55), rr = rot(R * 0.32, -R * 0.55), c = rot(0, -R * 0.25);
    const path = (pts) => 'M ' + pts.map(p => `${p[0] - x} ${-(p[1] - y)}`).join(' L ') + ' Z';
    page.drawSvgPath(path([tip, rr, c]), { x, y, color: rgb(0.1, 0.1, 0.1) });
    page.drawSvgPath(path([tip, l, c]), { x, y, color: rgb(1, 1, 1), borderColor: rgb(0.1, 0.1, 0.1), borderWidth: 0.6 });
    const n = rot(0, R * 1.32);
    page.drawText('N', { x: n[0] - 3.5, y: n[1] - 3.5, size: 9, font: bold });
  }
};
function circlePath(cx, cy, r, ry = r) {
  const k = 0.5523 * r, q = 0.5523 * ry;
  return `${cx + r} ${cy} m ${cx + r} ${cy + q} ${cx + k} ${cy + ry} ${cx} ${cy + ry} c ${cx - k} ${cy + ry} ${cx - r} ${cy + q} ${cx - r} ${cy} c ${cx - r} ${cy - q} ${cx - k} ${cy - ry} ${cx} ${cy - ry} c ${cx + k} ${cy - ry} ${cx + r} ${cy - q} ${cx + r} ${cy} c`;
}
function pdfDate() { const d = new Date(), p = n => String(n).padStart(2, '0'); return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; }
function clip(s, n) { s = String(s || ''); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
function fmtDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-').map(Number); if (!y) return iso; return new Date(y, m - 1, d).toLocaleDateString('en-AU', { day: 'numeric', month: 'long', year: 'numeric' }); }
async function blobToImage(blob) {
  if (window.createImageBitmap) { try { return await createImageBitmap(blob); } catch (e) {} }
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(blob); });
}
function canvasBlob(c, type = 'image/jpeg', q = 0.85) { return new Promise(r => c.toBlob(r, type, q)); }
