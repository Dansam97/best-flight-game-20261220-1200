// world.js — the fjord valley the mail plane flies: terrain height, river, town,
// pine stands, postal rings, the home runway and the three sorties (levels).
// Pure data + maths, no drawing: render.js paints what this module describes.

export const COURSE_END = 9200;          // metres of valley, start gate to far shore
export const RUNWAY = { z0: 7480, z1: 8560, halfWidth: 26, heading: 0 };

// Deterministic hash so the valley is identical on every load and in screenshots.
export function hash2(a, b) {
  let h = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return h - Math.floor(h);
}

// Ground height in metres: a flat valley floor, fjord water to the west,
// forested shoulders, then snow-dusted peaks closing both sides.
export function terrainHeight(x, z) {
  const ax = Math.abs(x);
  if (ax < 300) return 0;
  const shoulder = (ax - 300) / 780;
  const ridge = Math.pow(shoulder, 1.8) * 400;
  const crag = Math.sin(z / 430 + (x > 0 ? 1.7 : 0.4)) * 34 * shoulder
             + Math.sin(z / 167 + x / 90) * 13 * shoulder;
  return Math.min(430, Math.max(0, ridge + crag));
}

// The river S-curves down the valley floor toward the fjord.
export function riverCenter(z) {
  return -150 + Math.sin(z / 1050) * 95 + Math.sin(z / 380) * 22;
}

// Three sorties: more rings, tighter fuel, stronger crosswind, darker dusk.
export const SORTIES = [
  { name: 'Sortie I — First Post', rings: 7, fuel: 100, wind: 2.2, par: 150,
    ringZ: [950, 1750, 2550, 3400, 4300, 5250, 6250] },
  { name: 'Sortie II — Fjord Crosswind', rings: 9, fuel: 88, wind: 5.5, par: 165,
    ringZ: [850, 1500, 2200, 2900, 3650, 4400, 5150, 5900, 6650] },
  { name: 'Sortie III — Aurora Final', rings: 11, fuel: 76, wind: 9.0, par: 180,
    ringZ: [760, 1320, 1900, 2500, 3120, 3760, 4420, 5080, 5740, 6400, 7000] },
];

// Postal rings for a sortie: golden hoops hung over river, fields and town,
// alternating sides so the pilot must bank, climb and dive between them.
export function buildRings(sortieIndex) {
  const s = SORTIES[sortieIndex];
  return s.ringZ.map((z, i) => {
    const side = i % 2 === 0 ? 1 : -1;
    const sway = hash2(i * 3 + 1, sortieIndex * 7 + 2);
    return {
      z,
      x: side * (55 + sway * 120),
      y: 95 + hash2(i * 5 + 2, sortieIndex + 9) * 165,
      r: 40 - sortieIndex * 3,
      taken: false,
      missed: false,
      label: ['Kestrel Ford', 'Millpond', 'Pine Shelf', 'Harbour Lights',
              'Stone Bridge', 'Goat Meadow', 'Lighthouse Bend', 'Market Square',
              'Bell Tower', 'North Quay', 'Home Approach'][i % 11],
    };
  });
}

// The harbour town beside the runway: warehouses, houses and a bell tower,
// each with lit windows. Positions are fixed so the approach always reads.
export function buildTown() {
  const buildings = [];
  for (let i = 0; i < 46; i++) {
    const east = i % 3 !== 0;
    const z = 5600 + hash2(i, 41) * 2100;
    const x = (east ? 1 : -1) * (120 + hash2(i, 42) * 175);
    const w = 26 + hash2(i, 43) * 34;
    const h = 18 + hash2(i, 44) * (i % 9 === 0 ? 78 : 40);
    buildings.push({ x, z, w, h, d: 24 + hash2(i, 45) * 22,
      hue: [18, 36, 205, 350, 150][i % 5], lit: 0.45 + hash2(i, 46) * 0.5 });
  }
  buildings.push({ x: 168, z: 7060, w: 30, h: 128, d: 30, hue: 42, lit: 0.9, tower: true });
  buildings.push({ x: -205, z: 6420, w: 20, h: 96, d: 20, hue: 0, lit: 0.95, lighthouse: true });
  return buildings.sort((a, b) => b.z - a.z);
}

// Pine stands scattered on the valley shoulders and field edges.
export function buildPines() {
  const pines = [];
  for (let i = 0; i < 260; i++) {
    const z = 200 + hash2(i, 71) * 8800;
    const side = i % 2 === 0 ? 1 : -1;
    const x = side * (215 + hash2(i, 72) * 210);
    if (Math.abs(x - riverCenter(z)) < 55) continue;
    pines.push({ x, z, h: 15 + hash2(i, 73) * 17, tone: hash2(i, 74) });
  }
  return pines.sort((a, b) => b.z - a.z);
}

// Moored boats on the fjord and a slow ferry crossing far ahead.
export function buildBoats() {
  const boats = [];
  for (let i = 0; i < 14; i++) {
    boats.push({ x: -430 - hash2(i, 91) * 260, z: 600 + hash2(i, 92) * 8000,
      len: 26 + hash2(i, 93) * 30, hue: [8, 210, 160, 45][i % 4] });
  }
  return boats.sort((a, b) => b.z - a.z);
}

// Clouds drifting at cruising height, plus high aurora curtains' anchor points.
export function buildClouds() {
  const clouds = [];
  for (let i = 0; i < 34; i++) {
    clouds.push({ x: (hash2(i, 111) - 0.5) * 1500, y: 360 + hash2(i, 112) * 240,
      z: hash2(i, 113) * 9800, w: 190 + hash2(i, 114) * 300, puff: 4 + (i % 4) });
  }
  return clouds.sort((a, b) => b.z - a.z);
}
