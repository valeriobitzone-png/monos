// MONOS eyes runtime — occhi animati derivati dalle sagome SVG di Valerio (MONOS_OCCHI_BIANCHI_NATURALE.svg).
// Nessuna sagoma nuova: ogni stato e' una trasformazione (apertura, scala, inclinazione, curvatura, sguardo) del disegno canonico.
// "sx"/"dx" = lato dello SCHERMO (occhio sinistro/destro come si vede guardando il personaggio di fronte).
export const PARAMS = { lookX: 0, lookY: 0, openSx: 1, openDx: 1, scale: 1, tilt: 0, bend: 0, glow: 1 };
const ease = t => t * t * (3 - 2 * t);
export class MonosEyes {
  constructor(shape, anims, { width = 2048 } = {}) {
    this.shape = shape; this.anims = anims; this.vb = shape.viewBox;
    this.W = width; this.H = Math.round(width * this.vb[3] / this.vb[2]);
    this.canvas = (typeof OffscreenCanvas !== 'undefined' && typeof document === 'undefined') ? new OffscreenCanvas(this.W, this.H) : Object.assign(document.createElement('canvas'), { width: this.W, height: this.H });
    this.ctx = this.canvas.getContext('2d');
    this.p = { ...PARAMS }; this.cur = null; this.t = 0; this.queue = []; this.idle = { next: 2.5 + Math.random() * 3 };
    this.autoBlink = true; this.dirty = true;
    this.polys = shape.eyes.map(e => ({ pts: e.pts, c: this._bbox(e.pts) }));
  }
  _bbox(pts) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [x, y] of pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2 }; }
  play(name, { loop = false, then = null } = {}) { const a = this.anims.clips[name]; if (!a) throw new Error('eye clip? ' + name); this.cur = { a, loop, then }; this.t = 0; return this; }
  stop() { this.cur = null; Object.assign(this.p, PARAMS); this.dirty = true; }
  set(partial) { Object.assign(this.p, partial); this.dirty = true; }
  sample(a, t) {
    const out = { ...PARAMS };
    for (const [k, tr] of Object.entries(a.tracks)) {
      let i = 0; while (i < tr.length - 1 && tr[i + 1][0] <= t) i++;
      if (i >= tr.length - 1) { out[k] = tr[tr.length - 1][1]; continue; }
      const [t0, v0] = tr[i], [t1, v1] = tr[i + 1]; const u = ease(Math.min(1, Math.max(0, (t - t0) / (t1 - t0)))); out[k] = v0 + (v1 - v0) * u;
    }
    return out;
  }
  update(dt) {
    if (this.cur) {
      this.t += dt; const a = this.cur.a;
      if (this.t >= a.duration) { if (this.cur.loop) this.t %= a.duration; else { const th = this.cur.then; this.cur = null; Object.assign(this.p, PARAMS); this.dirty = true; if (th) this.play(th); } }
      if (this.cur) { Object.assign(this.p, this.sample(this.cur.a, this.t)); this.dirty = true; }
    } else if (this.autoBlink) {
      this.idle.next -= dt; if (this.idle.next <= 0) { this.idle.next = 2.5 + Math.random() * 4.5; this.play(Math.random() < 0.18 ? 'double_blink' : 'blink'); }
    }
    if (this.dirty) { this.draw(); this.dirty = false; return true; } return false;
  }
  _path(poly, side, p) {
    const { c } = poly, s = this.W / this.vb[2], x0 = this.vb[0], y0 = this.vb[1];
    const open = side === 0 ? p.openSx : p.openDx, rot = (side === 0 ? 1 : -1) * p.tilt * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot);
    const path = new Path2D();
    poly.pts.forEach(([x, y], i) => {
      let u = x - c.cx, v = y - c.cy;
      v += p.bend * c.hh * (u / c.hw) ** 2;              // curvatura (arco)
      v *= open; u *= p.scale; v *= p.scale;           // apertura e scala
      const ru = u * cs - v * sn, rv = u * sn + v * cs; // inclinazione
      const X = (c.cx + ru + p.lookX - x0) * s, Y = (c.cy + rv + p.lookY - y0) * s;
      i ? path.lineTo(X, Y) : path.moveTo(X, Y);
    });
    path.closePath(); return path;
  }
  draw() {
    const { ctx, W, H, p } = this; ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    const paths = this.polys.map((po, i) => this._path(po, i, p)); const g = Math.max(0, p.glow);
    ctx.globalCompositeOperation = 'lighter';
    for (const [col, blur, a] of [['#1F7AFF', W * 0.07, 0.9], ['#39D6FF', W * 0.03, 0.7], ['#4FB6FF', W * 0.014, 0.6]]) {
      ctx.save(); ctx.shadowColor = col; ctx.shadowBlur = blur; ctx.globalAlpha = Math.min(1, a * g);
      ctx.shadowOffsetX = W * 4; ctx.fillStyle = '#000';  // l'ombra e' tracciata fuori campo e riportata dentro
      for (const pa of paths) { ctx.save(); ctx.translate(-W * 4, 0); ctx.fill(pa); ctx.restore(); }
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
    for (const pa of paths) {
      ctx.fillStyle = '#F2FAFF'; ctx.fill(pa);
      ctx.save(); ctx.clip(pa); ctx.strokeStyle = 'rgba(169,222,255,0.6)'; ctx.lineWidth = W * 0.014; ctx.stroke(pa); ctx.restore();
    }
    if (g !== 1) { ctx.globalCompositeOperation = g > 1 ? 'lighter' : 'source-over'; }
    this.onDraw && this.onDraw(this.canvas);
  }
}
