import * as THREE from 'three';

const APPROACH = 0.58;
const ORBIT = 1.86;
const RETURN = 0.72;
const DURATION = APPROACH + ORBIT + RETURN;
const POLLEN_LIFE = 0.84;
const POLLEN_STEP = 0.048;
const GRAINS = Math.ceil(POLLEN_LIFE / POLLEN_STEP) + 1;
const TAU = Math.PI * 2;
const smooth = THREE.MathUtils.smoothstep;

export function circleBouquet(position, time, index) {
  const angle = time * (0.72 + index * 0.055) + index * Math.PI / 3;
  const radius = 2.65 + (index % 3) * 0.35;
  position.set(
    Math.cos(angle) * radius,
    0.75 + Math.sin(angle * 2 + index) * 0.74 + (index % 2) * 0.68 + 0.12 * Math.sin(time * 4 + index),
    Math.sin(angle) * (1.25 + (index % 3) * 0.22),
  );
  return angle;
}

export function createButterflyFlights(scene, arrangement, count) {
  const flowers = arrangement.map(({ position, scale }) => ({
    center: new THREE.Vector3().fromArray(position).add(new THREE.Vector3(0, scale * 0.46, 0.15)),
    radius: 0.42 + 1.86 * scale,
  }));
  const flights = Array(count).fill(null);
  const positions = new Float32Array(count * GRAINS * 3);
  const opacities = new Float32Array(count * GRAINS);
  const geometry = new THREE.BufferGeometry();
  const position = new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage);
  const opacity = new THREE.BufferAttribute(opacities, 1).setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aOpacity', opacity);
  const material = new THREE.ShaderMaterial({
    uniforms: { uPixelRatio: { value: 1 } },
    vertexShader: `
      attribute float aOpacity;
      uniform float uPixelRatio;
      varying float vOpacity;
      void main() {
        vOpacity = aOpacity;
        gl_PointSize = (2.0 + 4.2 * aOpacity) * uPixelRatio;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      varying float vOpacity;
      void main() {
        float r = length(gl_PointCoord - 0.5) * 2.0;
        float glow = 1.0 - smoothstep(0.05, 1.0, r);
        vec3 color = mix(vec3(1.0, 0.47, 0.09), vec3(1.0, 0.88, 0.53), glow);
        gl_FragColor = vec4(color, glow * vOpacity);
      }
    `,
    transparent: true, depthWrite: false, toneMapped: false,
    blending: THREE.AdditiveBlending,
  });
  const pollen = new THREE.Points(geometry, material);
  pollen.frustumCulled = false;
  pollen.visible = false;
  scene.add(pollen);

  const orbitPoint = new THREE.Vector3();
  const normalPath = new THREE.Vector3();
  const grain = new THREE.Vector3();

  function sample(target, flight, elapsed, index) {
    const { flower: { center, radius }, angle, start, time } = flight;
    const sweep = smooth(elapsed, APPROACH, APPROACH + ORBIT);
    const turn = angle + TAU * sweep;
    orbitPoint.set(
      center.x + Math.cos(turn) * radius,
      center.y + Math.sin(turn) * radius * 0.82,
      center.z + 0.58 + Math.sin(turn + angle) * 0.33,
    );
    if (elapsed < APPROACH) {
      target.copy(start).lerp(orbitPoint, smooth(elapsed, 0, APPROACH));
    } else if (elapsed < APPROACH + ORBIT) {
      target.copy(orbitPoint);
    } else {
      circleBouquet(normalPath, time + elapsed, index);
      target.copy(orbitPoint).lerp(normalPath, smooth(elapsed, APPROACH + ORBIT, DURATION));
    }
  }

  function start(index, position, time) {
    if (flights[index] && time - flights[index].time < DURATION) return;
    let nearest = flowers[0];
    for (const flower of flowers) {
      if (flower.center.distanceToSquared(position) < nearest.center.distanceToSquared(position)) nearest = flower;
    }
    flights[index] = {
      time, start: position.clone(), flower: nearest,
      angle: Math.atan2((position.y - nearest.center.y) / 0.82, position.x - nearest.center.x),
    };
  }

  function move(target, time, index) {
    const flight = flights[index];
    if (flight && time - flight.time < DURATION) sample(target, flight, time - flight.time, index);
  }

  function update(time, ratio) {
    let visible = 0;
    for (let index = 0; index < flights.length; index++) {
      const flight = flights[index];
      if (!flight) continue;
      const elapsed = time - flight.time;
      if (elapsed >= DURATION + POLLEN_LIFE) {
        flights[index] = null;
        continue;
      }
      const newest = Math.floor(Math.min(elapsed, DURATION) / POLLEN_STEP);
      for (let n = newest; n >= Math.max(0, newest - GRAINS + 1); n--) {
        const emitted = n * POLLEN_STEP;
        const age = elapsed - emitted;
        if (age >= POLLEN_LIFE) break;
        sample(grain, flight, emitted, index);
        const spread = age * 0.22 + 0.025;
        grain.x += Math.sin(n * 14.7) * spread;
        grain.y += Math.cos(n * 9.1) * spread + age * 0.22;
        grain.z += Math.sin(n * 4.3) * spread;
        grain.toArray(positions, visible * 3);
        opacities[visible++] = (1 - age / POLLEN_LIFE) ** 1.6 * (0.52 + 0.37 * Math.sin(n * 1.34) ** 2);
      }
    }
    pollen.visible = visible > 0;
    if (pollen.visible) {
      material.uniforms.uPixelRatio.value = ratio;
      geometry.setDrawRange(0, visible);
      position.needsUpdate = true;
      opacity.needsUpdate = true;
    }
  }

  function reset() {
    flights.fill(null);
    pollen.visible = false;
  }

  return { start, move, update, reset };
}
