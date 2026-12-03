const TAU = Math.PI * 2;
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export const FLOWERS = [
  { name: 'Lily', colors: ['#b3120f', '#ff3b1a', '#ffd23a'], twist: 1.15, tilt: 0, gain: 1 },
  { name: 'Peony', colors: ['#8c174b', '#fa679c', '#ffc0d4'], twist: 0.78, tilt: 10, gain: 1.24 },
  { name: 'Sunflower', colors: ['#b66c0c', '#ffbd1c', '#ffe65d'], twist: 0.98, tilt: 14, gain: 1.05 },
];

export function peony(i, count, u, v) {
  const layers = 6;
  const layer = i % layers;
  const n = [20, 18, 16, 14, 11, 8][layer];
  const petal = Math.floor(i / layers) % n;
  const angle = TAU * (petal + 0.32 * layer) / n + 0.028 * Math.sin(petal * 7 + layer);
  const variation = Math.sin(petal * 13 + layer * 2);
  const root = 0.26 + 0.20 * (layers - 1 - layer);
  const length = 1.60 - 0.19 * layer + 0.095 * variation;
  const cross = Math.sin(Math.PI * u) ** 0.56;
  const rim = u ** 2.5;
  const radial = root + length * (u + 0.055 * Math.sin(Math.PI * u))
    - rim * (0.15 + 0.08 * layer);
  const width = 0.54 - 0.054 * layer;
  const side = v * width * cross + 0.11 * rim * variation;
  const height = -0.44 + layer * 0.16 + (0.64 + 0.085 * layer) * u
    + 0.26 * Math.abs(v) ** 1.65 * cross
    + rim * (0.09 * Math.sin(v * 10 + petal) + 0.04 * Math.sin(v * 21 + variation));
  const girth = Math.sin(Math.PI * u) ** 0.58;
  const bud = [
    (0.82 - 0.091 * layer) * girth + 0.065,
    -0.48 + 1.78 * u + 0.075 * layer + 0.045 * v,
    v * girth * (0.20 - layer * 0.023),
  ];
  const lip = Math.max(u, Math.abs(v) * cross * 0.82);
  const shade = (0.38 + 0.56 * lip ** 3) * (0.91 + 0.09 * variation);
  return { angle, bud, bloom: [radial, height, side], shade, gradient: lip,
    delay: 0.14 * layer + 0.055 * (petal % 3), kind: 0 };
}

export function sunflower(i, count, u, v, seed) {
  const diskStart = Math.floor(count * 0.58);
  const bractStart = Math.floor(count * 0.965);
  if (i >= diskStart && i < bractStart) {
    // Several grains trace each raised seed, giving the disk its Fibonacci spirals.
    const index = i - diskStart;
    const grains = 31;
    const seedIndex = Math.floor(index / grains);
    const seeds = Math.ceil((bractStart - diskStart) / grains);
    const radius = Math.sqrt((seedIndex + 0.5) / seeds);
    const angle = seedIndex * GOLDEN_ANGLE;
    const cluster = Math.sqrt(u) * 0.021;
    return {
      angle,
      bud: [radius * 0.54, 0.58 + 0.18 * (1 - radius ** 2), 0],
      bloom: [radius * 1.22 + v * cluster, 0.16 + 0.40 * (1 - radius ** 2) + cluster, seed * cluster],
      shade: 0.15 + 0.24 * radius + (seedIndex % 7 === 0 ? 0.20 : 0),
      gradient: radius, delay: 0.45 + 0.55 * (1 - radius), kind: 3,
    };
  }

  const bract = i >= bractStart;
  const n = bract ? 13 : 27;
  const ray = i % n;
  const row = Math.floor(i / n) % 2;
  const angle = TAU * (ray + row * 0.48) / n;
  const cross = Math.sin(Math.PI * u) ** 0.72;
  const wave = Math.sin(ray * 7 + row);
  return {
    angle,
    bud: [
      0.37 + (0.44 + 0.055 * wave) * Math.sin(Math.PI * u) - 0.33 * u + 0.075 * cross * Math.abs(v),
      -0.68 + 1.63 * u + 0.09 * u ** 2 * wave,
      v * cross * 0.14,
    ],
    bloom: [
      0.99 + (bract ? 0.88 : 1.84 - 0.29 * row + 0.15 * wave) * u,
      (bract ? -0.32 : 0.12 - 0.20 * row) + 0.24 * Math.sin(Math.PI * u) - 0.52 * u ** 2 + 0.16 * u * wave,
      v * cross * (bract ? 0.19 : 0.245) + (bract ? 0 : 0.11 * u * u * wave),
    ],
    shade: bract ? 0.55 : (0.57 + 0.20 * Math.abs(v) + 0.20 * Math.exp(-17 * Math.abs(v))) * (1 - 0.17 * row),
    gradient: u, delay: 0.21 * row + 0.38 * (0.5 + 0.5 * Math.sin(angle * 2)), kind: bract ? 4 : 0,
  };
}
