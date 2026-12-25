
import { HANGON_CELL as CELL, HANGON_COLS } from '@whoami/shared';

export const WALL = HANGON_COLS * CELL;
export const VIEW = WALL + 40;
const STRIP = 400;
const LEDGES = /[=CGT~]/;
type Brush = CanvasRenderingContext2D;
type Point = [number, number];

export function shape(c: Brush, points: Point[], fill: string, stroke?: string, width = 2) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.closePath();
  c.fillStyle = fill;
  c.fill();
  if (stroke) {
    c.strokeStyle = stroke;
    c.lineWidth = width;
    c.stroke();
  }
}

export function line(c: Brush, points: Point[], color: string, width = 2) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke();
}

function roundOutline(points: Point[], path: Path2D) {
  points.forEach(([x, y], i) => {
    const [px, py] = points.at(i - 1)!;
    const [nx, ny] = points[(i + 1) % points.length]!;
    const ax = x + (px - x) * .33, ay = y + (py - y) * .33;
    const bx = x + (nx - x) * .33, by = y + (ny - y) * .33;
    if (!i) path.moveTo(ax, ay);
    else path.lineTo(ax, ay);
    path.quadraticCurveTo(x, y, bx, by);
  });
  path.closePath();
}

function iceOutline(map: readonly string[]) {
  const edges = new Map<string, Point[]>();
  const add = (x: number, y: number, tx: number, ty: number) => {
    const key = [x, y].join(',');
    const next = edges.get(key) ?? [];
    next.push([tx, ty]);
    edges.set(key, next);
  };
  map.forEach((row, y) => Array.from(row).forEach((ch, x) => {
    if (ch !== '.') return;
    if (map[y - 1]?.[x] !== '.') add(x, y, x + 1, y);
    if (row[x + 1] !== '.') add(x + 1, y, x + 1, y + 1);
    if (map[y + 1]?.[x] !== '.') add(x + 1, y + 1, x, y + 1);
    if (row[x - 1] !== '.') add(x, y + 1, x, y);
  }));
  const path = new Path2D();
  while (edges.size) {
    const start = edges.keys().next().value!;
    let point = start;
    const points: Point[] = [];
    do {
      const next = edges.get(point);
      if (!next?.length) break;
      const [x, y] = point.split(',').map(Number);
      points.push([x! * CELL, y! * CELL]);
      point = next.pop()!.join(',');
      if (!next.length) edges.delete([x, y].join(','));
    } while (point !== start);
    roundOutline(points, path);
  }
  return path;
}

const noise = (n: number) => {
  const x = Math.sin(n * 12.9898 + 2.821) * 43758.5453;
  return x - Math.floor(x);
};

export function flag(c: Brush, x: number, y: number, size: number) {
  line(c, [[x, y], [x, y - size]], '#26364a', 4);
  shape(c, [[x + 2, y - size], [x + size * .89, y - size * .92], [x + size * .69, y - size * .65], [x + 2, y - size * .71]], '#ff6652', '#643e52');
  shape(c, [[x + size * .28, y - size * .91], [x + size * .45, y - size * .75], [x + size * .10, y - size * .77]], '#ffe6a5');
}

export function pine(c: Brush, x: number, y: number, s: number, pale = false) {
  const color = pale ? '#6f9ea1' : '#325652';
  line(c, [[x, y + 3], [x, y - s * .7]], '#564749', s * .09);
  shape(c, [[x - s * .37, y - s * .13], [x - s * .21, y - s * .39], [x - s * .30, y - s * .37], [x - s * .14, y - s * .66], [x - s * .21, y - s * .64], [x, y - s], [x + s * .24, y - s * .60], [x + s * .15, y - s * .65], [x + s * .32, y - s * .33], [x + s * .23, y - s * .37], [x + s * .39, y - s * .16], [x + s * .13, y - s * .12]], color);
  shape(c, [[x, y - s], [x + s * .21, y - s * .64], [x + s * .01, y - s * .74], [x - s * .17, y - s * .68]], pale ? '#dceff1' : '#a9c4af');
}

function tent(c: Brush, x: number, y: number) {
  shape(c, [[x - 50, y + 1], [x - 18, y - 44], [x + 42, y - 48], [x + 75, y + 1]], '#de6e4b', '#633e4b', 3);
  shape(c, [[x - 50, y + 1], [x - 17, y - 44], [x + 13, y + 1]], '#ffb765', '#633e4b', 3);
  shape(c, [[x - 33, y], [x - 18, y - 28], [x - 1, y]], '#764651');
  line(c, [[x + 14, y - 42], [x + 45, y - 4]], '#f18e55', 3);
}

export function goat(c: Brush, x: number, y: number, facing = 1) {
  c.save();
  c.translate(x, y);
  c.scale(facing, 1);
  line(c, [[-14, -13], [-17, -2], [-10, -2]], '#64505b', 4);
  line(c, [[11, -13], [10, -2], [16, -2]], '#64505b', 4);
  line(c, [[-18, -20], [-26, -26]], '#f8eadd', 5);
  c.beginPath();
  c.ellipse(-3, -17, 20, 10, 0, 0, Math.PI * 2);
  c.fillStyle = '#f7e9da';
  c.fill();
  line(c, [[15, -29], [9, -42], [12, -45]], '#655163', 4);
  line(c, [[21, -30], [22, -41], [27, -44]], '#655163', 3);
  shape(c, [[9, -29], [20, -33], [28, -25], [25, -17], [17, -15], [14, -11], [10, -20]], '#fff6e5', '#887280', 1.4);
  line(c, [[20, -25], [22, -25]], '#282b43', 2);
  c.restore();
}

export function firepit(c: Brush, x: number, y: number, lit: boolean, time = 0) {
  c.save();
  c.translate(x, y);
  line(c, [[-13, -2], [11, -7]], '#514152', 5);
  line(c, [[-10, -7], [13, -2]], '#755164', 5);
  if (lit) {
    const tip = Math.sin(time * 12) * 4;
    shape(c, [[-12, -6], [-13, -18], [-6, -15], [tip, -33], [12, -17], [14, -9], [8, -5]], '#ff7949');
    shape(c, [[-6, -6], [-3, -14], [2, -11], [4, -22], [8, -7]], '#ffe996');
  }
  c.restore();
}

export class Mountain {
  readonly total: number;
  readonly base: number;
  readonly camps: { x: number; y: number }[] = [];
  readonly goats: { x: number; y: number }[] = [];
  readonly summit: number;
  readonly gone = new Set<number>();
  private readonly ice: Path2D;
  private readonly strips = new Map<number, HTMLCanvasElement>();

  constructor(private readonly map: readonly string[]) {
    this.total = map.length * CELL;
    this.base = (map.length - 2) * CELL;
    this.summit = Math.max(0, map.findIndex((row) => row.includes('T'))) * CELL;
    this.ice = iceOutline(map);
    map.forEach((row, r) => {
      for (const run of row.matchAll(/C+|G+/g)) {
        (run[0][0] === 'C' ? this.camps : this.goats).push({ x: (run.index + run[0].length / 2) * CELL, y: r * CELL });
      }
    });
  }

  crumble(col: number, row: number) {
    const key = row * HANGON_COLS + col;
    if (this.gone.has(key)) return;
    this.gone.add(key);
    this.invalidate(row * CELL);
  }

  reset() {
    for (const key of this.gone) this.invalidate(Math.floor(key / HANGON_COLS) * CELL);
    this.gone.clear();
  }

  private invalidate(y: number) {
    this.strips.delete(Math.floor((y - 15) / STRIP));
    this.strips.delete(Math.floor((y + 35) / STRIP));
  }

  visible(c: Brush, top: number, bottom: number) {
    for (let y = Math.max(-STRIP, Math.floor(top / STRIP) * STRIP); y < Math.min(bottom, this.total + STRIP); y += STRIP) {
      let strip = this.strips.get(y / STRIP);
      if (!strip) {
        strip = document.createElement('canvas');
        strip.width = WALL + 40;
        strip.height = STRIP;
        const brush = strip.getContext('2d')!;
        brush.translate(20, -y);
        this.paint(brush, y);
        this.strips.set(y / STRIP, strip);
      }
      c.drawImage(strip, -20, y);
    }
  }

  private paint(c: Brush, y0: number) {
    const peak = this.summit;
    c.save();
    c.beginPath();
    c.moveTo(-11, peak + 119);
    c.bezierCurveTo(42, peak + 93, 37, peak + 46, 96, peak + 28);
    c.bezierCurveTo(161, peak + 8, 176, peak + 3, 201, peak);
    c.lineTo(691, peak);
    c.bezierCurveTo(728, peak + 1, 771, peak + 47, 812, peak + 101);
    c.lineTo(820, this.total + 360);
    c.lineTo(-20, this.total + 360);
    c.closePath();
    c.clip();
    const stone = c.createLinearGradient(0, peak, 0, this.total);
    stone.addColorStop(0, '#637fa6');
    stone.addColorStop(.31, '#516c92');
    stone.addColorStop(.58, '#6c6a85');
    stone.addColorStop(.79, '#866f78');
    stone.addColorStop(1, '#98776c');
    c.fillStyle = stone;
    c.fillRect(-20, y0, VIEW, STRIP);
    const start = Math.max(0, Math.floor((y0 - 310) / 124));
    c.lineJoin = 'round';
    c.lineCap = 'round';
    for (let r = start; r * 124 < y0 + STRIP + 120; r++) {
      const y = r * 124;
      for (let i = 0; i < 4; i++) {
        const n = r * 19 + i * 23;
        const x = i * 230 - 160 + noise(n) * 185;
        const w = 115 + noise(n + 1) * 275;
        const h = 85 + noise(n + 3) * 165;
        shape(c, [[x, y + 31], [x + w * .39, y - 29], [x + w, y + 21], [x + w * .89, y + h * .57], [x + w * .54, y + h], [x + w * .13, y + h * .69]],
          i % 2 ? 'rgb(232 227 249 / .075)' : 'rgb(26 36 73 / .14)');
        line(c, [[x + 4, y + 32], [x + w * .39, y - 29], [x + w * .6, y - 4], [x + w * .68, y + 35], [x + w * .76, y + 52]], 'rgb(226 228 247 / .22)', 2);
        line(c, [[x + w * .83, y + 60], [x + w * .69, y + 81], [x + w * .67, y + 106], [x + w * .52, y + 139]], 'rgb(37 42 67 / .25)', 3);
        for (let j = 0; j < 6; j++) {
          const k = n + j * 7.83;
          const u = x + noise(k) * w, v = y + noise(k + 11) * h;
          const width = 7 + 11 * noise(k + 4);
          line(c, [[u, v], [u + width * .55, v - 3], [u + width, v - 2]], 'rgb(33 40 57 / .27)', 5);
          line(c, [[u, v - 2], [u + width * .55, v - 5], [u + width, v - 4]], 'rgb(234 222 219 / .39)', 2.5);
        }
      }
    }

    c.save();
    c.clip(this.ice, 'evenodd');
    const ice = c.createLinearGradient(0, peak, 0, this.total);
    ice.addColorStop(0, '#b5ebf5');
    ice.addColorStop(.48, '#9cdef0');
    ice.addColorStop(1, '#9fd3db');
    c.fillStyle = ice;
    c.fillRect(0, y0, WALL, STRIP);
    for (let r = Math.floor((y0 - 125) / 57); r * 57 < y0 + STRIP; r++) {
      for (let i = 0; i < 15; i++) {
        const n = r * 117 + i;
        const x = i * 62 + noise(n) * 51, y = r * 57 + noise(n + 8) * 46;
        const len = 24 + noise(n + 3) * 95;
        shape(c, [[x, y], [x + 11, y - 6], [x - 4, y + len], [x - 13, y + len * .81]], i % 3 ? 'rgb(255 255 255 / .32)' : 'rgb(69 167 211 / .24)');
        line(c, [[x + 20, y + 11], [x + 8, y + len * .67]], 'rgb(252 255 255 / .70)', 2);
      }
    }
    c.restore();
    c.strokeStyle = 'rgb(37 86 126 / .48)';
    c.lineWidth = 6;
    c.stroke(this.ice);
    c.strokeStyle = 'rgb(241 255 255 / .72)';
    c.lineWidth = 2;
    c.stroke(this.ice);
    c.restore();

    for (let r = Math.max(0, Math.floor((y0 - 125) / CELL)); r < this.map.length && r * CELL < y0 + STRIP + 100; r++) {
      const row = this.map[r]!;
      const y = r * CELL;
      for (let i = 0; i < row.length;) {
        const ch = row[i]!;
        if (!LEDGES.test(ch) || this.gone.has(r * HANGON_COLS + i)) { i++; continue; }
        let end = i + 1;
        while (row[end] === ch && !this.gone.has(r * HANGON_COLS + end)) end++;
        this.ledge(c, i * CELL, end * CELL, y, ch);
        i = end;
      }
    }
    for (const { x, y } of this.camps) {
      if (y < y0 - 10 || y > y0 + STRIP + 100) continue;
      tent(c, x - 130, y - 1);
      tent(c, x + 94, y - 1);
      flag(c, x + 45, y, 53);
    }
    if (peak >= y0 && peak < y0 + STRIP + 100) flag(c, 404, peak, 92);
    for (let i = 0; i < 9; i++) {
      const x = i < 5 ? i * 30 + 7 : WALL - (i - 4) * 28;
      pine(c, x, this.base + 18 + noise(i) * 25, 71 + noise(i + 10) * 76);
    }
  }

  private ledge(c: Brush, left: number, right: number, y: number, kind: string) {
    const wide = right - left;
    const x = left + 2, e = right - 2;
    const accent = kind === '~' ? '#a67c7a' : '#7886a4';
    shape(c, [[x, y + 2], [e, y + 2], [e - 5, y + 15], [e - wide * .19, y + 25], [x + wide * .52, y + 29], [x + wide * .15, y + 19]], '#42455e');
    shape(c, [[x, y], [e, y], [e - 11, y + 13], [x + wide * .69, y + 17], [x + wide * .44, y + 23], [x + 8, y + 13]], accent);
    c.beginPath();
    c.moveTo(left, y + 6);
    c.quadraticCurveTo(left - 3, y + 2, left + 6, y);
    c.lineTo(right - 5, y);
    c.quadraticCurveTo(right + 2, y + 1, right, y + 6);
    for (let u = right; u > left; u -= 21) c.quadraticCurveTo(u - 10, y + 4 + noise(u + y) * 10, Math.max(left, u - 21), y + 6);
    c.fillStyle = kind === '~' ? '#edc9b5' : '#e9f5fa';
    c.fill();
    if (kind === '~') {
      for (let u = left + 16; u < right; u += 36) line(c, [[u, y], [u + 4, y + 7], [u - 3, y + 12], [u + 2, y + 19]], '#805e66', 2.4);
    }
  }
}
