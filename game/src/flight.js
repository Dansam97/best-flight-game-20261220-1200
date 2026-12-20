// flight.js — the mail plane itself: throttle, bank, pitch, crosswind, fuel,
// hull damage, ring scoring and the landing judgement. One step() per frame;
// render.js and hud.js only read the state this module owns.

import { RUNWAY, SORTIES, buildRings, terrainHeight } from './world.js';

export const KNOTS = 1.944; // m/s -> knots, for the airspeed gauge

export function newFlight(sortieIndex, keepScore = 0) {
  const s = SORTIES[sortieIndex];
  return {
    sortie: sortieIndex,
    mode: 'title',            // title | flying | paused | landed | crashed | stranded
    t: 0,                     // seconds airborne this sortie
    x: 0, y: 210, z: 0,       // metres: lateral, altitude, down-valley
    vx: 0, vy: 0,
    speed: 58,                // m/s along the valley
    throttle: 0.62,
    bank: 0, pitch: 0,        // radians, for the airframe drawing
    heading: 0,               // degrees, 0 = down-valley (north)
    fuel: s.fuel, hull: 100,
    score: keepScore, combo: 0, bestCombo: 0,
    rings: buildRings(sortieIndex),
    ringsHit: 0, message: '', messageT: 0,
    windPhase: Math.random() * 20,
    shake: 0, endReason: '', landingGrade: '',
    trail: [],                // exhaust puffs {x,y,z,age}
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: {bank:-1..1, pitch:-1..1, throttleDelta, brake, mouseBank, mousePitch}
// Returns event strings ('ring', 'miss', 'scrape', 'landed', 'crashed', 'dry')
// so main.js can play the matching synthesized sound exactly once.
export function stepFlight(f, input, dt) {
  const events = [];
  if (f.mode !== 'flying') return events;
  f.t += dt;
  f.messageT = Math.max(0, f.messageT - dt);

  // Throttle spools slowly; speed chases it, climbing bleeds speed, diving gains.
  f.throttle = clamp(f.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const targetSpeed = 26 + f.throttle * 74 - f.pitch * 16;
  f.speed += (targetSpeed - f.speed) * Math.min(1, dt * (input.brake ? 2.4 : 0.55));
  if (input.brake) f.speed = Math.max(24, f.speed - 26 * dt);

  // Bank from keys or mouse; the plane slides sideways and yaws into the turn.
  const wantBank = clamp(input.bank + input.mouseBank, -1, 1);
  f.bank += (wantBank * 0.85 - f.bank) * Math.min(1, dt * 5.2);
  const sortie = SORTIES[f.sortie];
  const gust = Math.sin(f.t * 0.45 + f.windPhase) * sortie.wind
             + Math.sin(f.t * 1.7 + f.windPhase * 2) * sortie.wind * 0.35;
  f.vx += (f.bank * 52 + gust - f.vx) * Math.min(1, dt * 1.9);
  f.heading = clamp(f.vx * 0.55, -38, 38);

  // Pitch: keys/mouse command a climb rate; too slow and the nose drops (stall).
  const wantPitch = clamp(input.pitch + input.mousePitch, -1, 1);
  f.pitch += (wantPitch * 0.42 - f.pitch) * Math.min(1, dt * 4.4);
  const stall = f.speed < 34 ? (34 - f.speed) * 0.55 : 0;
  const climb = f.pitch * f.speed * 0.62 - stall;
  f.vy += (climb - f.vy) * Math.min(1, dt * 3.4);

  const prevZ = f.z;
  f.x = clamp(f.x + f.vx * dt, -640, 640);
  f.y += f.vy * dt;
  f.z += f.speed * dt;
  if (f.y > 560) { f.y = 560; f.vy = Math.min(f.vy, 0); }

  // Fuel: full throttle drinks, gliding sips. Dry tank = glide to whatever is below.
  f.fuel -= dt * (0.32 + f.throttle * 0.95) * (100 / sortie.fuel) * 0.62;
  if (f.fuel <= 0 && f.throttle > 0) {
    f.fuel = 0; f.throttle = 0;
    f.message = 'Tank dry — glide her home!'; f.messageT = 3.2;
    events.push('dry');
  }

  // Postal rings: judged as the plane crosses each hoop's plane.
  for (const ring of f.rings) {
    if (ring.taken || ring.missed) continue;
    if (prevZ < ring.z && f.z >= ring.z) {
      const dx = f.x - ring.x, dy = f.y - ring.y;
      const dist = Math.hypot(dx, dy);
      if (dist <= ring.r) {
        ring.taken = true; f.ringsHit++; f.combo++;
        f.bestCombo = Math.max(f.bestCombo, f.combo);
        const centred = dist < ring.r * 0.38;
        const points = (centred ? 300 : 180) + f.combo * 40;
        f.score += points;
        f.message = centred ? `Bullseye at ${ring.label}! +${points}`
                            : `${ring.label} mail away! +${points}`;
        f.messageT = 2.4;
        events.push(centred ? 'bullseye' : 'ring');
      } else if (dist <= ring.r * 1.7) {
        ring.missed = true; f.combo = 0;
        f.message = `So close at ${ring.label}…`; f.messageT = 2.2;
        events.push('miss');
      } else {
        ring.missed = true; f.combo = 0;
        f.message = `${ring.label} ring missed`; f.messageT = 2.2;
        events.push('miss');
      }
    }
  }

  // Exhaust trail puffs, aged here so the renderer stays stateless.
  f.trail.push({ x: f.x, y: f.y - 2, z: f.z - 6, age: 0 });
  if (f.trail.length > 46) f.trail.shift();
  for (const p of f.trail) p.age += dt;
  f.shake = Math.max(0, f.shake - dt * 2.6);

  // Ground contact: the runway forgives a gentle arrival, terrain does not.
  const ground = terrainHeight(f.x, f.z);
  const overRunway = f.z >= RUNWAY.z0 && f.z <= RUNWAY.z1 && Math.abs(f.x) <= RUNWAY.halfWidth + 8;
  if (f.y <= ground + 3) {
    if (overRunway && ground === 0) {
      judgeLanding(f, events);
    } else if (f.vy > -7 && f.speed < 46 && ground === 0 && Math.abs(f.x) < 300) {
      // A rough field landing: survivable, costly, and the sortie ends there.
      f.hull -= 34; f.y = 3; f.shake = 1;
      endSortie(f, 'crashed', 'Down in a sheep meadow — mail soggy, pilot fine.');
      events.push('scrape');
    } else {
      f.hull = Math.max(0, f.hull - 100); f.shake = 1.4;
      endSortie(f, 'crashed', ground > 8 ? 'Into the mountainside. The fjord keeps the post.'
                                         : 'A hard arrival. The mail sacks burst.');
      events.push('crashed');
    }
  }
  if (f.z > RUNWAY.z1 + 700 && f.mode === 'flying') {
    endSortie(f, 'stranded', 'Past the far shore with nowhere to land.');
    events.push('miss');
  }
  return events;
}

// Landing judgement: alignment, sink rate and speed decide grade and bonus.
function judgeLanding(f, events) {
  const sink = -f.vy, offCentre = Math.abs(f.x);
  f.y = 3;
  if (sink > 13 || f.speed > 84) {
    f.hull = Math.max(0, f.hull - 70); f.shake = 1.3;
    endSortie(f, 'crashed', 'Slammed onto the strip — undercarriage folded.');
    events.push('crashed');
    return;
  }
  let grade = 'C — an arrival, technically', bonus = 250;
  if (sink < 4.5 && offCentre < 9 && f.speed < 58) { grade = 'S — butter on the boards'; bonus = 1200; }
  else if (sink < 7 && offCentre < 16 && f.speed < 68) { grade = 'A — tidy postal landing'; bonus = 800; }
  else if (sink < 10 && f.speed < 78) { grade = 'B — firm but fair'; bonus = 500; }
  const fuelBonus = Math.round(f.fuel) * 6;
  const timeBonus = Math.max(0, Math.round((SORTIES[f.sortie].par - f.t) * 8));
  f.score += bonus + fuelBonus + timeBonus;
  f.landingGrade = grade;
  endSortie(f, 'landed',
    `${grade}. Landing +${bonus}, fuel +${fuelBonus}, time +${timeBonus}.`);
  events.push('landed');
}

function endSortie(f, mode, reason) {
  f.mode = mode;
  f.endReason = reason;
}
