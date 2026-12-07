/* Pan / pinch-zoom plan viewer with an SVG overlay drawn in screen space. */
class Viewer {
  constructor(el, opts = {}) {
    this.el = el; this.o = opts;
    el.classList.add('viewer');
    el.innerHTML = '';
    this.cv = document.createElement('canvas'); this.cv.className = 'base';
    this.svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); this.svg.setAttribute('class', 'ov');
    el.append(this.cv, this.svg);
    if (opts.hint) { this.hintEl = document.createElement('div'); this.hintEl.className = 'hint'; this.hintEl.textContent = opts.hint; el.append(this.hintEl); }
    const zb = document.createElement('div'); zb.className = 'zoombtns';
    zb.innerHTML = '<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button><button type="button" aria-label="Fit" style="font-size:13px">Fit</button>';
    const [zi, zo, zf] = zb.querySelectorAll('button');
    zi.onclick = () => this.zoomAt(1.6); zo.onclick = () => this.zoomAt(1 / 1.6); zf.onclick = () => this.fit();
    el.append(zb);
    this.W = 1; this.H = 1; this.s = 1; this.tx = 0; this.ty = 0;
    this.ptrs = new Map(); this.mode = null;
    el.addEventListener('pointerdown', e => this.down(e));
    el.addEventListener('pointermove', e => this.move(e));
    el.addEventListener('pointerup', e => this.up(e));
    el.addEventListener('pointercancel', e => this.up(e, true));
    el.addEventListener('wheel', e => { e.preventDefault(); const r = el.getBoundingClientRect(); this.zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    this.ro = new ResizeObserver(() => { if (!this.fitted) this.fit(); else this.redraw(); });
    this.ro.observe(el);
  }
  setHint(t) { if (this.hintEl) { this.hintEl.textContent = t || ''; this.hintEl.hidden = !t; } }
  setImage(src, w, h) {
    // src: canvas / ImageBitmap / HTMLImageElement
    this.W = w; this.H = h;
    this.cv.width = w; this.cv.height = h;
    const ctx = this.cv.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
    if (src) ctx.drawImage(src, 0, 0, w, h);
    this.fitted = false; this.fit();
  }
  fit() {
    const r = this.el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.s = Math.min(r.width / this.W, r.height / this.H) * 0.96;
    this.tx = (r.width - this.W * this.s) / 2; this.ty = (r.height - this.H * this.s) / 2;
    this.fitted = true; this.redraw();
  }
  zoomAt(f, cx, cy) {
    const r = this.el.getBoundingClientRect();
    if (cx == null) { cx = r.width / 2; cy = r.height / 2; }
    const ns = Math.max(0.02, Math.min(this.s * f, 40));
    f = ns / this.s;
    this.tx = cx - (cx - this.tx) * f; this.ty = cy - (cy - this.ty) * f; this.s = ns;
    this.redraw();
  }
  centerOn(u, v, minScale) {
    const r = this.el.getBoundingClientRect();
    if (minScale && this.s < minScale) this.s = minScale;
    this.tx = r.width / 2 - u * this.W * this.s; this.ty = r.height / 2 - v * this.H * this.s; this.redraw();
  }
  toS(u, v) { return [u * this.W * this.s + this.tx, v * this.H * this.s + this.ty]; }
  toU(x, y) { return [(x - this.tx) / this.s / this.W, (y - this.ty) / this.s / this.H]; }
  redraw() {
    this.cv.style.transform = `translate(${this.tx}px,${this.ty}px) scale(${this.s})`;
    while (this.svg.firstChild) this.svg.firstChild.remove();
    if (this.o.draw) this.o.draw(this.svg, this);
  }
  local(e) { const r = this.el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }
  down(e) {
    if (e.target.closest('.zoombtns')) return;
    this.el.setPointerCapture(e.pointerId);
    const p = this.local(e);
    this.ptrs.set(e.pointerId, p);
    if (this.ptrs.size === 1) {
      this.t0 = Date.now(); this.p0 = p; this.moved = 0;
      const hs = this.o.handles ? this.o.handles() : [];
      let best = -1, bd = 34;
      hs.forEach((h, i) => { let [x, y] = this.toS(h.u, h.v); x += h.dx || 0; y += h.dy || 0; const d = Math.hypot(x - p[0], y - p[1]); if (d < (h.r || bd) && d < bd + 10) { if (best < 0 || d < bd) { best = i; bd = d; } } });
      if (best >= 0) { this.mode = 'handle'; this.hi = best; const h = hs[best]; const [hx, hy] = this.toS(h.u, h.v); this.hoff = [hx - p[0], hy - p[1]]; }
      else { this.mode = 'pan'; this.st = [this.tx, this.ty]; }
    } else if (this.ptrs.size === 2) {
      const [a, b] = [...this.ptrs.values()];
      this.mode = 'pinch'; this.pd = Math.hypot(a[0] - b[0], a[1] - b[1]); this.ps = this.s; this.pst = [this.tx, this.ty]; this.pc = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      this.moved = 99;
    }
  }
  move(e) {
    if (!this.ptrs.has(e.pointerId)) return;
    const p = this.local(e); this.ptrs.set(e.pointerId, p);
    if (this.mode === 'pan') {
      this.moved = Math.max(this.moved, Math.hypot(p[0] - this.p0[0], p[1] - this.p0[1]));
      if (this.moved > 6) { this.tx = this.st[0] + p[0] - this.p0[0]; this.ty = this.st[1] + p[1] - this.p0[1]; this.redraw(); }
    } else if (this.mode === 'handle') {
      this.moved = 99;
      const [u, v] = this.toU(p[0] + this.hoff[0], p[1] + this.hoff[1]);
      this.o.onHandleMove && this.o.onHandleMove(this.hi, Math.max(0, Math.min(1, u)), Math.max(0, Math.min(1, v)));
      this.redraw();
      if (this.o.loupe) this.showLoupe(p[0] + this.hoff[0], p[1] + this.hoff[1]);
    } else if (this.mode === 'pinch' && this.ptrs.size >= 2) {
      const [a, b] = [...this.ptrs.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]); const c = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const ns = Math.max(0.02, Math.min(this.ps * d / this.pd, 40)); const f = ns / this.ps;
      this.s = ns; this.tx = c[0] - (this.pc[0] - this.pst[0]) * f; this.ty = c[1] - (this.pc[1] - this.pst[1]) * f;
      this.redraw();
    }
  }
  up(e, cancel) {
    if (!this.ptrs.has(e.pointerId)) return;
    const p = this.ptrs.get(e.pointerId);
    this.ptrs.delete(e.pointerId);
    if (this.mode === 'pan' && !cancel && this.moved <= 6 && Date.now() - this.t0 < 700 && this.o.onTap) {
      const [u, v] = this.toU(p[0], p[1]);
      if (u >= 0 && u <= 1 && v >= 0 && v <= 1) { this.o.onTap(u, v); this.redraw(); }
    }
    if (this.mode === 'handle' && this.o.onHandleEnd) this.o.onHandleEnd(this.hi);
    if (this.lp) this.lp.style.display = 'none';
    if (this.ptrs.size === 0) this.mode = null;
    else if (this.ptrs.size === 1) { const [q] = [...this.ptrs.values()]; this.mode = 'pan'; this.p0 = q; this.st = [this.tx, this.ty]; this.moved = 99; }
  }
  // magnifier: shows the plan around screen point (x,y) at 4x, with a crosshair on the exact point
  showLoupe(x, y) {
    const D = 140, Z = 4;
    if (!this.lp) { this.lp = document.createElement('canvas'); this.lp.width = this.lp.height = D * 2; this.lp.style.cssText = `position:absolute;width:${D}px;height:${D}px;border-radius:50%;border:3px solid #005DAA;box-shadow:0 2px 10px rgba(0,0,0,.35);pointer-events:none;z-index:5;background:#fff`; this.el.append(this.lp); }
    const r = this.el.getBoundingClientRect();
    const left = x < r.width / 2 ? r.width - D - 12 : 12;
    this.lp.style.left = left + 'px'; this.lp.style.top = '12px'; this.lp.style.display = 'block';
    const c = this.lp.getContext('2d'), k = 2; c.setTransform(1, 0, 0, 1, 0, 0); c.fillStyle = '#fff'; c.fillRect(0, 0, D * k, D * k);
    const [u, v] = this.toU(x, y), sx = u * this.W, sy = v * this.H, ps = this.s * Z * k; // canvas px -> loupe px
    c.imageSmoothingEnabled = true;
    c.drawImage(this.cv, sx - D * k / 2 / ps, sy - D * k / 2 / ps, D * k / ps, D * k / ps, 0, 0, D * k, D * k);
    c.strokeStyle = '#D62828'; c.lineWidth = 2; c.beginPath(); c.moveTo(D * k / 2, 0); c.lineTo(D * k / 2, D * k); c.moveTo(0, D * k / 2); c.lineTo(D * k, D * k / 2); c.stroke();
  }
  destroy() { this.ro.disconnect(); }
}
const SVGNS = 'http://www.w3.org/2000/svg';
function svgEl(parent, tag, attrs, text) {
  const e = document.createElementNS(SVGNS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (text != null) e.textContent = text;
  parent.appendChild(e); return e;
}
