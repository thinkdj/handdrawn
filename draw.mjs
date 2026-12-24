// Draws Handdrawn's pencil art and writes it to handdrawn.art.css. Plain Node, nothing to install:
//   node draw.mjs              redraw everything
//   node draw.mjs sheet.png    also save a contact sheet, to look the drawings over
// Every drawing is a mask: only its alpha counts, so CSS can tint it with any ink. The same seed always draws the same line.
import { crc32, deflateSync } from "node:zlib";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { FILLED, ICONS } from "./icons.mjs";

// ---------- paper and pencil ----------
const S = 2; // device pixels per CSS pixel
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (v) => v * v * (3 - 2 * v);
const mod = (a, n) => ((a % n) + n) % n;
const random = (seed) => () => {
  let t = (seed = (seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

class Pad {
  constructor(w, h, { seed = 1, wrap = false, s = S } = {}) {
    Object.assign(this, { w, h, s, wrap, W: Math.round(w * s), H: Math.round(h * s), rnd: random(seed) });
    this.ink = new Float32Array(this.W * this.H);
    this.press = new Float32Array(this.W * this.H);
    this.tooth = this.paper();
  }
  // the paper's tooth, 0 (a bump, takes ink first) to 1 (a dip, takes it last), spread evenly so pressure means coverage
  paper() {
    const { W, H, rnd } = this, out = new Float32Array(W * H);
    for (const [size, amount] of [[1.5, 0.5], [3.4, 0.36], [9, 0.14]]) {
      const nx = Math.max(2, Math.round(W / size)), ny = Math.max(2, Math.round(H / size));
      const g = Float32Array.from({ length: nx * ny }, rnd);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const u = (x * nx) / W, v = (y * ny) / H, x0 = Math.floor(u), y0 = Math.floor(v), fx = ease(u - x0), fy = ease(v - y0);
        const at = (a, b) => g[mod(b, ny) * nx + mod(a, nx)];
        out[y * W + x] += amount * ((at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) + (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy);
      }
    }
    const order = Uint32Array.from(out.keys()).sort((a, b) => out[a] - out[b]);
    order.forEach((i, n) => (out[i] = n / order.length));
    return out;
  }
  // one pass of the pencil. w: line width, p: pressure, wob: how far the hand strays, ends: px over which it lifts in and out,
  // hold(x, y): 0 where the line has to be exactly on its path (so slices of a frame meet)
  stroke(points, { w = 2, p = 1, wob = 0.5, ends = [2, 3], hold = null, flow = 1 } = {}) {
    const { W, H, s, wrap, rnd, press, ink, tooth } = this;
    const path = resample(points, 0.35), total = path.at(-1).at;
    // the hand drifts slowly and unevenly: smooth noise, not a wave, or it looks nervous
    const drift = [[88, 1], [31, 0.4], [9, 0.09]].map(([len, a]) => [len, a, Float32Array.from({ length: Math.ceil(total / len) + 3 }, () => rnd() * 2 - 1)]);
    const sway = (d) => drift.reduce((t, [len, a, n]) => { const u = d / len, i = Math.floor(u); return t + a * (n[i] + (n[i + 1] - n[i]) * ease(u - i)); }, 0) * 1.5;
    const hum = [rnd() * 7, rnd() * 7], touched = [], r = (w * s) / 2, R = r * 1.3 + 1;
    for (const q of path) {
      const off = wob * sway(q.at) * (hold ? hold(q.x, q.y) : 1);
      const lift = Math.min(ends[0] ? clamp(q.at / ends[0], 0.25) : 1, ends[1] ? clamp((total - q.at) / ends[1], 0.12) : 1);
      const force = p * lift * (1 + 0.09 * Math.sin(q.at / 9 + hum[0]) + 0.05 * Math.sin(q.at / 3.1 + hum[1]));
      const cx = (q.x - q.ty * off) * s, cy = (q.y + q.tx * off) * s, rr = r * (0.82 + 0.18 * lift);
      for (let y = Math.floor(cy - R); y <= cy + R; y++) for (let x = Math.floor(cx - R); x <= cx + R; x++) {
        if (!wrap && (x < 0 || y < 0 || x >= W || y >= H)) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy) / rr, v = force * (1 - ease(clamp((d - 0.62) / 0.62)));
        if (v <= 0) continue;
        const i = mod(y, H) * W + mod(x, W);
        if (!press[i]) touched.push(i);
        if (v > press[i]) press[i] = v;
      }
    }
    for (const i of touched) {
      ink[i] = 1 - (1 - ink[i]) * (1 - flow * clamp((press[i] - tooth[i] * 0.8) / 0.32));
      press[i] = 0;
    }
    return this;
  }
  // back and forth without lifting, from left to right. span(x) gives the top and bottom of the shape there
  scribble(x0, x1, span, { gap, lean, rough, ...o } = {}) {
    return this.stroke(this.zigzag(x0, x1, span, { gap, lean, rough }), { wob: 0.3, ends: [1, 1], ...o });
  }
  zigzag(x0, x1, span, { gap = 3, lean = 6, rough = 1.2 } = {}) {
    const pts = [], n = Math.max(2, Math.round((x1 - x0) / gap));
    for (let i = 0; i <= n; i++) {
      const x = x0 + ((x1 - x0) * i) / n, [a, b] = span(x), j = () => (this.rnd() - 0.5) * 2 * rough;
      pts.push(i % 2 ? [x + lean / 2 + j(), a + j()] : [x - lean / 2 + j(), b + j()]);
    }
    return round(pts);
  }
  // rows of short parallel strokes. On a wrapped pad this is a seamless tile
  hatch({ gap = 5, angle = -58, rows = 3, ...o } = {}) {
    const { w, h, rnd } = this, n = Math.round(w / gap), a = (angle * Math.PI) / 180, len = h / rows / Math.abs(Math.sin(a));
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const x = (i * w) / n + (rnd() - 0.5) * gap * 0.35 + j * gap * 0.4, y = ((j + 1) * h) / rows + (rnd() - 0.5) * 5;
      const t = a + (rnd() - 0.5) * 0.07, l = len * (1.04 + rnd() * 0.2);
      this.stroke([[x, y], [x + (Math.cos(t) * l) / 2 + (rnd() - 0.5) * 0.8, y + (Math.sin(t) * l) / 2], [x + Math.cos(t) * l, y + Math.sin(t) * l]], { wob: 0.18, ends: [3, 7], ...o });
    }
    return this;
  }
  // the eraser: takes ink back off along a line. left: how much of a smudge stays behind
  rub(points, w, left = 0) {
    const { s, W, H, ink } = this, r = (w * s) / 2;
    for (const q of resample(points, 0.35)) for (let y = Math.floor(q.y * s - r); y <= q.y * s + r; y++) for (let x = Math.floor(q.x * s - r); x <= q.x * s + r; x++) {
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const d = Math.hypot(x + 0.5 - q.x * s, y + 0.5 - q.y * s) / r;
      ink[y * W + x] = Math.min(ink[y * W + x], left + (1 - left) * clamp((d - 0.55) / 0.45));
    }
    return this;
  }
  floor(v) { this.ink.forEach((a, i) => (this.ink[i] = Math.max(a, v))); return this; }
  // cut a piece out, in CSS px, as a 16-level alpha PNG
  png(x = 0, y = 0, w = this.w, h = this.h, rgb = [0, 0, 0]) {
    const px = Math.round(x * this.s), py = Math.round(y * this.s), pw = Math.round(w * this.s), ph = Math.round(h * this.s), row = Math.ceil(pw / 2) + 1, raw = Buffer.alloc(row * ph);
    for (let j = 0; j < ph; j++) for (let i = 0; i < pw; i++) {
      const v = Math.round(clamp(this.ink[(j + py) * this.W + i + px] ?? 0) * 15);
      raw[j * row + 1 + (i >> 1)] |= i & 1 ? v : v << 4;
    }
    const head = Buffer.alloc(13);
    head.writeUInt32BE(pw, 0); head.writeUInt32BE(ph, 4); head.set([4, 3, 0, 0, 0], 8);
    return encode([["IHDR", head], ["PLTE", Buffer.from(Array(16).fill(rgb).flat())], ["tRNS", Buffer.from(Array.from({ length: 16 }, (_, i) => i * 17))], ["IDAT", deflateSync(raw, { level: 9 })], ["IEND", Buffer.alloc(0)]]);
  }
}

function encode(chunks) {
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), ...chunks.map(([type, data]) => {
    const body = Buffer.concat([Buffer.from(type), data]), out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  })]);
}

// ---------- paths ----------
function resample(pts, step) {
  const out = [];
  let at = 0;
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1], [bx, by] = pts[i], d = Math.hypot(bx - ax, by - ay);
    if (!d) continue;
    const n = Math.max(1, Math.round(d / step)), tx = (bx - ax) / d, ty = (by - ay) / d;
    for (let k = out.length ? 1 : 0; k <= n; k++) out.push({ x: ax + (bx - ax) * (k / n), y: ay + (by - ay) * (k / n), tx, ty, at: at + (d * k) / n });
    at += d;
  }
  return out;
}
// a smooth line through the middles of a zigzag's sides, so the turns are round
function round(pts) {
  const mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], out = [pts[0]];
  for (let i = 1; i < pts.length - 1; i++) {
    const a = lerp(pts[i], pts[i - 1], 0.16), b = lerp(pts[i], pts[i + 1], 0.16);
    out.push(...curve(a, pts[i], b));
    if (i < pts.length - 2) out.push(mid(pts[i], pts[i + 1]));
  }
  return [...out, pts.at(-1)];
}
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const curve = (a, b, c, n = 8) => Array.from({ length: n + 1 }, (_, i) => lerp(lerp(a, b, i / n), lerp(b, c, i / n), i / n));
const cubic = (a, b, c, d, n = 24) => Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return lerp(lerp(lerp(a, b, t), lerp(b, c, t), t), lerp(lerp(b, c, t), lerp(c, d, t), t), t); });
export const arc = (x, y, rx, ry = rx, a = 0, b = 360, turn = 0) => {
  const n = Math.max(10, Math.ceil(Math.abs(b - a) / 6)), c = Math.cos((turn * Math.PI) / 180), s = Math.sin((turn * Math.PI) / 180);
  return Array.from({ length: n + 1 }, (_, i) => { const t = ((a + ((b - a) * i) / n) * Math.PI) / 180, u = rx * Math.cos(t), v = ry * Math.sin(t); return [x + u * c - v * s, y + u * s + v * c]; });
};
// M, L, Q, C and Z, absolute, is all the drawings use
function parse(d) {
  const t = d.match(/[MLQCZ]|-?\d*\.?\d+/g), out = [];
  let i = 0, code, start;
  const pt = () => [+t[i++], +t[i++]];
  while (i < t.length) {
    if (/[A-Z]/.test(t[i])) code = t[i++];
    if (code === "Z") { out.push(start); continue; }
    if (code === "M") { start = pt(); out.push(start); code = "L"; }
    else if (code === "L") out.push(pt());
    else if (code === "Q") out.push(...curve(out.at(-1), pt(), pt(), 16).slice(1));
    else if (code === "C") out.push(...cubic(out.at(-1), pt(), pt(), pt()).slice(1));
  }
  return out;
}

// ---------- frames: four corners and four sides, so a drawn line fits a box of any size ----------
// c: corner size, tx and ty: length of the sides, e: how much of the edge a side covers, o: how far outside the box the drawing reaches
const PARTS = ["tl", "tr", "br", "bl", "t", "b", "l", "r"];
function frame(name, { c, tx, ty, e, o }, draw) {
  const W = 2 * c + tx, H = 2 * c + ty, pad = new Pad(W, H, { seed: hash(name) });
  // the hand may stray along a side, but it has to be back on the line where a side meets a corner
  const near = (v, a, b) => clamp(Math.min(Math.abs(v - a), Math.abs(v - b)) / 9);
  const hold = (x, y) => (x > c && x < W - c ? near(x, c, W - c) : y > c && y < H - c ? near(y, c, H - c) : 0.35 * Math.min(near(x, c, W - c), near(y, c, H - c)));
  draw(pad, { x0: o, y0: o, x1: W - o, y1: H - o, hold });
  const cut = { tl: [0, 0, c, c], tr: [W - c, 0, c, c], br: [W - c, H - c, c, c], bl: [0, H - c, c, c], t: [c, 0, tx, e], b: [c, H - e, tx, e], l: [0, c, e, ty], r: [W - e, c, e, ty] };
  return { name, pad, parts: PARTS.map((k) => pad.png(...cut[k])), geo: { c, e, o } };
}
const hash = (s) => [...s].reduce((h, ch) => (Math.imul(h, 31) + ch.charCodeAt(0)) | 0, 7);

// a loop you press: one closed line whose end runs past its start
const loop = (o) => (pad, { x0, y0, x1, y1, hold }) => {
  const r = Math.min((y1 - y0) / 2, o.r), q = (cx, cy, a) => arc(cx, cy, r, r, a, a + 90), over = o.over ?? 7;
  const path = [...arc(x0 + r, y0 + r, r, r, 236, 270), ...q(x1 - r, y0 + r, 270), ...q(x1 - r, y1 - r, 0), ...q(x0 + r, y1 - r, 90), ...q(x0 + r, y0 + r, 180)];
  const end = path.at(-1);
  pad.stroke([...path, [end[0] + over, end[1] - (o.miss ?? 1.4)]], { wob: 0.9, ends: [5, 9], hold, ...o });
};
// a box that holds: four lines, each run a little past the corner
const box = ({ over = [5, 7], again = 0, sides = [1, 1, 1, 1], ...o }) => (pad, { x0, y0, x1, y1, hold }) => {
  const past = () => over[0] + pad.rnd() * (over[1] - over[0]);
  const lines = [[[x0 - past(), y0], [x1 + past(), y0]], [[x1, y0 - past()], [x1, y1 + past()]], [[x1 + past(), y1], [x0 - past(), y1]], [[x0, y1 + past()], [x0, y0 - past()]]];
  lines.forEach((l, i) => {
    if (sides[i]) pad.stroke(l, { wob: 0.8, ends: [4, 8], hold, ...o, p: (o.p ?? 1) * sides[i], w: (o.w ?? 2) * (0.7 + 0.3 * sides[i]) });
    if (again) { const [dx, dy] = [[0, 3], [-3, 0], [0, -3], [3, 0]][i]; pad.stroke(l.map(([x, y]) => [x + dx, y + dy]), { wob: 1.5, ends: [9, 14], hold, w: 1.1, p: again }); }
  });
};

export function drawings() {
  const frames = [], tiles = {}, shapes = {};
  const PILL = { c: 27, tx: 110, ty: 24, e: 10, o: 5 }, BOX = { c: 26, tx: 420, ty: 220, e: 14, o: 9 }, TRAY = { c: 20, tx: 300, ty: 40, e: 12, o: 7 };
  for (const n of [1, 2, 3]) frames.push(frame(`loop-${n}`, PILL, loop({ r: 22, w: 2.3, over: 6 + n * 2, miss: [2.6, -2.2, 3][n - 1] })));
  for (const n of [1, 2]) frames.push(frame(`box-${n}`, BOX, box({ w: 2.2, again: 0.6 })));
  frames.push(frame("tray", TRAY, box({ w: 2.4, over: [2.5, 5], sides: [0.36, 0.5, 1, 0.5] })));

  // tiles: how hard you press
  const T = 128, tile = (seed) => new Pad(T, T, { seed, wrap: true });
  tiles["press-1"] = tile(11).hatch({ gap: 6.4, w: 1.25, p: 0.62 });
  tiles["press-2"] = tile(12).hatch({ gap: 4.1, rows: 4, w: 1.6, p: 0.76 });
  tiles["press-3"] = tile(13).hatch({ gap: 4.4, rows: 4, w: 1.6, p: 0.86 }).hatch({ gap: 5.4, rows: 3, angle: -128, w: 1.5, p: 0.78 });
  tiles["press-4"] = tile(14).hatch({ gap: 3, rows: 4, w: 4, p: 0.96 }).hatch({ gap: 4, rows: 3, angle: -66, w: 3.4, p: 0.8 }).floor(0.86);
  // dashes for a box, six to a tile. One sits across the join, so a box's corners always come out as corners
  for (const n of [1, 2]) for (const down of [false, true]) {
    const p = new Pad(down ? 12 : 120, down ? 120 : 12, { seed: 40 + n * 2 + down, wrap: true }), j = (by) => (p.rnd() - 0.5) * by;
    for (let at = 0; at < 120; at += 20) { const a = [at - 6 + j(1.6), 6 + j(1.5)], b = [at + 6.4 + j(2.4), 6 + j(1.5)]; p.stroke((down ? [a, b].map(([x, y]) => [y, x]) : [a, b]).map(([x, y]) => [x + 120, y + 120]), { w: 2.1, wob: 0.25, ends: [2, 4] }); }
    tiles[`dashed-${down ? "down" : "across"}-${n}`] = p;
  }
  // handwriting nobody can read, in words, for lines that are still on their way
  for (const n of [1, 2]) {
    const p = (tiles[`scrawl-${n}`] = new Pad(320, 24, { seed: 50 + n, wrap: true }));
    for (let x = 5; x < 290; ) {
      const letters = 3 + Math.floor(p.rnd() * 5), word = [[x - 3, 17]];
      for (let i = 0; i < letters && x < 300; i++) {
        const tall = p.rnd() < 0.24, up = tall ? 12 : 5.6 + p.rnd() * 1.6, wide = tall ? 6 : 6.4 + p.rnd() * 2.2;
        for (let k = 1; k <= 14; k++) { const a = (k / 14) * 2 * Math.PI; word.push([x + (wide * k) / 14 + (tall ? 2.6 : 2) * Math.sin(a), 17 - (up * (1 - Math.cos(a))) / 2]); }
        x += wide;
      }
      word.push([x + 4, 15.6]);
      p.stroke(word, { w: 1.8, wob: 0.35, ends: [2, 5] });
      x += 13 + p.rnd() * 4;
    }
  }
  tiles.grain = tile(15).floor(0);
  tiles.grain.tooth.forEach((g, i) => (tiles.grain.ink[i] = clamp((1.05 - g * 0.84) / 0.3)));

  // shapes: one drawing each, stretched to fit whatever they mark
  const make = (name, w, h, draw) => { const p = new Pad(w, h, { seed: hash(name) }); draw(p); shapes[name] = p; };
  const flat = (a, b) => () => [a, b];
  const disc = (x, y, r) => (q) => { const d = Math.sqrt(Math.max(0, r * r - (q - x) ** 2)); return [y - d, y + d]; };
  for (const n of [1, 2, 3]) make(`ring-${n}`, 52, 52, (p) => p.stroke(arc(26, 26, 21.5, 21, [-120, 10, 140][n - 1], [262, 392, 524][n - 1]), { w: 2.3, wob: 1, ends: [5, 10] }));
  make("disc", 52, 52, (p) => p.scribble(5, 47, disc(26, 26, 21), { gap: 2.4, lean: 3, w: 4.4, rough: 0.8 }).scribble(7, 45, disc(26, 26, 19), { gap: 4, lean: -4, w: 4, p: 0.8 }));
  make("dot", 26, 26, (p) => p.stroke(arc(13, 13, 9.6, 9.4, -110, 268), { w: 2, wob: 0.6 }));
  make("tick-box", 28, 28, (p) => [[[2, 5], [26, 4.6]], [[23, 2.4], [23.2, 26]], [[25.6, 23], [2.6, 23.2]], [[5, 25.6], [4.8, 2]]].forEach((l) => p.stroke(l, { w: 2, wob: 0.5, ends: [2, 4] })));
  make("tick", 34, 34, (p) => p.stroke(parse("M7 18 Q11 20 14.4 27 Q19 13 30.5 4.5"), { w: 3.2, wob: 0.3, ends: [2, 8] }));
  make("dash", 34, 34, (p) => p.stroke([[9, 18], [26, 16.6]], { w: 3.2, wob: 0.3 }));
  make("switch", 60, 36, (p) => p.stroke([...arc(18, 18, 13.5, 13.5, 240, 270), ...arc(42, 18, 13.5, 13.5, 270, 450), ...arc(18, 18, 13.5, 13.5, 90, 296)], { w: 2.2, wob: 0.6, ends: [4, 8] }));
  make("fill", 220, 48, (p) => p.scribble(8, 212, flat(6, 42), { gap: 3.2, lean: 11, w: 5, rough: 2.2 }).scribble(12, 206, flat(8, 40), { gap: 5, lean: 18, w: 4.6, p: 0.86, rough: 2 }));
  make("fill-square", 44, 44, (p) => p.scribble(7, 37, flat(6, 38), { gap: 2.9, lean: 7, w: 4.4, rough: 1.6 }).scribble(8, 36, flat(8, 36), { gap: 4.4, lean: 11, w: 4, p: 0.86 }));
  make("shade", 220, 40, (p) => p.scribble(6, 214, flat(6, 34), { gap: 5.6, lean: 13, w: 2.6, p: 0.72, rough: 2.4 }));
  make("line", 640, 8, (p) => p.stroke([[3, 4.2], [320, 3.6], [637, 4.4]], { w: 1.7, p: 0.86, wob: 1, ends: [14, 26] }));
  make("line-down", 8, 320, (p) => p.stroke([[4.2, 3], [3.6, 160], [4.4, 317]], { w: 1.7, p: 0.86, wob: 1, ends: [10, 18] }));
  make("under-1", 200, 14, (p) => p.stroke(parse("M4 8 Q60 4 104 6 Q160 8 196 4.4"), { w: 2.8, wob: 0.6, ends: [6, 30] }));
  make("under-2", 200, 18, (p) => p.stroke(parse("M4 6 Q100 2.6 190 5 C196 5.4 196 8 184 8.4 Q100 9.6 52 13.4"), { w: 2.4, wob: 0.4, ends: [6, 30] }));
  make("wave", 192, 14, (p) => p.stroke(Array.from({ length: 193 }, (_, x) => [x, 7 + 3.1 * Math.sin((x / 16) * Math.PI) ]), { w: 2, wob: 0, ends: [0, 0] }));
  make("strike", 200, 18, (p) => p.stroke(parse("M3 10 Q60 6 112 9.4 Q156 12 197 7"), { w: 2.8, wob: 0.8, ends: [4, 18] }));
  make("scratch", 200, 30, (p) => p.scribble(6, 194, flat(8, 22), { gap: 7, lean: 9, w: 2.6, rough: 2.4 }));
  make("circle", 220, 74, (p) => p.stroke(parse("M150 8 C74 -2 8 12 7 38 C6 66 74 70 124 67 C178 64 214 54 212 34 C210 12 150 4 92 12"), { w: 2.6, wob: 0.8, ends: [8, 26] }));
  make("arrow", 96, 64, (p) => { p.stroke(parse("M6 12 C40 2 66 14 58 30 C52 42 36 34 44 24 C54 14 78 26 82 52"), { w: 2.4, wob: 0.3, ends: [6, 4] }); p.stroke(parse("M70 43 L83 55 L91 40"), { w: 2.4, wob: 0.3, ends: [4, 4] }); });
  make("up", 44, 64, (p) => { p.stroke(parse("M7 57 C20 59 33 52 32 41 C31 32 18 33 19 42 C20 50 32 46 30 30 Q28.6 17 23.4 7"), { w: 2.5, wob: 0.3, ends: [8, 3] }); p.stroke(parse("M14 17.4 L23 5.6 L33 14.6"), { w: 2.5, wob: 0.3, ends: [4, 4] }); });
  make("arrow-long", 150, 34, (p) => { p.stroke(parse("M5 24 Q66 2 138 16"), { w: 2.4, wob: 0.5, ends: [8, 4] }); p.stroke(parse("M122 5 L141 16.6 L124 28"), { w: 2.4, wob: 0.3, ends: [4, 4] }); });
  make("brace", 22, 160, (p) => p.stroke(parse("M18 4 C6 6 12 34 10 60 Q9 76 3 80 Q9 84 10 100 C12 126 6 154 18 156"), { w: 2.3, wob: 0.4, ends: [6, 8] }));
  make("track", 420, 16, (p) => p.stroke([[6, 8], [414, 8.4]], { w: 2, wob: 1, p: 0.92, ends: [6, 14] }));
  make("track-fill", 420, 16, (p) => p.scribble(6, 414, flat(4, 12), { gap: 3.4, lean: 5, w: 3.4, rough: 0.9 }));
  make("meter", 420, 28, (p) => [[[2, 5], [418, 4.6]], [[414.6, 1.6], [415, 26]], [[418, 23], [2, 23.4]], [[5, 26], [4.8, 2]]].forEach((l) => p.stroke(l, { w: 2, wob: 0.7, ends: [3, 5] })));
  make("stamp", 190, 84, (p) => { for (const [d, w] of [[0, 3.4], [7, 1.6]]) p.stroke([...arc(20, 20, 13 - d / 2, 13 - d / 2, 180, 270), ...arc(170, 20, 13 - d / 2, 13 - d / 2, 270, 360), ...arc(170, 64, 13 - d / 2, 13 - d / 2, 0, 90), ...arc(20, 64, 13 - d / 2, 13 - d / 2, 90, 180), [7 + d / 2, 18]].map(([x, y]) => [x + (x < 95 ? d / 2 : -d / 2), y + (y < 42 ? d / 2 : -d / 2)]), { w, wob: 0.3, p: 0.84, ends: [0, 0] }); });

  // the pencil itself: navy at one end, red at the other. Each half is one line, out along the barrel, round the tip and back.
  // Two drawings, so each half takes its own colour. The tips are at half height, so a line can run into them
  const half = (flip) => (p) => {
    const line = (d, o) => p.stroke(parse(d).map(([x, y]) => [flip ? 300 - x : x, y]), { w: 1.6, wob: 0.3, ends: [2, 3], ...o });
    line("M151 6.2 Q90 5.4 36 6 L6 12 L36 17.8 Q92 18.6 150 18", { w: 1.7 });
    line("M6 12 L13 10.8 L13 13.2 L7 12.2", { w: 2, wob: 0 });
    line("M36 6 Q32.6 8 36 10 Q32.4 12 36 14 Q32.6 16 36 17.8", { w: 1.2, wob: 0.1 });
    line("M42 10.2 Q80 9.7 112 10.1", { w: 1.1, p: 0.7, ends: [3, 30] });
  };
  make("pen", 300, 24, half(false));
  make("pen-red", 300, 24, half(true));
  // paper tape: striped, torn off at both ends. The second drawing is its shape filled in, so what's under it only just shows
  const torn = (seed) => { const r = random(seed); return Array.from({ length: 9 }, (_, i) => [(i % 2 ? 4.6 : -1.2) + (r() - 0.5) * 3, 5 + (i * 26) / 8]); }, left = torn(7), right = torn(9);
  const ends = [left.map(([x, y]) => [7 + x, y]), right.map(([x, y]) => [113 - x, y])];
  const edge = (side, y) => { const l = ends[side], i = Math.max(1, l.findIndex((q) => q[1] >= y)), [a, b] = [l[i - 1], l[i]]; return a[0] + ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]); };
  make("tape", 120, 36, (p) => {
    for (let x = -4; x < 122; x += 8.2) {
      const line = resample([[x, 30.5], [x + 13, 5.5]], 1).map(({ x, y }) => [x, y]).filter(([x, y]) => x > edge(0, y) + 2 && x < edge(1, y) - 2);
      if (line.length > 3) p.stroke(line, { w: 2.7, p: 0.66, wob: 0.25, ends: [1, 2] });
    }
    p.stroke([ends[0][0], ends[1][0]], { w: 1.7, wob: 0.5 }); p.stroke([ends[1][8], ends[0][8]], { w: 1.7, wob: 0.5 });
    for (const e of ends) p.stroke(e, { w: 1.5, wob: 0.1, ends: [1, 1] });
  });
  make("tape-in", 120, 36, (p) => { for (let y = 5 * p.s; y < 31 * p.s; y++) for (let x = Math.round(edge(0, y / p.s) * p.s); x < edge(1, y / p.s) * p.s; x++) p.ink[y * p.W + x] = 1; });
  // where a picture will go: a box with a cross through it
  make("picture", 168, 126, (p) => [[[5, 8], [163, 7]], [[160, 4], [160.6, 122]], [[164, 119], [4, 119.6]], [[7.6, 123], [7, 4]], [[9, 9], [158, 117]], [[158.6, 9.4], [9, 117.4]]].forEach((l, i) => p.stroke(l, { w: i < 4 ? 2.1 : 1.5, wob: 0.8, ends: [3, 6] })));
  make("clip", 34, 66, (p) => p.stroke(parse("M11 47 L11 14 C11 5 24 5 24 14 L24 49 C24 63 5 63 5 49 L5 19"), { w: 2.3, wob: 0.3 }));
  make("bubble", 124, 72, (p) => p.stroke(parse("M20 66 Q31 60 33 50 C8 46 0 14 34 8 C66 2 114 4 118 26 C121 48 84 54 48 52 Q38 62 20 66"), { w: 2.3, wob: 0.4, ends: [3, 3] }));
  make("dashes", 240, 10, (p) => { for (let x = 0; x < 240; x += 20) p.stroke([[x + 3, 5 + (p.rnd() - 0.5)], [x + 14, 5 + (p.rnd() - 0.5)]], { w: 2, wob: 0.2, ends: [2, 3] }); });

  // flipbooks: frames one above the other, 0 at the top. The first two are held over a finished drawing and show it bit by bit
  const books = {}, part = (pts, t) => { const q = resample(pts, 1); return q.slice(0, Math.max(2, Math.ceil(q.length * t))).map(({ x, y }) => [x, y]); };
  const book = (name, w, h, last, draw, s = 1) => {
    const all = (books[name] = new Pad(w, h * (last + 1), { s })), hand = new Pad(w, h, { seed: hash(name), s }), page = draw(hand);
    for (let n = 0; n <= last; n++) { const p = new Pad(w, h, { seed: hash(name), s }); page(p, n); all.ink.set(p.ink, n * p.W * p.H); }
  };
  // shading one in: loose strokes across, then back again between them, every one leaning the way the finished shading does.
  // Both ways round in one book. 0 is bare and draws in from the left up to 8, solid. 16 is bare too, and draws in from the right
  const strokes = (hand, gap, start, lean = 12.6) => {
    const pts = [], j = () => (hand.rnd() - 0.5) * 3;
    for (let x = start, i = 0; x < 216; x += gap, i++) { const low = [x - lean / 2 + j(), 45 + j() / 2], high = [x + lean / 2 + j(), 3 + j() / 2]; pts.push(...(i % 2 ? [high, low] : [low, high])); }
    return round(pts);
  };
  book("filling", 220, 48, 16, (hand) => {
    const over = strokes(hand, 16.5, 14), back = strokes(hand, 16.5, 6).reverse();
    return (p, page) => {
      const n = Math.min(page, 16 - page), way = (line) => (page > 8 ? [...line].reverse() : line);
      if (n === 8) p.ink.fill(1);
      else if (n) { p.stroke(part(way(over), Math.min(1, n / 4)), { w: 8, wob: 0.5, ends: [1, 4] }); if (n > 4) p.stroke(part(way(back), (n - 4) / 4), { w: 15, wob: 0.5, ends: [1, 4] }); }
    };
  });
  // rubbing it out. 6 is untouched. Down to 0 it goes from the right, up to 12 from the left. A smudge stays until the last page
  book("rubbing", 220, 48, 12, (hand) => {
    const over = hand.zigzag(6, 214, flat(2, 46), { gap: 21, lean: 10, rough: 3 });
    return (p, page) => { const n = Math.abs(page - 6); if (n < 6) p.ink.fill(1); if (n && n < 6) p.rub(part(page < 6 ? [...over].reverse() : over, n / 5), 34, 0.16); };
  });
  // the rest are drawings in their own right. Picking a radio: once round the outside, then in, and round and round to the middle
  book("swirl", 36, 36, 9, () => {
    const turns = 4.7, at = (t) => { const a = t * turns; return a < 1 ? 13.6 - a * 0.7 : a < 1.35 ? 12.9 - ((a - 1) / 0.35) * 6.6 : 6.3 * (1 - (a - 1.35) / (turns - 1.35)); };
    const line = Array.from({ length: 240 }, (_, i) => { const t = i / 239, a = -2.5 + t * turns * 2 * Math.PI; return [18.3 + at(t) * Math.cos(a) * 1.03, 17.9 + at(t) * Math.sin(a) * 0.95]; });
    return (p, n) => { if (n) p.stroke(part(line, n / 9), { w: 2.3, wob: 0.25, ends: [4, 1] }); };
  }, 2);
  // the switch: the knob is a ball that rolls over, winding on more pencil as it goes, and leaves loops behind it
  book("coil", 60, 36, 8, () => {
    const line = Array.from({ length: 200 }, (_, i) => { const a = (i / 199) * 4 * 2 * Math.PI; return [11 + (a / (2 * Math.PI)) * 7 + 4.6 * Math.sin(a), 18 + 6.6 * Math.cos(a) * (0.94 + 0.06 * Math.sin(a * 0.6))]; });
    return (p, n) => { if (n) p.stroke(part(line, n / 8), { w: 1.7, wob: 0.2, ends: [3, 1] }); };
  }, 2);
  book("ball", 28, 28, 4, () => (p, n) => {
    p.stroke(arc(14, 14, 9.6, 9.4, -100, 285), { w: 2, wob: 0.3 });
    [24, 118, 70, 160, 0].slice(0, n + 1).forEach((turn, i) => p.stroke(arc(14, 14, 9, i % 2 ? 4.6 : 3.2, 0, 360, turn), { w: 1.5, wob: 0.2, p: 0.92 }));
    if (n > 2) p.scribble(6, 22, disc(14, 14, 8), { gap: 2.6, lean: 3, w: 2.6, rough: 0.5 });
    if (n > 3) p.scribble(6, 22, disc(14, 14, 8), { gap: 2.2, lean: -3, w: 3.2, rough: 0.5 });
  }, 2);

  // the sun turns: four pages are an eighth of the way round, which looks the same as where it started. The moon's stars come and go
  book("sun", 32, 32, 3, () => (p, n) => {
    p.stroke(arc(16, 16, 5.7, 5.6, -60 + n * 40, 312 + n * 40), { w: 2, wob: 0.4, ends: [2, 3] });
    for (let i = 0; i < 8; i++) { const a = ((i * 45 + n * 11.25) * Math.PI) / 180, far = i % 2 ? 13.2 : 14.4; p.stroke([[16 + 9.4 * Math.cos(a), 16 + 9.4 * Math.sin(a)], [16 + far * Math.cos(a), 16 + far * Math.sin(a)]], { w: 2, wob: 0.1, ends: [1, 2] }); }
  }, 2);
  book("moon", 32, 32, 3, () => (p, n) => {
    p.stroke(parse("M23.4 20.6 C13 24.6 8.4 15.6 13 8.4 C1.8 11.4 4.8 27.6 15.4 27.6 C19.6 27.6 22.6 24.8 23.4 20.6"), { w: 2, wob: 0.35, ends: [2, 3] });
    for (const [x, y] of [[8.2, 17.4], [9.4, 21.2], [12.4, 24]]) p.stroke([[x, y + 1.6], [x + 2, y - 1.4]], { w: 1.4, p: 0.8, wob: 0.1, ends: [1, 1] });
    const star = (x, y, r) => { p.stroke([[x, y - r], [x, y + r]], { w: 1.6, wob: 0.1, ends: [1, 1] }); p.stroke([[x - r, y], [x + r, y]], { w: 1.6, wob: 0.1, ends: [1, 1] }); };
    [[[22, 8.6, 2.1]], [[22, 8.6, 3.4]], [[22, 8.6, 2.4], [27.4, 15, 1.6]], [[22, 8.6, 1.4], [27.4, 15, 2.6]]][n].forEach((s) => star(...s));
  }, 2);

  // icons, in one sheet
  const names = Object.keys(ICONS), cols = 8, rows = Math.ceil(names.length / cols), icons = new Pad(cols * 24, rows * 24, { seed: 64, s: 3 });
  names.forEach((name, i) => ICONS[name].forEach((d) => {
    const at = (typeof d === "string" ? parse(d) : d).map(([x, y]) => [x + (i % cols) * 24, y + Math.floor(i / cols) * 24]);
    icons.stroke(at, { w: 1.9, wob: 0.18, ends: [1, 2] });
    if (FILLED.includes(name)) icons.stroke(at.map(([x, y]) => lerp([x, y], at.reduce((m, q) => [m[0] + q[0] / at.length, m[1] + q[1] / at.length], [0, 0]), 0.55)), { w: name === "play" ? 6 : 1.8, wob: 0, ends: [0, 0] });
  }));
  return { frames, tiles, shapes, books, icons, names, cols, rows };
}

// ---------- write the stylesheet ----------
function stylesheet({ frames, tiles, shapes, books, icons, names, cols, rows }) {
  const url = (png) => `url(data:image/png;base64,${png.toString("base64")})`, out = [];
  for (const f of frames) out.push(`  --hd-${f.name}: ${f.parts.map(url).join(", ")};`);
  for (const [name, pad] of [...Object.entries(tiles), ...Object.entries(shapes), ...Object.entries(books), ["icons", icons]]) out.push(`  --hd-${name}: ${url(pad.png())};`);
  const spot = (i) => `${+((100 * (i % cols)) / (cols - 1)).toFixed(3)}% ${+((100 * Math.floor(i / cols)) / (rows - 1)).toFixed(3)}%`;
  const at = names.map((n, i) => `.hd-icon[data-icon="${n}"] { --at: ${spot(i)}; }`);
  out.push(`  --hd-pencil-at: ${spot(names.indexOf("pencil"))};`);
  return `/* Handdrawn's drawings. Generated by draw.mjs, so edit that instead.\n * Frames are eight pieces, in order: four corners (tl tr br bl), then top, bottom, left, right. */\n:root {\n${out.join("\n")}\n}\n.hd-icon { --sheet: ${cols * 100}% ${rows * 100}%; }\n${at.join("\n")}\n`;
}

// ---------- contact sheet: the frames put back together at a few sizes, in the real ink ----------
function sheet(file, { frames, tiles, shapes, icons }) {
  const W = 1280, H = 2380, img = new Float32Array(W * H * 3).fill(255), INK = [1, 27, 85];
  const paint = (pad, sx, sy, sw, sh, dx, dy, dw, dh, a = 1, ink = INK) => {
    for (let y = 0; y < dh * S; y++) for (let x = 0; x < dw * S; x++) {
      const X = Math.round(dx * S + x), Y = Math.round(dy * S + y);
      if (X >= W || Y >= H) continue;
      let v = 0; // box filter, near enough to what a browser does
      const kx = sw / dw, ky = sh / dh, n = Math.max(1, Math.round(kx)), m = Math.max(1, Math.round(ky));
      for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) v += pad.ink[mod(Math.floor(sy * pad.s + (y + j / m) * ky * pad.s / S), pad.H) * pad.W + mod(Math.floor(sx * pad.s + (x + i / n) * kx * pad.s / S), pad.W)];
      v = (v / n / m) * a;
      for (let k = 0; k < 3; k++) { const q = (Y * W + X) * 3 + k; img[q] += (ink[k] - img[q]) * v; }
    }
  };
  const put = (f, x, y, w, h) => {
    const { c, e, o } = f.geo, p = f.pad, X = x - o, Y = y - o, w2 = w + 2 * o, h2 = h + 2 * o;
    paint(p, 0, 0, c, c, X, Y, c, c); paint(p, p.w - c, 0, c, c, X + w2 - c, Y, c, c); paint(p, p.w - c, p.h - c, c, c, X + w2 - c, Y + h2 - c, c, c); paint(p, 0, p.h - c, c, c, X, Y + h2 - c, c, c);
    const iw = w2 - 2 * c, ih = h2 - 2 * c;
    if (iw > 0) { paint(p, c, 0, p.w - 2 * c, e, X + c, Y, iw, e); paint(p, c, p.h - e, p.w - 2 * c, e, X + c, Y + h2 - e, iw, e); }
    if (ih > 0) { paint(p, 0, c, e, p.h - 2 * c, X, Y + c, e, ih); paint(p, p.w - e, c, e, p.h - 2 * c, X + w2 - e, Y + c, e, ih); }
  };
  const f = Object.fromEntries(frames.map((q) => [q.name, q]));
  [["loop-1", 120], ["loop-2", 120], ["loop-3", 120], ["loop-1", 60]].forEach(([n, w], i) => put(f[n], 14 + i * 140, 14, w, 44));
  put(f["box-1"], 16, 84, 180, 100); put(f["box-2"], 226, 84, 330, 100); put(f.tray, 16, 212, 240, 46); put(f.tray, 290, 212, 150, 46);
  Object.values(tiles).forEach((t, i) => paint(t, 0, 0, 100, 60, 14 + i * 116, 282, 100, 60));
  let x = 14, y = 362;
  for (const s of Object.values(shapes)) { if (s.w > 400) continue; if (x + s.w > 624) { x = 14; y += s.h > 100 ? 170 : 80; } paint(s, 0, 0, s.w, s.h, x, y, s.w, s.h); x += s.w + 16; }
  paint(icons, 0, 0, icons.w, icons.h, 14, H / S - 260, icons.w * 1.33, icons.h * 1.33);
  const raw = Buffer.alloc((W * 3 + 1) * H);
  for (let j = 0; j < H; j++) for (let i = 0; i < W * 3; i++) raw[j * (W * 3 + 1) + 1 + i] = Math.round(img[j * W * 3 + i]);
  const head = Buffer.alloc(13);
  head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head.set([8, 2, 0, 0, 0], 8);
  writeFileSync(file, encode([["IHDR", head], ["IDAT", deflateSync(raw)], ["IEND", Buffer.alloc(0)]]));
}

const art = drawings(), css = stylesheet(art);
writeFileSync(join(import.meta.dirname, "handdrawn.art.css"), css);
console.log(`handdrawn.art.css  ${Math.round(css.length / 1024)} KB, ${art.frames.length} frames, ${Object.keys(art.tiles).length} tiles, ${Object.keys(art.shapes).length} shapes, ${Object.keys(art.books).length} flipbooks, ${art.names.length} icons`);
if (process.argv[2]) sheet(process.argv[2], art);
