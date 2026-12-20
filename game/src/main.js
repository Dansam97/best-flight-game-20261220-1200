// main.js — Aurora Mail Run: game loop, keyboard + mouse controls, title /
// pause / end screens, camera choice (chase or cockpit) and deterministic
// ?shot= poses the maker uses for screenshots. All rules live in flight.js,
// all painting in render.js + hud.js, all sound in audio.js.

import { MailAudio } from './audio.js';
import { newFlight, stepFlight } from './flight.js';
import { drawHud } from './hud.js';
import { drawCockpit, drawPlaneChase, drawRings, drawScenery, drawSky, drawTerrain, makeCamera } from './render.js';
import { SORTIES } from './world.js';

const canvas = document.getElementById('sky');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const audio = new MailAudio();

let flight = newFlight(0);
let view = 'chase';           // 'chase' | 'cockpit' (C toggles)
let clock = 0;                // wall-clock seconds for sky/aurora animation
const keys = new Set();
const mouse = { x: 0, y: 0, active: false, down: false };

// ------------------------------------------------------------ shot poses
// ?shot=cover|title|cockpit|landed poses a fixed, real game state so the
// maker's screenshots are deterministic renders of the actual game.
const shot = new URLSearchParams(location.search).get('shot');
function poseForShot(name) {
  if (name === 'cover') {
    flight = newFlight(0);
    Object.assign(flight, { mode: 'flying', x: 34, y: 196, z: 1560, speed: 66,
      throttle: 0.72, bank: 0.34, pitch: 0.10, heading: 11, fuel: 81, hull: 100,
      score: 1240, combo: 2, bestCombo: 2, ringsHit: 1, t: 41,
      message: 'Kestrel Ford mail away! +260', messageT: 2 });
    flight.rings[0].taken = true;
    flight.rings[1].x = 72; flight.rings[1].y = 208; flight.rings[1].z = 2050;
    clock = 6.4;
  } else if (name === 'cockpit') {
    flight = newFlight(1);
    Object.assign(flight, { mode: 'flying', x: -18, y: 152, z: 6120, speed: 54,
      throttle: 0.48, bank: -0.16, pitch: -0.06, heading: -6, fuel: 47, hull: 92,
      score: 3980, combo: 4, bestCombo: 5, ringsHit: 8, t: 112,
      message: 'Last ring, then the home strip', messageT: 2 });
    flight.rings.forEach((r, i) => { if (i < 8) r.taken = true; });
    flight.rings[8].x = 30; flight.rings[8].y = 168;
    view = 'cockpit';
    clock = 11.2;
  } else if (name === 'landed') {
    flight = newFlight(0);
    Object.assign(flight, { mode: 'landed', x: 4, y: 3, z: 7980, speed: 0,
      throttle: 0, bank: 0, pitch: 0, heading: 0, fuel: 38, hull: 100,
      score: 4860, combo: 5, bestCombo: 6, ringsHit: 6, t: 138,
      landingGrade: 'S — butter on the boards',
      endReason: 'S — butter on the boards. Landing +1200, fuel +228, time +96.' });
    flight.rings.forEach((r, i) => { if (i < 6) r.taken = true; else r.missed = true; });
    clock = 17.8;
  } else if (name === 'title') {
    flight = newFlight(0);
    Object.assign(flight, { x: 0, y: 215, z: 1180, speed: 62, throttle: 0.66,
      bank: 0.22, pitch: 0.06, heading: 8 });
    clock = 3.1;
  }
}
if (shot) poseForShot(shot);

// ------------------------------------------------------------ input
addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  keys.add(e.code);
  audio.start();
  if (e.code === 'Enter' || e.code === 'Space') advance();
  if (e.code === 'KeyP' || e.code === 'Escape') togglePause();
  if (e.code === 'KeyC') view = view === 'chase' ? 'cockpit' : 'chase';
  if (e.code === 'KeyM') audio.toggleMute();
  if (e.code === 'KeyR' && flight.mode !== 'title') restartSortie();
  if (e.code === 'Digit1') startSortie(0);
  if (e.code === 'Digit2') startSortie(1);
  if (e.code === 'Digit3') startSortie(2);
});
addEventListener('keyup', (e) => keys.delete(e.code));

canvas.addEventListener('pointermove', (e) => {
  const rect = canvas.getBoundingClientRect();
  mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
  mouse.y = ((e.clientY - rect.top) / rect.height) * 2 - 1;
  mouse.active = true;
});
canvas.addEventListener('pointerdown', () => { mouse.down = true; audio.start(); advance(); });
addEventListener('pointerup', () => { mouse.down = false; });
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  flight.throttle = Math.max(0, Math.min(1, flight.throttle - Math.sign(e.deltaY) * 0.07));
}, { passive: false });

function readInput() {
  const left = keys.has('ArrowLeft') || keys.has('KeyA');
  const right = keys.has('ArrowRight') || keys.has('KeyD');
  const up = keys.has('ArrowUp') || keys.has('KeyW');
  const down = keys.has('ArrowDown') || keys.has('KeyS');
  return {
    bank: (right ? 1 : 0) - (left ? 1 : 0),
    pitch: (up ? 1 : 0) - (down ? 1 : 0),
    throttleDelta: (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 1 : 0)
                 - (keys.has('ControlLeft') || keys.has('ControlRight') ? 1 : 0),
    brake: keys.has('Space') && flight.mode === 'flying',
    mouseBank: mouse.active && !keys.size ? mouse.x * 0.9 : 0,
    mousePitch: mouse.active && !keys.size ? -mouse.y * 0.75 : 0,
  };
}

// ------------------------------------------------------------ flow
function startSortie(index, keepScore = 0) {
  flight = newFlight(index, keepScore);
  flight.mode = 'flying';
  flight.message = `${SORTIES[index].name} — thread the golden rings!`;
  flight.messageT = 3.4;
}
function restartSortie() { startSortie(flight.sortie, 0); }
function togglePause() {
  if (flight.mode === 'flying') flight.mode = 'paused';
  else if (flight.mode === 'paused') flight.mode = 'flying';
}
// Enter / click: title -> fly; end screen -> next sortie or retry.
function advance() {
  if (shot) return;
  if (flight.mode === 'title') startSortie(0);
  else if (flight.mode === 'landed') {
    if (flight.sortie < 2) startSortie(flight.sortie + 1, flight.score);
    else { flight = newFlight(0); }
  } else if (flight.mode === 'crashed' || flight.mode === 'stranded') restartSortie();
  else if (flight.mode === 'paused') flight.mode = 'flying';
}

// ------------------------------------------------------------ screens
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(10,13,32,0.78)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = 'rgba(255,217,138,0.65)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 22); ctx.stroke();
}

function drawTitle() {
  panel(W / 2 - 430, 64, 860, 512);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 26px Georgia, serif';
  ctx.fillText('✉  THE FJORD POSTAL SERVICE PRESENTS  ✉', W / 2, 122);
  ctx.fillStyle = '#fff4dc';
  ctx.font = '700 84px Georgia, serif';
  ctx.fillText('Aurora Mail Run', W / 2, 208);
  ctx.fillStyle = '#ffc9a8';
  ctx.font = 'italic 600 25px Georgia, serif';
  ctx.fillText('Thread the golden rings, mind the crosswind, land the evening post.', W / 2, 250);

  ctx.fillStyle = '#fff4dc';
  ctx.font = '600 21px Georgia, serif';
  const lines = [
    '← → / A D or mouse — bank and turn        ↑ ↓ / W S — climb and dive',
    'Shift / Ctrl or mouse wheel — throttle        Space — air brake',
    'C — chase / cockpit view        P — pause        M — mute        R — restart',
    '',
    'Fly through every postal ring for points and combos, then put her',
    'down gently on the lamp-lit home strip before the tank runs dry.',
    'Three sorties: First Post · Fjord Crosswind · Aurora Final.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, W / 2, 308 + i * 33));

  const pulse = 0.72 + 0.28 * Math.sin(clock * 3.4);
  ctx.fillStyle = `rgba(255,217,138,${pulse})`;
  ctx.font = '700 30px Georgia, serif';
  ctx.fillText('Press ENTER or click to take off', W / 2, 548);
}

function drawEnd() {
  const won = flight.mode === 'landed';
  panel(W / 2 - 410, 118, 820, 440);
  ctx.textAlign = 'center';
  ctx.fillStyle = won ? '#a8eec0' : '#ffb09a';
  ctx.font = '700 58px Georgia, serif';
  ctx.fillText(won ? '✉ Post Delivered!' : 'The Post Is Delayed', W / 2, 200);
  ctx.fillStyle = '#fff4dc';
  ctx.font = '600 23px Georgia, serif';
  wrapText(flight.endReason, W / 2, 252, 720, 32);
  ctx.font = '700 34px Georgia, serif';
  ctx.fillStyle = '#ffd98a';
  ctx.fillText(`Score ${flight.score.toLocaleString('en-US')}`, W / 2, 356);
  ctx.fillStyle = '#fff4dc';
  ctx.font = '600 21px Georgia, serif';
  const total = SORTIES[flight.sortie].rings;
  ctx.fillText(`Rings ${flight.ringsHit}/${total} · best combo ×${flight.bestCombo} · ` +
    `fuel left ${Math.max(0, Math.round(flight.fuel))}% · hull ${Math.round(flight.hull)}%`, W / 2, 398);
  if (won && flight.sortie === 2) {
    ctx.fillStyle = '#a8eec0';
    ctx.font = '700 25px Georgia, serif';
    ctx.fillText('All three sorties flown — the fjord sleeps with its letters read. 🏆', W / 2, 446);
  }
  ctx.fillStyle = '#ffd98a';
  ctx.font = '700 26px Georgia, serif';
  ctx.fillText(won
    ? (flight.sortie < 2 ? 'Press ENTER for the next sortie' : 'Press ENTER to fly again')
    : 'Press ENTER to retry this sortie', W / 2, 508);
}

function wrapText(text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    if (ctx.measureText(`${line} ${word}`).width > maxWidth && line) {
      ctx.fillText(line, cx, yy); yy += lineHeight; line = word;
    } else line = line ? `${line} ${word}` : word;
  }
  if (line) ctx.fillText(line, cx, yy);
}

function drawPaused() {
  ctx.fillStyle = 'rgba(6,8,20,0.45)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#fff4dc';
  ctx.font = '700 54px Georgia, serif';
  ctx.fillText('Paused — kettle on', W / 2, H / 2 - 10);
  ctx.font = '600 23px Georgia, serif';
  ctx.fillText('P or ENTER to resume · R to restart the sortie', W / 2, H / 2 + 36);
}

// ------------------------------------------------------------ frame
function draw() {
  const cam = makeCamera(flight, W, H);
  if (flight.shake > 0) {
    cam.cx += (Math.random() - 0.5) * flight.shake * 16;
    cam.horizon += (Math.random() - 0.5) * flight.shake * 12;
  }
  drawSky(ctx, W, H, clock, flight.sortie);
  drawTerrain(ctx, cam, clock);
  drawScenery(ctx, cam, clock);
  drawRings(ctx, cam, flight, clock);

  if (view === 'cockpit' && flight.mode !== 'title') {
    drawCockpit(ctx, W, H, flight, clock);
    drawHud(ctx, W, H, flight, true);
  } else {
    drawPlaneChase(ctx, W, H, flight, clock);
    if (flight.mode !== 'title') drawHud(ctx, W, H, flight, false);
  }

  if (flight.mode === 'title') drawTitle();
  else if (flight.mode === 'paused') drawPaused();
  else if (['landed', 'crashed', 'stranded'].includes(flight.mode)) drawEnd();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!shot) {
    clock += dt;
    if (flight.mode === 'title') {
      // Gentle demo circuit behind the title panel.
      flight.z += flight.speed * dt;
      flight.x = Math.sin(clock * 0.35) * 90;
      flight.y = 215 + Math.sin(clock * 0.5) * 26;
      flight.bank = Math.cos(clock * 0.35) * 0.3;
      if (flight.z > 5600) flight.z = 500;
    } else {
      for (const event of stepFlight(flight, readInput(), dt)) audio.play(event);
    }
    audio.update(flight.throttle, flight.speed, flight.mode === 'flying');
  }
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
