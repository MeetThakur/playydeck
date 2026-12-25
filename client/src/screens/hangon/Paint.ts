
import { ClimberState, HANGON_CLIMBER_R as R, HANGON_ROPE, type HangOnFrame } from '@whoami/shared';
import { line, shape, VIEW, WALL } from './Mountain';

type Brush = CanvasRenderingContext2D;
type Climber = HangOnFrame['climbers'][number];
export const clamp = (v: number, low: number, high: number) => Math.max(low, Math.min(high, v));
const TAU = Math.PI * 2;

export function sky(c: Brush, top: number, height: number, altitude: number) {
  const y = altitude * .17;
  const tone = clamp(altitude / 1600, 0, 1);
  const g = c.createLinearGradient(0, 0, 0, height);
  g.addColorStop(0, tone > .7 ? '#729aba' : '#5e8ec1');
  g.addColorStop(1, tone > .7 ? '#c4ced4' : '#ffd8ae');
  c.fillStyle = g;
  c.fillRect(-20, 0, VIEW, height);
  c.fillStyle = '#fff0c5';
  c.beginPath();
  c.arc(633, 55 - y + Math.max(0, -top) * .45, 52, 0, TAU);
  c.fill();
  c.fillStyle = 'rgb(255 242 222 / .23)';
  c.beginPath();
  c.ellipse(633, 55 - y + Math.max(0, -top) * .45, 70, 69, 0, 0, TAU);
  c.fill();
  const ridge = height * .64 - y;
  shape(c, [[-20, ridge], [73, ridge - 79], [139, ridge - 28], [262, ridge - 142], [369, ridge - 32], [488, ridge - 92], [579, ridge - 30], [744, ridge - 123], [820, ridge - 68], [820, height], [-20, height]], '#91abc8');
  shape(c, [[161, ridge - 41], [262, ridge - 142], [342, ridge - 58], [291, ridge - 78], [269, ridge - 67], [247, ridge - 96], [225, ridge - 67]], '#e1e9ec');
  shape(c, [[684, ridge - 89], [744, ridge - 123], [798, ridge - 84], [754, ridge - 101], [737, ridge - 92], [727, ridge - 104]], '#dce7ea');
  const near = ridge + 114 + altitude * .08;
  shape(c, [[-20, near], [118, near - 91], [220, near - 53], [307, near - 72], [455, near + 36], [618, near - 110], [820, near - 23], [820, height], [-20, height]], '#798ea8');
}

export function storm(c: Brush, front: number, height: number, t: number, wind: number) {
  if (front > height + 4) return;
  const y = Math.max(-270, front);
  const gradient = c.createLinearGradient(0, y, 0, y + 185);
  gradient.addColorStop(0, '#414166');
  gradient.addColorStop(.36, '#303352');
  gradient.addColorStop(1, '#202641');
  c.fillStyle = gradient;
  c.beginPath();
  c.moveTo(-20, y + 44);
  for (let x = -20; x <= WALL + 20; x += 35) {
    const wave = Math.sin(x * .022 - t * (1.8 + wind)) * 11 + Math.sin(x * .008 + t) * 13;
    c.quadraticCurveTo(x + 10, y + 24 + wave, x + 35, y + 38 + wave);
  }
  c.lineTo(820, height + 20);
  c.lineTo(-20, height + 20);
  c.fill();
  for (let i = 0; i < 11; i++) {
    const x = ((i * 91 + t * (14 + 13 * wind)) % 995 + 995) % 995 - 80;
    c.fillStyle = i % 2 ? 'rgb(167 172 223 / .11)' : 'rgb(14 20 48 / .16)';
    c.beginPath();
    c.ellipse(x, y + 54 + (i * 23) % 108, 68, 27, -.14, 0, TAU);
    c.fill();
  }
  const flash = t % 6.8;
  if (flash > 6.53 && flash < 6.64) {
    const x = 220 + (Math.floor(t / 6.8) * 222) % 480;
    const bolt: [number, number][] = [[x, y + 44], [x - 28, y + 78], [x + 9, y + 74], [x - 21, y + 121], [x + 3, y + 91]];
    line(c, bolt, '#767cba', 10);
    line(c, bolt, '#dbddff', 3);
  }
}

export function snow(c: Brush, height: number, wind: number, t: number) {
  c.beginPath();
  for (let i = 0; i < 37; i++) {
    const speed = 1 + (i % 5) * .23;
    const x = ((i * 157 + t * (21 + wind * 168) * speed) % VIEW + VIEW) % VIEW - 20;
    const y = ((i * 83 + t * 44 * speed) % height + height) % height;
    c.moveTo(x, y);
    c.lineTo(x - (2 + wind * 22) * speed, y - (3 + Math.abs(wind) * 3) * speed);
  }
  c.lineWidth = 2.4;
  c.strokeStyle = 'rgb(235 251 255 / .61)';
  c.stroke();
}

export function rope(c: Brush, left: Climber, right: Climber, wind: number, t: number, caught: boolean) {
  const d = Math.hypot(right.x - left.x, right.y - left.y);
  const tight = caught || d > HANGON_ROPE * .945 ||
    ((left.state === ClimberState.FALL) !== (right.state === ClimberState.FALL) && d > 47);
  const mx = (left.x + right.x) / 2, my = (left.y + right.y) / 2;
  const sag = tight ? Math.sin(t * 62) * 1.5 : Math.min(36, (HANGON_ROPE - d) * .44);
  c.beginPath();
  c.moveTo(left.x, left.y + 4);
  c.quadraticCurveTo(mx + (tight ? 0 : wind * 16), my + 4 + sag, right.x, right.y + 4);
  c.strokeStyle = '#49243e';
  c.lineWidth = 9;
  c.stroke();
  c.strokeStyle = tight ? '#fff5a1' : '#ffcf5e';
  c.lineWidth = 5;
  c.stroke();
  c.setLineDash([2, 10]);
  c.lineWidth = 2;
  c.strokeStyle = '#fb8d49';
  c.stroke();
  c.setLineDash([]);
}

export function climberKit(c: Brush, x: number, y: number, grip: number, state: ClimberState, mine: boolean, color: string, stride: number, wind: number, t: number) {
  c.save();
  c.translate(x, y);
  const tired = grip < 27;
  const standing = state === ClimberState.STAND;
  const falling = state === ClimberState.FALL;
  const bracing = state === ClimberState.BRACE;
  const w = falling ? Math.sin(t * 23) : stride;
  const radius = R + (mine ? 13 : 9);
  if (mine) {
    c.lineWidth = 2.5;
    c.strokeStyle = '#fff2b5';
    c.beginPath();
    c.arc(0, 0, radius + 5, 0, TAU);
    c.stroke();
    shape(c, [[-7, -radius - 11], [7, -radius - 11], [0, -radius - 3]], '#fff1a1', '#44374e');
  }
  c.beginPath();
  c.arc(0, 0, radius, 0, TAU);
  c.lineWidth = mine ? 9 : 7;
  c.strokeStyle = '#252a48';
  c.stroke();
  if (grip > 0) {
    c.beginPath();
    c.arc(0, 0, radius, -Math.PI / 2, grip * TAU / 100 - Math.PI / 2);
    c.lineWidth = mine ? 5 : 4;
    c.strokeStyle = tired ? '#ff665f' : grip < 52 ? '#ffce6e' : '#b5ffcd';
    c.stroke();
  }
  if (tired || falling) {
    c.font = 'bold 18px sans-serif';
    c.textAlign = 'center';
    c.strokeStyle = '#352a49';
    c.lineWidth = 5;
    c.strokeText('!', radius + 7, -radius + 6);
    c.fillStyle = '#ffc2a2';
    c.fillText('!', radius + 7, -radius + 6);
  }

  const pull = falling ? 13 : standing ? 0 : 6;
  for (const side of [-1, 1]) {
    const armY = bracing ? -13 : standing ? 4 : -9 + w * side * pull;
    const armX = side * (falling ? 24 : 19);
    const footY = standing ? R - 2 : 19 + w * side * 4;
    line(c, [[side * 10, 3], [side * 16, 1], [armX, armY]], '#30273e', 8);
    line(c, [[side * 10, 3], [side * 16, 1], [armX, armY]], color, 4.8);
    line(c, [[armX, armY], [armX + side * 2, armY - 2]], bracing ? '#ffffff' : '#ffdd9b', 5);
    line(c, [[side * 6, 8], [side * 9, footY], [side * 13, footY]], '#262b46', 6);
    line(c, [[side * 11, footY - 2], [side * 14, footY - 2]], color, 2.3);
  }
  const scarfSide = wind < -.15 ? -1 : 1;
  const scarf = Math.abs(wind) * 14 + (falling ? w * 8 : Math.sin(t * 7) * 2);
  shape(c, [[4 * scarfSide, 6], [(19 + scarf) * scarfSide, 6 - 8 * Math.abs(wind)], [(17 + scarf) * scarfSide, 15 - 7 * Math.abs(wind)], [5 * scarfSide, 12]], '#ffb55d', '#773d54', 1.5);
  if (state === ClimberState.STUN) {
    for (let i = 0; i < 3; i++) {
      const a = i * TAU / 3 + t * 3;
      const sx = Math.cos(a) * 22, sy = -23 + Math.sin(a) * 6;
      shape(c, [[sx, sy - 5], [sx + 2, sy - 1], [sx + 6, sy], [sx + 2, sy + 2], [sx, sy + 6], [sx - 2, sy + 2], [sx - 6, sy], [sx - 2, sy - 1]], '#ffe483', '#814e59', 1);
    }
  }
  c.restore();
}

export function rock(c: Brush, x: number, y: number, t: number) {
  line(c, [[x + 7, y - 48], [x + 4, y - 18]], 'rgb(233 246 251 / .63)', 3);
  line(c, [[x - 10, y - 65], [x - 8, y - 22]], 'rgb(233 246 251 / .45)', 2);
  c.save();
  c.translate(x, y);
  c.rotate(t * 4);
  shape(c, [[-15, -6], [-5, -15], [7, -16], [17, -6], [12, 12], [0, 16], [-13, 8]], '#514762', '#252640', 3);
  shape(c, [[-15, -6], [-5, -15], [7, -16], [11, -7], [0, 3]], '#a494a0');
  c.restore();
}

export function rockWarning(c: Brush, x: number, progress: number) {
  c.save();
  c.translate(x, 7);
  shape(c, [[-24, 0], [24, 0], [24, 32], [0, 53], [-24, 32]], '#522f51', '#ffe1a0', 3.5);
  shape(c, [[-9, 14], [-4, 8], [6, 8], [11, 17], [5, 25], [-6, 24]], '#ffd281');
  line(c, [[-16, 32], [16, 32]], '#805476', 3);
  line(c, [[-16, 32], [-16 + progress * 32, 32]], '#ff9b6d', 3);
  c.restore();
}

export function rescueFlight(c: Brush, age: number, height: number, targetX: number, targetY: number) {
  const p = clamp(age / 3.5, 0, 1);
  const flareY = targetY - 26 - Math.min(age, 1.25) * 215;
  if (age < 1.5) {
    for (let i = 0; i < 10; i++) {
      const r = i / 10;
      c.fillStyle = 'rgba(255, 166, 114, ' + (1 - r) * .7 + ')';
      c.beginPath();
      c.arc(targetX + Math.sin(i + age * 5) * r * 12, flareY + i * 7, 11 - r * 6, 0, TAU);
      c.fill();
    }
    c.fillStyle = '#fff2be';
    c.beginPath();
    c.arc(targetX, flareY, 7, 0, TAU);
    c.fill();
  }
  if (age < .54) return;
  const rush = clamp((age - .54) / .9, 0, 1);
  const x = targetX + (1 - rush) ** 2 * 530;
  const y = clamp(targetY - 148, 80, height - 115) - Math.max(0, p - .64) * 400;
  line(c, [[x, y + 17], [targetX, targetY]], '#ffd88e', 3);
  c.save();
  c.translate(x, y);
  shape(c, [[-55, -22], [-27, -36], [24, -31], [45, -16], [89, -26], [105, -45], [115, -43], [107, -11], [48, 3], [20, 19], [-41, 17], [-58, 9]], '#f09661', '#4c3a56', 4);
  shape(c, [[-50, -18], [-27, -30], [-11, -27], [-14, -8], [-50, -6]], '#aee5f2', '#4c3a56', 3);
  line(c, [[-40, 31], [32, 31], [38, 26]], '#4c3a56', 6);
  line(c, [[-28, 18], [-18, 31], [24, 31], [20, 18]], '#4c3a56', 4);
  line(c, [[4, -32], [4, -48]], '#4c3a56', 5);
  const rot = 80 * Math.cos(age * 78);
  line(c, [[4 - rot, -49], [4 + rot, -49]], '#ffe9c5', 5);
  c.restore();
}
