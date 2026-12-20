// render.js — painting the dusk valley: aurora sky, fjord, river, patchwork
// fields, harbour town, postal rings, the lit home strip and the mail plane
// herself (chase view and cockpit view). Pure canvas 2.5D projection:
// world metres (x lateral, y altitude, z down-valley) -> screen pixels.

import { RUNWAY, buildBoats, buildClouds, buildPines, buildTown, hash2, riverCenter, terrainHeight } from './world.js';

const TOWN = buildTown();
const PINES = buildPines();
const BOATS = buildBoats();
const CLOUDS = buildClouds();

// Camera rides behind and above the plane, lagging its lateral move so the
// airframe visibly banks across the frame instead of pinning to centre.
export function makeCamera(f, W, H) {
  return {
    x: f.x * 0.68, y: f.y + 17, z: f.z - 98,
    cx: W / 2, horizon: H * 0.44 + f.pitch * H * 0.16, f: H * 1.18, W, H,
  };
}

function project(cam, x, y, z) {
  const dz = z - cam.z;
  if (dz < 6) return null;
  const s = cam.f / dz;
  return { x: cam.cx + (x - cam.x) * s, y: cam.horizon + (cam.y - y) * s, s, dz };
}

function poly(ctx, pts, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath(); ctx.fill();
}

// ---------------------------------------------------------------- sky
export function drawSky(ctx, W, H, t, sortie) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
  g.addColorStop(0, sortie === 2 ? '#070b2e' : '#141b4a');
  g.addColorStop(0.42, '#3a2d63');
  g.addColorStop(0.72, '#9c4a6d');
  g.addColorStop(0.94, '#f2a65e');
  g.addColorStop(1, '#ffd98a');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Stars pricking through the upper sky.
  for (let i = 0; i < 150; i++) {
    const sx = hash2(i, 7) * W, sy = hash2(i, 8) * H * 0.42;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 1.4 + i));
    ctx.fillStyle = `rgba(255,250,230,${(0.75 - sy / H) * tw})`;
    ctx.fillRect(sx, sy, hash2(i, 9) > 0.85 ? 2.4 : 1.4, 1.4);
  }

  // Aurora curtains: layered sine ribbons, green into violet, slow shimmer.
  for (let band = 0; band < 3; band++) {
    ctx.beginPath();
    const baseY = 44 + band * 46;
    for (let x = -40; x <= W + 40; x += 26) {
      const y = baseY + Math.sin(x / 260 + t * 0.22 + band * 1.6) * 34
              + Math.sin(x / 97 - t * 0.13 + band) * 13;
      if (x === -40) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let x = W + 40; x >= -40; x -= 26) {
      const y = baseY + 96 + band * 30 + Math.sin(x / 260 + t * 0.22 + band * 1.6) * 34
              + Math.sin(x / 97 - t * 0.13 + band) * 13;
      ctx.lineTo(x, y);
    }
    ctx.closePath();
    const ag = ctx.createLinearGradient(0, baseY, 0, baseY + 150);
    ag.addColorStop(0, 'rgba(110,255,190,0)');
    ag.addColorStop(0.35, `rgba(96,255,178,${0.20 - band * 0.045})`);
    ag.addColorStop(0.75, `rgba(120,140,255,${0.13 - band * 0.03})`);
    ag.addColorStop(1, 'rgba(160,90,255,0)');
    ctx.fillStyle = ag;
    ctx.fill();
  }

  // Low sun over the fjord mouth, with a soft halo.
  const sunX = W * 0.30, sunY = H * 0.435;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 260);
  halo.addColorStop(0, 'rgba(255,214,140,0.85)');
  halo.addColorStop(0.25, 'rgba(255,170,90,0.38)');
  halo.addColorStop(1, 'rgba(255,150,80,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 280, sunY - 280, 560, 560);
  ctx.fillStyle = '#ffe9b8';
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff7dd';
  ctx.beginPath(); ctx.arc(sunX, sunY, 27, 0, Math.PI * 2); ctx.fill();
}

// ---------------------------------------------------------------- terrain
const X_BINS = [-1500, -980, -700, -500, -380, -285, -205, -130, -62, 0, 62, 130, 205, 285, 380, 500, 700, 980, 1500];
const FIELD = ['#4d7c3f', '#6f9a44', '#a8a04c', '#7fa653', '#557f46', '#c2a355', '#64904a'];

function stripColor(xMid, zMid, seg) {
  if (xMid < -430) { // fjord water catching the sunset, smooth bands only
    return '#37456f';
  }
  const ax = Math.abs(xMid);
  const h = terrainHeight(xMid, zMid);
  if (h > 260) return '#6a6e8c';                                             // high rock
  if (h > 150) return '#4c5a68';                                             // bare shoulder
  if (ax > 400) return Math.floor(zMid / 720) % 2 ? '#33523c' : '#2e4a38';   // pine shoulder
  if (ax > 290) return '#41663e';                                            // meadow edge
  const field = FIELD[Math.floor(hash2(seg * 3, Math.floor(zMid / 340)) * FIELD.length)];
  return field;
}

// Ground as far-to-near quad strips across the valley cross-section; the
// river, runway and shore details are painted into the same pass.
export function drawTerrain(ctx, cam, t) {
  const zNear = Math.max(0, Math.floor((cam.z + 40) / 60) * 60);
  const zFar = cam.z + 3300;
  for (let z = zFar; z > zNear; z -= 60) {
    const z2 = z - 60;
    for (let i = 0; i < X_BINS.length - 1; i++) {
      const x1 = X_BINS[i], x2 = X_BINS[i + 1];
      const p1 = project(cam, x1, terrainHeight(x1, z), z);
      const p2 = project(cam, x2, terrainHeight(x2, z), z);
      const p3 = project(cam, x2, terrainHeight(x2, z2), z2);
      const p4 = project(cam, x1, terrainHeight(x1, z2), z2);
      if (!p1 || !p2 || !p3 || !p4) continue;
      if (p3.y < cam.horizon - 4 && p4.y < cam.horizon - 4 && Math.abs((x1 + x2) / 2) < 300) continue;
      poly(ctx, [p1, p2, p3, p4], stripColor((x1 + x2) / 2, z, i));
      // Snow dusting on the highest facets.
      if (terrainHeight((x1 + x2) / 2, z) > 355) {
        poly(ctx, [p1, p2, p3, p4], 'rgba(232,236,252,0.42)');
      }
    }
    // River ribbon over the fields.
    const rc1 = riverCenter(z), rc2 = riverCenter(z2);
    const r1 = project(cam, rc1 - 34, 0.6, z), r2 = project(cam, rc1 + 34, 0.6, z);
    const r3 = project(cam, rc2 + 34, 0.6, z2), r4 = project(cam, rc2 - 34, 0.6, z2);
    if (r1 && r2 && r3 && r4) {
      poly(ctx, [r1, r2, r3, r4], hash2(Math.floor(z / 60), 5) > 0.7 ? '#8a7ba6' : '#4a5f96');
    }
    // Home strip: asphalt, threshold bars, centreline and edge lamps.
    if (z > RUNWAY.z0 - 60 && z < RUNWAY.z1 + 60) {
      const hw = RUNWAY.halfWidth;
      const a = project(cam, -hw, 0.8, z), b = project(cam, hw, 0.8, z);
      const c = project(cam, hw, 0.8, z2), d = project(cam, -hw, 0.8, z2);
      if (a && b && c && d) {
        poly(ctx, [a, b, c, d], '#3a3f4a');
        const seg = Math.floor(z / 60);
        if (seg % 2 === 0) {
          const cl1 = project(cam, -2.2, 1, z), cl2 = project(cam, 2.2, 1, z);
          const cl3 = project(cam, 2.2, 1, z2), cl4 = project(cam, -2.2, 1, z2);
          if (cl1 && cl2 && cl3 && cl4) poly(ctx, [cl1, cl2, cl3, cl4], '#f5ecd2');
        }
        for (const side of [-1, 1]) {
          const lamp = project(cam, side * (hw + 7), 3.2, z);
          if (lamp) {
            ctx.fillStyle = 'rgba(255,196,96,0.35)';
            ctx.beginPath(); ctx.arc(lamp.x, lamp.y, Math.max(2, 7 * lamp.s), 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffd98a';
            ctx.beginPath(); ctx.arc(lamp.x, lamp.y, Math.max(1.2, 2.6 * lamp.s), 0, Math.PI * 2); ctx.fill();
          }
        }
      }
    }
  }
}

// Boats, pines, town and clouds, far-to-near within each family.
export function drawScenery(ctx, cam, t) {
  for (const boat of BOATS) {
    const p = project(cam, boat.x, 2, boat.z);
    if (!p || p.dz > 3200) continue;
    const w = boat.len * p.s, h = Math.max(2, 9 * p.s);
    ctx.fillStyle = `hsl(${boat.hue} 45% 32%)`;
    ctx.beginPath();
    ctx.moveTo(p.x - w / 2, p.y); ctx.lineTo(p.x + w / 2, p.y);
    ctx.lineTo(p.x + w / 3, p.y + h); ctx.lineTo(p.x - w / 3, p.y + h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,233,184,0.9)';
    ctx.fillRect(p.x - w * 0.12, p.y - h * 1.1, w * 0.24, h * 1.1);
  }

  for (const pine of PINES) {
    const base = terrainHeight(pine.x, pine.z);
    const p = project(cam, pine.x, base, pine.z);
    if (!p || p.dz > 2600 || p.dz < 30) continue;
    const h = pine.h * p.s, w = h * 0.42;
    ctx.fillStyle = pine.tone > 0.5 ? '#22402e' : '#1b3527';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h);
    ctx.lineTo(p.x + w / 2, p.y); ctx.lineTo(p.x - w / 2, p.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,190,120,0.20)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - h);
    ctx.lineTo(p.x + w / 2, p.y); ctx.lineTo(p.x, p.y);
    ctx.closePath(); ctx.fill();
  }

  for (const b of TOWN) {
    const p = project(cam, b.x, 0, b.z);
    if (!p || p.dz > 3000 || p.dz < 24) continue;
    const w = b.w * p.s, h = b.h * p.s, depth = b.d * p.s * 0.55;
    const x = p.x - w / 2, y = p.y - h;
    // Side wall, front wall, roof — dusk-lit harbour colours.
    ctx.fillStyle = `hsl(${b.hue} 32% 26%)`;
    ctx.beginPath();
    ctx.moveTo(x + w, y); ctx.lineTo(x + w + depth, y - depth * 0.5);
    ctx.lineTo(x + w + depth, p.y - depth * 0.5); ctx.lineTo(x + w, p.y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = b.lighthouse ? '#e8e2d4' : `hsl(${b.hue} 38% 38%)`;
    ctx.fillRect(x, y, w, h);
    if (b.lighthouse) {
      ctx.fillStyle = '#c4453c';
      ctx.fillRect(x, y + h * 0.22, w, h * 0.2);
      ctx.fillRect(x, y + h * 0.62, w, h * 0.2);
      const beam = 0.5 + 0.5 * Math.sin(t * 0.9);
      const grad = ctx.createLinearGradient(x + w / 2, y, x + w / 2 + 340, y - 60);
      grad.addColorStop(0, `rgba(255,240,190,${0.34 * beam})`);
      grad.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x + w / 2, y - 4);
      ctx.lineTo(x + w / 2 + 340, y - 84); ctx.lineTo(x + w / 2 + 340, y + 6);
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle = '#33304a';
    ctx.beginPath();
    ctx.moveTo(x - w * 0.06, y); ctx.lineTo(x + w / 2, y - h * 0.22);
    ctx.lineTo(x + w * 1.06, y); ctx.lineTo(x + w + depth, y - depth * 0.5);
    ctx.lineTo(x + w / 2 + depth * 0.6, y - h * 0.22 - depth * 0.4);
    ctx.closePath(); ctx.fill();
    // Lit windows: warm rectangles, denser on the tower.
    const cols = Math.max(1, Math.floor(w / 13)), rows = Math.max(1, Math.floor(h / 17));
    for (let cxI = 0; cxI < cols; cxI++) {
      for (let ry = 0; ry < rows; ry++) {
        if (hash2(cxI * 13 + ry * 7, Math.floor(b.z)) > b.lit) continue;
        ctx.fillStyle = hash2(ry, cxI) > 0.25 ? 'rgba(255,205,110,0.95)' : 'rgba(190,225,255,0.9)';
        ctx.fillRect(x + 4 + cxI * (w - 8) / cols, y + 6 + ry * (h - 10) / rows,
          Math.max(1.6, w / cols * 0.42), Math.max(2, h / rows * 0.44));
      }
    }
    if (b.tower) {
      ctx.fillStyle = '#ffe9b8';
      ctx.beginPath(); ctx.arc(x + w / 2, y - h * 0.16, Math.max(3, w * 0.2), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#33304a';
      ctx.font = `700 ${Math.max(8, w * 0.24)}px Georgia, serif`;
      ctx.textAlign = 'center';
      ctx.fillText('XII', x + w / 2, y - h * 0.16 + w * 0.09);
    }
  }

  for (const cloud of CLOUDS) {
    const drift = ((cloud.z - cam.z) % 9800 + 9800) % 9800;
    const p = project(cam, cloud.x, cloud.y, cam.z + drift);
    if (!p || drift > 3400 || drift < 60) continue;
    const w = cloud.w * p.s, h = w * 0.20;
    for (let i = 0; i < cloud.puff; i++) {
      const px = p.x + (i - (cloud.puff - 1) / 2) * w * 0.30;
      const py = p.y + Math.sin(i * 2.1) * h * 0.3;
      const grad = ctx.createRadialGradient(px, py - h * 0.2, 2, px, py, w * 0.34);
      grad.addColorStop(0, 'rgba(255,220,205,0.34)');
      grad.addColorStop(0.6, 'rgba(214,180,220,0.18)');
      grad.addColorStop(1, 'rgba(180,160,220,0)');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.ellipse(px, py, w * 0.34, h * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Postal rings: golden hoops with a mail pennant; the next ring pulses and
// carries a guide chevron so the objective reads instantly in a screenshot.
export function drawRings(ctx, cam, f, t) {
  const next = f.rings.find((r) => !r.taken && !r.missed);
  const sorted = [...f.rings].sort((a, b) => b.z - a.z);
  for (const ring of sorted) {
    if (ring.z < f.z - 40) continue;
    const p = project(cam, ring.x, ring.y, ring.z);
    if (!p || p.dz > 3400) continue;
    const r = ring.r * p.s;
    const isNext = ring === next;
    const pulse = isNext ? 1 + Math.sin(t * 4.2) * 0.05 : 1;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.scale(pulse, pulse);
    if (isNext) {
      const halo = ctx.createRadialGradient(0, 0, r * 0.6, 0, 0, r * 1.7);
      halo.addColorStop(0, 'rgba(255,205,96,0)');
      halo.addColorStop(0.75, 'rgba(255,205,96,0.30)');
      halo.addColorStop(1, 'rgba(255,205,96,0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(0, 0, r * 1.7, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = Math.max(2.5, r * 0.14);
    ctx.strokeStyle = ring.taken ? 'rgba(140,230,160,0.85)'
      : ring.missed ? 'rgba(150,150,165,0.45)' : '#ffc65c';
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
    ctx.lineWidth = Math.max(1.2, r * 0.05);
    ctx.strokeStyle = 'rgba(255,244,220,0.9)';
    ctx.beginPath(); ctx.arc(0, 0, r * 0.88, 0, Math.PI * 2); ctx.stroke();
    // Pennant flags around the hoop + envelope at its crown.
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + t * (isNext ? 0.7 : 0.15);
      const fx = Math.cos(a) * r, fy = Math.sin(a) * r;
      ctx.fillStyle = i % 2 ? '#e4574d' : '#fff4dc';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(a + 0.5) * r * 0.20, fy + Math.sin(a + 0.5) * r * 0.20);
      ctx.lineTo(fx + Math.cos(a - 0.5) * r * 0.20, fy + Math.sin(a - 0.5) * r * 0.20);
      ctx.closePath(); ctx.fill();
    }
    if (r > 26) {
      ctx.fillStyle = '#fff8e6';
      const ew = r * 0.52, eh = r * 0.34;
      ctx.fillRect(-ew / 2, -r - eh * 0.9, ew, eh);
      ctx.strokeStyle = '#b98a3c'; ctx.lineWidth = 2;
      ctx.strokeRect(-ew / 2, -r - eh * 0.9, ew, eh);
      ctx.beginPath();
      ctx.moveTo(-ew / 2, -r - eh * 0.9); ctx.lineTo(0, -r - eh * 0.35);
      ctx.lineTo(ew / 2, -r - eh * 0.9); ctx.stroke();
    }
    ctx.restore();
    if (isNext && p.dz < 1900) {
      ctx.fillStyle = '#ffe9b8';
      ctx.font = '700 19px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(`▼ ${ring.label} · ${Math.max(0, Math.round(ring.z - f.z))} m`, p.x, p.y - r - 34);
    }
  }
}

// ---------------------------------------------------------------- the plane
// Rear three-quarter chase view of the little high-wing mail plane: cream
// fuselage, crimson wings, spinning prop blur seen edge-on, lit nav lights,
// mail sacks in the open hatch and a scarf-streaming pilot silhouette.
export function drawPlaneChase(ctx, W, H, f, t) {
  const px = W / 2 + (f.x - f.x * 0.68) * 2.1 + f.bank * 26;
  const py = H * 0.60 - f.pitch * 60 + Math.sin(t * 2.3) * 3;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(f.bank * 0.92);

  // Exhaust puffs trail behind (drawn in screen space, oldest faintest).
  ctx.restore();
  for (const puff of f.trail) {
    const age = puff.age;
    if (age > 1.1) continue;
    ctx.fillStyle = `rgba(235,230,245,${0.20 * (1 - age / 1.1)})`;
    ctx.beginPath();
    ctx.arc(px - age * 14, py + 26 + age * 46, 5 + age * 22, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(f.bank * 0.92);
  ctx.scale(1.18, 0.76); // rear view: wide wing, short fuselage, never a rocket

  const wingSpan = 330, wingY = -16;
  // Far wing shading + main wing with crimson tips and cream roundels.
  const wingGrad = ctx.createLinearGradient(-wingSpan / 2, 0, wingSpan / 2, 0);
  wingGrad.addColorStop(0, '#8e2f2c'); wingGrad.addColorStop(0.5, '#c4453c');
  wingGrad.addColorStop(1, '#8e2f2c');
  ctx.fillStyle = wingGrad;
  ctx.beginPath();
  ctx.moveTo(-wingSpan / 2, wingY + 12);
  ctx.quadraticCurveTo(-wingSpan * 0.28, wingY - 16, -34, wingY - 10);
  ctx.lineTo(34, wingY - 10);
  ctx.quadraticCurveTo(wingSpan * 0.28, wingY - 16, wingSpan / 2, wingY + 12);
  ctx.quadraticCurveTo(wingSpan * 0.30, wingY + 20, 30, wingY + 16);
  ctx.lineTo(-30, wingY + 16);
  ctx.quadraticCurveTo(-wingSpan * 0.30, wingY + 20, -wingSpan / 2, wingY + 12);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(70,20,18,0.55)'; ctx.lineWidth = 2; ctx.stroke();
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#fff4dc';
    ctx.beginPath(); ctx.ellipse(side * wingSpan * 0.36, wingY + 1, 26, 8.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#2d4a7a';
    ctx.beginPath(); ctx.ellipse(side * wingSpan * 0.36, wingY + 1, 15, 5, 0, 0, Math.PI * 2); ctx.fill();
    // Struts from fuselage to wing.
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(side * 16, 34); ctx.lineTo(side * wingSpan * 0.30, wingY + 8); ctx.stroke();
    // Navigation lights: port red, starboard green, strobing.
    const blink = Math.sin(t * 6) > 0.55 ? 1 : 0.45;
    ctx.fillStyle = side < 0 ? `rgba(255,70,60,${blink})` : `rgba(80,255,150,${blink})`;
    ctx.beginPath(); ctx.arc(side * (wingSpan / 2 - 4), wingY + 10, 6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = side < 0 ? 'rgba(255,70,60,0.25)' : 'rgba(80,255,150,0.25)';
    ctx.beginPath(); ctx.arc(side * (wingSpan / 2 - 4), wingY + 10, 15, 0, Math.PI * 2); ctx.fill();
  }

  // Tailplane + fin with the postal horn emblem.
  ctx.fillStyle = '#a83a34';
  ctx.beginPath();
  ctx.moveTo(-86, 66); ctx.quadraticCurveTo(0, 52, 86, 66);
  ctx.quadraticCurveTo(40, 80, 0, 78); ctx.quadraticCurveTo(-40, 80, -86, 66);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#c4453c';
  ctx.beginPath();
  ctx.moveTo(-7, 74); ctx.quadraticCurveTo(-9, 6, 4, -34);
  ctx.quadraticCurveTo(20, 4, 13, 74); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 21px Georgia, serif'; ctx.textAlign = 'center';
  ctx.fillText('✉', 3, 34);

  // Fuselage: cream teardrop with crimson cheatline, hatch and mail sacks.
  const body = ctx.createLinearGradient(-40, 0, 40, 0);
  body.addColorStop(0, '#c9b18c');
  body.addColorStop(0.45, '#f7ead0'); body.addColorStop(1, '#bfa67e');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.quadraticCurveTo(47, -52, 49, 6);
  ctx.quadraticCurveTo(47, 58, 16, 82);
  ctx.quadraticCurveTo(0, 90, -16, 82);
  ctx.quadraticCurveTo(-47, 58, -49, 6);
  ctx.quadraticCurveTo(-47, -52, 0, -64);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(90,64,40,0.5)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = '#c4453c';
  ctx.fillRect(-49, 22, 98, 9);
  // Open mail hatch with two canvas sacks.
  ctx.fillStyle = '#4a3826';
  ctx.beginPath(); ctx.ellipse(0, 52, 24, 15, 0, 0, Math.PI * 2); ctx.fill();
  for (const side of [-1, 1]) {
    ctx.fillStyle = side < 0 ? '#d8c39a' : '#c9ae7e';
    ctx.beginPath(); ctx.ellipse(side * 11, 50, 13, 11, side * 0.3, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6f45'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(side * 11, 50, 13, 11, side * 0.3, 0, Math.PI * 2); ctx.stroke();
  }
  // Canopy glass with pilot + streaming scarf.
  const glass = ctx.createLinearGradient(0, -62, 0, -8);
  glass.addColorStop(0, '#bfe3ff'); glass.addColorStop(0.55, '#5f86b8'); glass.addColorStop(1, '#33507c');
  ctx.fillStyle = glass;
  ctx.beginPath();
  ctx.moveTo(0, -64);
  ctx.quadraticCurveTo(23, -54, 24, -16);
  ctx.quadraticCurveTo(13, -2, 0, -2);
  ctx.quadraticCurveTo(-13, -2, -24, -16);
  ctx.quadraticCurveTo(-23, -54, 0, -64);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(40,32,44,0.92)';
  ctx.beginPath(); ctx.arc(0, -30, 12.5, 0, Math.PI * 2); ctx.fill();       // helmet
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(0, -24, 8, 0, Math.PI * 2); ctx.fill();           // face shade
  ctx.strokeStyle = '#e4574d'; ctx.lineWidth = 6; ctx.lineCap = 'round';    // scarf
  ctx.beginPath();
  ctx.moveTo(-6, -16);
  ctx.quadraticCurveTo(-26 - Math.sin(t * 9) * 7, 2, -20 - Math.sin(t * 7.3) * 10, 30);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.5)';
  ctx.beginPath(); ctx.ellipse(-13, -46, 7, 15, 0.5, 0, Math.PI * 2); ctx.fill();
  // Fixed gear legs + spats peeking below.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#5a4632'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(side * 18, 66); ctx.lineTo(side * 34, 96); ctx.stroke();
    ctx.fillStyle = '#8e2f2c';
    ctx.beginPath(); ctx.ellipse(side * 36, 100, 13, 8, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Cockpit view furniture: nose, spinning prop disc and the glareshield;
// the big lit gauges themselves come from hud.js.
export function drawCockpit(ctx, W, H, f, t) {
  // Prop disc + blades ahead of the nose.
  const nx = W / 2 + f.bank * 30, ny = H * 0.58 - f.pitch * 70;
  const disc = ctx.createRadialGradient(nx, ny, 10, nx, ny, 150);
  disc.addColorStop(0, 'rgba(240,235,225,0.04)');
  disc.addColorStop(0.82, 'rgba(240,235,225,0.16)');
  disc.addColorStop(0.97, 'rgba(240,235,225,0.38)');
  disc.addColorStop(1, 'rgba(240,235,225,0)');
  ctx.fillStyle = disc;
  ctx.beginPath(); ctx.arc(nx, ny, 150, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(nx, ny);
  ctx.rotate(t * (14 + f.throttle * 26));
  ctx.fillStyle = 'rgba(52,40,30,0.55)';
  for (let i = 0; i < 2; i++) {
    ctx.rotate(Math.PI);
    ctx.beginPath(); ctx.ellipse(0, -118, 13, 62, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  // Engine cowling sweeping down from the spinner.
  const cowl = ctx.createLinearGradient(nx - 150, 0, nx + 150, 0);
  cowl.addColorStop(0, '#9c352f'); cowl.addColorStop(0.5, '#d1554a'); cowl.addColorStop(1, '#8e2f2c');
  ctx.fillStyle = cowl;
  ctx.beginPath();
  ctx.moveTo(nx - 24, ny - 6);
  ctx.quadraticCurveTo(nx - 96, ny + 70, nx - 128, H * 0.84);
  ctx.lineTo(nx + 128, H * 0.84);
  ctx.quadraticCurveTo(nx + 96, ny + 70, nx + 24, ny - 6);
  ctx.quadraticCurveTo(nx, ny + 22, nx - 24, ny - 6);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(255,244,220,0.85)';
  ctx.fillRect(nx - 92, ny + 74, 184, 7);
  ctx.fillStyle = '#f7ead0';
  ctx.beginPath(); ctx.ellipse(nx, ny, 24, 17, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c9973f';
  ctx.beginPath(); ctx.arc(nx, ny, 8, 0, Math.PI * 2); ctx.fill();
  // Wing roots at the frame edges.
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#a83a34';
    ctx.beginPath();
    ctx.moveTo(side < 0 ? 0 : W, H * 0.70);
    ctx.lineTo(side < 0 ? 300 : W - 300, H * 0.80);
    ctx.lineTo(side < 0 ? 330 : W - 330, H * 0.88);
    ctx.lineTo(side < 0 ? 0 : W, H * 0.86);
    ctx.closePath(); ctx.fill();
  }
  // Glareshield + windscreen frame.
  ctx.fillStyle = '#241a20';
  ctx.beginPath();
  ctx.moveTo(0, H);
  ctx.lineTo(0, H * 0.80);
  ctx.quadraticCurveTo(W / 2, H * 0.70, W, H * 0.80);
  ctx.lineTo(W, H);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(201,151,63,0.65)'; ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.80);
  ctx.quadraticCurveTo(W / 2, H * 0.70, W, H * 0.80);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(30,24,34,0.9)'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(6, H * 0.82); ctx.lineTo(W * 0.16, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(W - 6, H * 0.82); ctx.lineTo(W * 0.84, 0); ctx.stroke();
}
