// hud.js — the lit instrument panel: airspeed, altimeter and compass gauges
// with amber backlight, fuel and hull bars, score, rings and the sortie clock.
// Drawn on the same canvas as the world, always readable at screenshot size.

import { KNOTS } from './flight.js';
import { SORTIES } from './world.js';

const AMBER = '#ffd98a';
const CREAM = '#fff4dc';

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// One backlit round gauge: brass rim, dark face, ticks, needle, label + value.
export function drawGauge(ctx, cx, cy, r, frac, label, value, danger) {
  const glow = ctx.createRadialGradient(cx, cy, r * 0.2, cx, cy, r * 1.35);
  glow.addColorStop(0, 'rgba(255,196,96,0.34)');
  glow.addColorStop(1, 'rgba(255,196,96,0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(cx, cy, r * 1.35, 0, Math.PI * 2); ctx.fill();

  ctx.fillStyle = '#2a1d12';
  ctx.beginPath(); ctx.arc(cx, cy, r + 5, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#c9973f'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r + 4, 0, Math.PI * 2); ctx.stroke();
  const face = ctx.createRadialGradient(cx, cy - r * 0.3, r * 0.1, cx, cy, r);
  face.addColorStop(0, '#26304d'); face.addColorStop(1, '#10182e');
  ctx.fillStyle = face;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();

  const a0 = Math.PI * 0.78, a1 = Math.PI * 2.22;
  for (let i = 0; i <= 10; i++) {
    const a = a0 + (a1 - a0) * (i / 10);
    const inner = i % 5 === 0 ? r * 0.74 : r * 0.83;
    ctx.strokeStyle = danger && i >= 8 ? '#ff7a5c' : 'rgba(255,244,220,0.85)';
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.6;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(a) * inner, cy + Math.sin(a) * inner);
    ctx.lineTo(cx + Math.cos(a) * r * 0.93, cy + Math.sin(a) * r * 0.93);
    ctx.stroke();
  }
  const na = a0 + (a1 - a0) * Math.max(0, Math.min(1, frac));
  ctx.strokeStyle = '#ffb347'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - Math.cos(na) * r * 0.18, cy - Math.sin(na) * r * 0.18);
  ctx.lineTo(cx + Math.cos(na) * r * 0.82, cy + Math.sin(na) * r * 0.82);
  ctx.stroke();
  ctx.fillStyle = '#e8b34b';
  ctx.beginPath(); ctx.arc(cx, cy, 6, 0, Math.PI * 2); ctx.fill();

  ctx.textAlign = 'center';
  ctx.fillStyle = AMBER;
  ctx.font = `700 ${Math.round(r * 0.30)}px Georgia, serif`;
  ctx.fillText(value, cx, cy + r * 0.52);
  ctx.fillStyle = 'rgba(255,244,220,0.78)';
  ctx.font = `600 ${Math.round(r * 0.21)}px Georgia, serif`;
  ctx.fillText(label, cx, cy + r * 0.78);
}

// Compass ribbon across the top: heading tape with cardinal letters.
export function drawCompass(ctx, W, heading) {
  const w = 430, x = (W - w) / 2, y = 16;
  ctx.fillStyle = 'rgba(10,14,30,0.62)';
  roundRect(ctx, x, y, w, 44, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.55)'; ctx.lineWidth = 1.5;
  roundRect(ctx, x, y, w, 44, 12); ctx.stroke();
  ctx.save();
  roundRect(ctx, x, y, w, 44, 12); ctx.clip();
  ctx.textAlign = 'center';
  for (let d = -70; d <= 70; d += 5) {
    const deg = ((Math.round(heading / 5) * 5 + d) % 360 + 360) % 360;
    const px = W / 2 + (d - (heading - Math.round(heading / 5) * 5)) * 3.1;
    if (deg % 45 === 0) {
      ctx.fillStyle = deg === 0 ? '#ffd98a' : CREAM;
      ctx.font = '700 19px Georgia, serif';
      ctx.fillText({ 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[deg], px, y + 29);
    } else if (deg % 15 === 0) {
      ctx.fillStyle = 'rgba(255,244,220,0.75)';
      ctx.font = '600 13px Georgia, serif';
      ctx.fillText(String(deg).padStart(3, '0'), px, y + 28);
    } else {
      ctx.fillStyle = 'rgba(255,244,220,0.4)';
      ctx.fillRect(px - 1, y + 30, 2, 8);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + 44); ctx.lineTo(W / 2 + 8, y + 44); ctx.lineTo(W / 2, y + 56);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = CREAM;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText(`HDG ${String(Math.round(((heading % 360) + 360) % 360)).padStart(3, '0')}°`, W / 2, y + 78);
}

function bar(ctx, x, y, w, label, frac, color) {
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,244,220,0.85)';
  ctx.font = '700 14px Georgia, serif';
  ctx.fillText(label, x, y - 6);
  ctx.fillStyle = 'rgba(10,14,30,0.66)';
  roundRect(ctx, x, y, w, 15, 7); ctx.fill();
  ctx.fillStyle = color;
  if (frac > 0.01) { roundRect(ctx, x + 2, y + 2, (w - 4) * Math.min(1, frac), 11, 5); ctx.fill(); }
  ctx.strokeStyle = 'rgba(255,217,138,0.5)'; ctx.lineWidth = 1.2;
  roundRect(ctx, x, y, w, 15, 7); ctx.stroke();
}

// Full HUD for chase and cockpit views. big=true enlarges the panel (cockpit).
export function drawHud(ctx, W, H, f, big = false) {
  drawCompass(ctx, W, f.heading);
  const r = big ? 74 : 60;
  const cy = H - (big ? 108 : 92);
  // Panel backing so instruments read as one lit dashboard.
  ctx.fillStyle = 'rgba(16,12,20,0.55)';
  roundRect(ctx, 22, cy - r - 26, r * 6 + 252, r * 2 + 44, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(201,151,63,0.45)'; ctx.lineWidth = 1.5;
  roundRect(ctx, 22, cy - r - 26, r * 6 + 252, r * 2 + 44, 22); ctx.stroke();

  drawGauge(ctx, 52 + r, cy, r, (f.speed * KNOTS) / 220, 'KNOTS',
    String(Math.round(f.speed * KNOTS)), f.speed < 36);
  drawGauge(ctx, 72 + r * 3, cy, r, f.y / 600, 'ALT FT',
    String(Math.round(f.y * 3.281 / 10) * 10), f.y < 60);
  // Vertical-speed / throttle gauge doubles as the engine instrument.
  drawGauge(ctx, 92 + r * 5, cy, r, f.throttle, 'THROTTLE',
    `${Math.round(f.throttle * 100)}%`, false);

  const bx = 128 + r * 6;
  bar(ctx, bx, cy - r + 26, 118, 'FUEL', f.fuel / 100, f.fuel < 22 ? '#ff7a5c' : '#ffc65c');
  bar(ctx, bx, cy - r + 78, 118, 'HULL', f.hull / 100, f.hull < 40 ? '#ff7a5c' : '#8fe3a8');

  // Score block, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(10,14,30,0.62)';
  roundRect(ctx, W - 292, 16, 270, 104, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)';
  roundRect(ctx, W - 292, 16, 270, 104, 14); ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.font = '700 30px Georgia, serif';
  ctx.fillText(f.score.toLocaleString('en-US'), W - 40, 56);
  ctx.fillStyle = CREAM;
  ctx.font = '600 17px Georgia, serif';
  const total = SORTIES[f.sortie].rings;
  ctx.fillText(`✉ rings ${f.ringsHit}/${total}   combo ×${f.combo}`, W - 40, 84);
  const mm = Math.floor(f.t / 60), ss = Math.floor(f.t % 60);
  ctx.fillText(`${SORTIES[f.sortie].name.split('—')[0].trim()} · ${mm}:${String(ss).padStart(2, '0')}`, W - 40, 108);

  // Next-ring / runway guidance, top left.
  const next = f.rings.find((ring) => !ring.taken && !ring.missed);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(10,14,30,0.62)';
  roundRect(ctx, 22, 16, 300, 76, 14); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.5)';
  roundRect(ctx, 22, 16, 300, 76, 14); ctx.stroke();
  ctx.fillStyle = AMBER;
  ctx.font = '700 19px Georgia, serif';
  if (next) {
    ctx.fillText(`◎ ${next.label}`, 40, 48);
    ctx.fillStyle = CREAM; ctx.font = '600 16px Georgia, serif';
    ctx.fillText(`${Math.max(0, Math.round(next.z - f.z))} m ahead · ring at ${Math.round(next.y * 3.281)} ft`, 40, 74);
  } else {
    ctx.fillText('▬ Home strip ahead', 40, 48);
    ctx.fillStyle = CREAM; ctx.font = '600 16px Georgia, serif';
    ctx.fillText('Slow below 135 kt, sink gently, centre her.', 40, 74);
  }

  // Centre message toast (ring results, warnings).
  if (f.messageT > 0 && f.message) {
    ctx.globalAlpha = Math.min(1, f.messageT);
    ctx.textAlign = 'center';
    ctx.font = '700 30px Georgia, serif';
    ctx.fillStyle = 'rgba(8,10,24,0.55)';
    const tw = ctx.measureText(f.message).width + 56;
    roundRect(ctx, W / 2 - tw / 2, 128, tw, 52, 16); ctx.fill();
    ctx.fillStyle = '#ffe9b8';
    ctx.fillText(f.message, W / 2, 164);
    ctx.globalAlpha = 1;
  }
  // Stall warning.
  if (f.mode === 'flying' && f.speed < 34 && f.y > 40) {
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff8a6b';
    ctx.font = '700 24px Georgia, serif';
    ctx.fillText('⚠ STALL — nose down, throttle up', W / 2, 212);
  }
}
