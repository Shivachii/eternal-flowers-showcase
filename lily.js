import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { FLOWERS, peony, sunflower } from './flower-shapes.js';
import { ARRANGEMENT, createBouquetAccents } from './bouquet.js?v=pollen-trails';

export { FLOWERS };

// Art direction. Times are in seconds and point diameters are in CSS pixels.
export const PARTICLE_COUNT = 112_000;
const MOBILE_PARTICLE_COUNT = 52_000;
const MOBILE_PIXEL_BUDGET = 600_000;
export const TIMING = {
  stemStart: 0.85,
  stemReady: 3.12,
  gather: 2.78,
  bud: 4.58,
  open: 4.78,
  bloom: 7.50,
  loop: 10,
  petalDelay: 0.1,
};
export const BLOOM = { strength: 1.2, radius: 0.6, threshold: 0.1 };
export const CAMERA = { orbit: 20, elevation: 38, fov: 38 };
export const POINT_SIZE = { min: 1, max: 2, maxPixelRatio: 1.5 };

const TAU = Math.PI * 2;
const SEED = 128603;
const PETALS = 6;
const mix = THREE.MathUtils.lerp;

function randomGenerator(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function makeDust(count) {
  const random = randomGenerator(SEED + 1);
  const dust = new Float32Array(count * 3);
  const seeds = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const angle = random() * TAU;
    const radius = 0.45 + 4.9 * random() ** 0.72;
    dust.set([Math.cos(angle) * radius, (random() - 0.5) * 5.8, Math.sin(angle) * radius], i * 3);
    seeds[i] = random();
  }
  return {
    position: new THREE.BufferAttribute(dust, 3),
    seed: new THREE.BufferAttribute(seeds, 1),
  };
}

function makeGeometry(dust, shape) {
  const count = dust.position.count;
  const random = randomGenerator(SEED);
  const bud = new Float32Array(count * 3);
  const bloom = new Float32Array(bud.length);
  const detail = new Float32Array(bud.length);
  const info = new Float32Array(count * 4);
  const petalEnd = Math.floor(count * 0.973);
  const stamenEnd = Math.floor(count * 0.997);

  for (let i = 0; i < count; i++) {
    const petal = i % PETALS;
    const angle = petal * TAU / PETALS + 0.16 + 0.045 * Math.sin(petal * 5);
    const sample = random();
    const u = i < petalEnd ? Math.acos(1 - 2 * sample) / Math.PI : sample;
    const v = random() * 2 - 1;
    const seed = random();
    const jitter = (random() - 0.5) * 0.018;
    if (shape) {
      const p = shape(i, count, u, v, seed);
      bud.set(p.bud, i * 3);
      bloom.set(p.bloom, i * 3);
      detail.set([p.gradient, p.delay, u], i * 3);
      info.set([p.angle, p.kind, seed, p.shade], i * 4);
      continue;
    }
    let kind = 0;
    let radial, height, side, budRadial, budHeight, budSide;
    let shade;

    if (i < petalEnd) {
      const length = petal % 2 ? 2.55 : 2.9;
      const cross = Math.sin(Math.PI * u) ** 1.06;
      const edge = Math.abs(v);
      radial = 0.12 + length * (u + 0.09 * Math.sin(Math.PI * u));
      side = v * cross * (petal % 2 ? 0.87 : 0.76)
        + 0.12 * Math.sin(4 * u + petal) * u;
      height = 0.50 * Math.sin(Math.PI * u) + 1.00 * u
        - 1.28 * u ** 3.5 + 0.42 * cross * edge ** 1.7
        + 0.085 * cross * Math.sin(18 * u + v * 5 + petal) * edge ** 2;
      // Six overlapping panels taper to a common tip in the closed silhouette.
      const girth = Math.sin(Math.PI * u) ** 0.85 * (1.03 - 0.45 * u);
      budRadial = 0.055 + 0.59 * girth;
      budSide = v * 0.34 * girth + 0.12 * u * girth;
      budHeight = 2.45 * u - 0.48 + 0.10 * v * girth;
      const vein = Math.exp(-24 * Math.abs(v + 0.045 * Math.sin(12 * u)));
      const fineVeins = Math.pow(0.5 + 0.5 * Math.cos(v * 36 + u * 9), 5);
      shade = (0.58 + 0.30 * vein + 0.15 * fineVeins + 0.22 * edge ** 5)
        * (petal % 2 ? 0.88 : 1);
    } else if (i < stamenEnd) {
      kind = 1;
      const anther = seed > 0.77;
      const t = anther ? 1 : u;
      const spread = anther ? 0.085 : 0.018;
      radial = 0.09 + (0.79 + 0.24 * (petal % 2)) * t ** 1.8 + spread * v;
      height = (1.58 + 0.22 * Math.sin(petal * 2)) * t + spread * (random() * 2 - 1);
      side = 0.12 * t * t + spread * (random() * 2 - 1);
      budRadial = 0.055 + t * 0.042;
      budHeight = t * 1.86 - 0.42;
      budSide = side * 0.25;
      shade = anther ? 1.55 : 0.80;
    } else {
      kind = 2;
      radial = 0.22 + 1.55 * random();
      height = 1.05 + 1.55 * random();
      side = v * 0.7;
      budRadial = 0.07;
      budHeight = 1.85;
      budSide = 0;
      shade = 0.55 + 0.65 * random();
    }

    bud.set([budRadial, budHeight, budSide], i * 3);
    bloom.set([radial + jitter * v, height + jitter, side + jitter], i * 3);
    detail.set([radial / (petal % 2 ? 2.67 : 3.02), petal * TIMING.petalDelay, u], i * 3);
    info.set([angle, kind, seed, shade], i * 4);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', dust.position);
  geometry.setAttribute('aDustSeed', dust.seed);
  geometry.setAttribute('aBud', new THREE.BufferAttribute(bud, 3));
  geometry.setAttribute('aBloom', new THREE.BufferAttribute(bloom, 3));
  geometry.setAttribute('aInfo', new THREE.BufferAttribute(info, 4));
  geometry.setAttribute('aDetail', new THREE.BufferAttribute(detail, 3));
  return geometry;
}

const vertexShader = `
  attribute vec3 aBud;
  attribute vec3 aBloom;
  attribute vec4 aInfo;
  attribute vec3 aDetail;
  attribute float aDustSeed;
  uniform float uTime, uPixelRatio, uPointMin, uPointMax, uTwist;
  uniform float uGather, uBud, uOpen, uBloom, uLoop, uSpecies, uGain;
  uniform float uFlowerScale, uPresence;
  uniform mat3 uFlowerRotation;
  uniform vec3 uFlowerOffset;
  uniform vec3 uBase, uMiddle, uTip;
  uniform vec3 uSeedDark, uSeedGold, uBract;
  varying vec3 vColor;
  varying float vOpacity;

  float ease(float t) {
    t = clamp(t, 0.0, 1.0);
    return t < 0.5 ? 4.0 * t * t * t : 1.0 - pow(2.0 - 2.0 * t, 3.0) * 0.5;
  }
  vec2 rotate(vec2 p, float a) {
    float c = cos(a), s = sin(a);
    return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  }
  // Divergence-free waves. Each component varies along the other two axes.
  vec3 flow(vec3 p, float phase) {
    return vec3(
      sin(p.y * 1.35 + phase) + cos(p.z * 1.1 - 2.0 * phase),
      sin(p.z * 1.55 + phase) + cos(p.x * 1.2 + phase),
      sin(p.x * 1.45 - phase) + cos(p.y * 1.4 + 2.0 * phase)
    ) * 0.5;
  }

  void main() {
    float t = uTime;
    float phase = t / uLoop * 6.2831853;
    float angle = aInfo.x;
    float kind = aInfo.y;
    float seed = aInfo.z;
    float gather = ease((t - uGather) / (uBud - uGather));
    float delay = aDetail.y;
    float opening = ease((t - uOpen - delay) / (uBloom - uOpen - delay));
    float lift = ease((t - uOpen - 0.28) / (uBloom - uOpen - 0.28));
    float settled = gather;

    vec3 closed = aBud;
    float breathing = sin((t - uBud) * 6.2831853) * 0.024 * (1.0 - opening) * gather;
    closed.xz *= 1.0 + breathing;
    closed.y *= 1.0 - 0.35 * breathing;
    vec3 local;
    if (kind < 0.5 || kind > 3.5) {
      vec2 hinge = vec2(0.06, -0.38);
      vec2 folded = rotate(aBloom.xy - hinge, uTwist);
      local = mix(closed, vec3(folded + hinge, aBloom.z), opening);
      local.xy = hinge + rotate(local.xy - hinge, -uTwist * opening);
      float tip = clamp(aDetail.x, 0.0, 1.0);
      local.y += sin(phase * 2.0 + angle * 3.0 + tip * 2.0) * 0.072 * tip * tip * opening;
      local.z += cos(phase * 2.0 + angle) * 0.037 * tip * opening;
    } else {
      local = mix(closed, aBloom, kind > 2.5 ? opening : lift);
    }
    vec2 around = rotate(local.xz, angle);
    vec3 flower = vec3(around.x, local.y, around.y);
    if (kind > 1.5 && kind < 2.5) flower += flow(flower, phase * 2.0 + seed) * 0.34 * lift;
    flower = uFlowerRotation * (flower * uFlowerScale) + uFlowerOffset;

    // Every bud grows from its own stem tip.
    vec3 tipNoise = flow(position, phase + aDustSeed) * 0.10;
    vec3 p = mix(uFlowerOffset + tipNoise, flower, settled);

    float gradient = kind < 0.5 ? mix(aDetail.z, clamp(aDetail.x, 0.0, 1.0), opening) : 1.0;
    vec3 color = mix(uBase, uMiddle, smoothstep(0.08, 0.68, gradient));
    color = mix(color, uTip, smoothstep(0.78, 0.98, gradient));
    if (kind > 2.5 && kind < 3.5) color = mix(uSeedDark, uSeedGold, pow(aDetail.x, 2.0));
    if (kind > 3.5) color = uBract;
    if (uSpecies > 1.5 && kind < 0.5) color = mix(uBract * 0.50, color, 0.25 + 0.75 * opening);
    vColor = color;
    float flowerOpacity = aInfo.w * mix(0.34, 0.91, opening);
    if (kind > 0.5 && kind < 1.5) flowerOpacity = aInfo.w * lift;
    if (kind > 1.5 && kind < 2.5) flowerOpacity = aInfo.w * lift * step(0.61, seed);
    if (kind > 2.5 && kind < 3.5) flowerOpacity = aInfo.w * opening;
    float opacity = uPresence * flowerOpacity * uGain * settled * settled;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    float depth = clamp(1.0 - (-view.z - 6.1) * 0.085, 0.46, 1.1);
    float shimmer = mix(aDustSeed, seed, settled);
    vOpacity = opacity * depth * (0.85 + 0.15 * sin(phase * 9.0 + shimmer * 153.0));
    float diameter = mix(uPointMin, uPointMax, shimmer) * mix(1.0, sqrt(uFlowerScale), settled);
    gl_PointSize = diameter * uPixelRatio * clamp(7.3 / -view.z, 0.70, 1.3);
    gl_Position = projectionMatrix * view;
    if (vOpacity < 0.008) gl_Position = vec4(3.0, 3.0, 3.0, 1.0);
  }
`;

const fragmentShader = `
  varying vec3 vColor;
  varying float vOpacity;
  void main() {
    float radius = length(gl_PointCoord - 0.5) * 2.0;
    float sprite = 1.0 - smoothstep(0.16, 1.0, radius);
    gl_FragColor = vec4(vColor * 1.18, sprite * vOpacity);
  }
`;

const vignetteShader = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;
    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      float edge = smoothstep(0.16, 1.30, length(p));
      vec3 light = max(vec3(0.0), texture2D(tDiffuse, vUv).rgb - 0.009);
      vec3 background = mix(vec3(0.0042, 0.00062, 0.0011), vec3(0.0005, 0.00024, 0.00038), edge);
      gl_FragColor = vec4(light * (1.0 - edge * 0.34) + background, 1.0);
    }
  `,
};

export function createShowcase(canvas) {
  const mobile = matchMedia('(pointer: coarse)').matches;
  const particleCount = mobile ? MOBILE_PARTICLE_COUNT : PARTICLE_COUNT;
  const pixelBudget = mobile ? MOBILE_PIXEL_BUDGET : 2_400_000;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: mobile ? 'default' : 'high-performance' });
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.setClearColor(0x090204);
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error(gl.getProgramInfoLog(program) || gl.getShaderInfoLog(vertex) || gl.getShaderInfoLog(fragment) || 'Unable to compile a showcase shader.');
  };
  const camera = new THREE.PerspectiveCamera(CAMERA.fov, 1, 0.1, 60);
  const scene = new THREE.Scene();
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: 1 },
      uPointMin: { value: POINT_SIZE.min },
      uPointMax: { value: POINT_SIZE.max },
      uTwist: { value: 0 },
      uGather: { value: TIMING.gather },
      uBud: { value: TIMING.bud },
      uOpen: { value: TIMING.open },
      uBloom: { value: TIMING.bloom },
      uLoop: { value: TIMING.loop },
      uSpecies: { value: 0 },
      uGain: { value: 1 },
      uFlowerScale: { value: 1 },
      uPresence: { value: 1 },
      uFlowerRotation: { value: new THREE.Matrix3() },
      uFlowerOffset: { value: new THREE.Vector3() },
      uBase: { value: new THREE.Color() },
      uMiddle: { value: new THREE.Color() },
      uTip: { value: new THREE.Color() },
      uSeedDark: { value: new THREE.Color('#5a2408') },
      uSeedGold: { value: new THREE.Color('#d18a26') },
      uBract: { value: new THREE.Color('#8d9c38') },
    },
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const dust = makeDust(particleCount);
  const geometries = [null, peony, sunflower].map(shape => makeGeometry(dust, shape));

  function setFlower(uniforms, index) {
    const flower = FLOWERS[index];
    uniforms.uTwist.value = flower.twist;
    uniforms.uSpecies.value = index;
    uniforms.uGain.value = flower.gain;
    uniforms.uBase.value.set(flower.colors[0]);
    uniforms.uMiddle.value.set(flower.colors[1]);
    uniforms.uTip.value.set(flower.colors[2]);
  }

  // Share source attributes and sample fewer points for the smaller blooms.
  function sampleFlowers(stride) {
    const indices = new THREE.BufferAttribute(
      Uint32Array.from({ length: Math.floor(particleCount / stride) }, (_, i) => i * stride), 1,
    );
    return geometries.map(source => {
      const sample = new THREE.BufferGeometry();
      for (const [name, attribute] of Object.entries(source.attributes)) sample.setAttribute(name, attribute);
      sample.setIndex(indices);
      return sample;
    });
  }
  const accentGeometries = sampleFlowers(5);
  const bouquet = ARRANGEMENT.map(({ species, position, scale, pitch, roll }, index) => {
    const bouquetMaterial = material.clone();
    const uniforms = bouquetMaterial.uniforms;
    setFlower(uniforms, species);
    const accent = index >= FLOWERS.length;
    const delay = (accent ? 0.54 : 0) + (index % 3) * 0.13;
    uniforms.uFlowerScale.value = scale;
    uniforms.uFlowerOffset.value.fromArray(position);
    const rotation = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(pitch, 0, roll));
    uniforms.uFlowerRotation.value.setFromMatrix4(rotation);
    const cloud = new THREE.Points((accent ? accentGeometries : geometries)[species], bouquetMaterial);
    cloud.frustumCulled = false;
    cloud.visible = false;
    scene.add(cloud);
    return { cloud, uniforms, accent, delay };
  });
  const accents = createBouquetAccents(scene);

  const supportsBloom = renderer.extensions.has('EXT_color_buffer_float')
    || renderer.extensions.has('EXT_color_buffer_half_float');
  const composer = supportsBloom ? new EffectComposer(renderer) : null;
  const bloom = composer ? new UnrealBloomPass(new THREE.Vector2(), BLOOM.strength, BLOOM.radius, BLOOM.threshold) : null;
  if (composer) {
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloom);
    composer.addPass(new ShaderPass(vignetteShader));
    composer.addPass(new OutputPass());
  }

  function resize() {
    const width = Math.max(1, canvas.clientWidth);
    const height = Math.max(1, canvas.clientHeight);
    const ratio = Math.min(devicePixelRatio || 1, POINT_SIZE.maxPixelRatio, Math.sqrt(pixelBudget / (width * height)));
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const portraitGain = mix(0.58, 1, THREE.MathUtils.smoothstep(camera.aspect, 0.45, 1));
    bouquet.forEach(({ uniforms, accent }, index) => {
      uniforms.uPixelRatio.value = ratio;
      uniforms.uGain.value = FLOWERS[ARRANGEMENT[index].species].gain
        * (accent ? 0.98 : 0.80) * portraitGain;
    });
    renderer.setPixelRatio(ratio);
    renderer.setSize(width, height, false);
    composer?.setPixelRatio(ratio);
    composer?.setSize(width, height);
  }

  const stemGrowth = new Float32Array(ARRANGEMENT.length);
  const bufferSize = new THREE.Vector2();
  const projected = new THREE.Vector3();
  const screenPositions = accents.butterflies.map(() => ({ x: 0, y: 0, visible: false }));

  function render(t) {
    const smooth = THREE.MathUtils.smoothstep;
    const opened = smooth(t, TIMING.open, TIMING.bloom);
    bouquet.forEach(({ cloud, uniforms, delay }, index) => {
      const localTime = t - delay;
      stemGrowth[index] = smooth(localTime, TIMING.stemStart, TIMING.stemReady) * 1.08;
      uniforms.uPresence.value = smooth(localTime, TIMING.gather, TIMING.bud - 0.28);
      cloud.visible = uniforms.uPresence.value > 0;
      if (!cloud.visible) return;
      uniforms.uTime.value = localTime;
    });
    // Keep highlights separate when the three blooms occupy a narrow canvas.
    const portrait = 1 - smooth(camera.aspect, 0.45, 1);
    if (bloom) bloom.strength = BLOOM.strength * (1 - 0.46 * portrait * opened);
    const phase = TAU * t / 15;
    const orbit = THREE.MathUtils.degToRad(CAMERA.orbit * mix(0.19, 0.46, opened)) * Math.sin(phase + 1.1);
    const elevation = THREE.MathUtils.degToRad(CAMERA.elevation - 18);
    const distance = mix(11.68, 11.12, opened) * Math.max(1, 1.08 / camera.aspect);
    const targetY = -0.13;
    camera.position.set(
      Math.sin(orbit) * Math.cos(elevation) * distance,
      targetY + Math.sin(elevation) * distance,
      Math.cos(orbit) * Math.cos(elevation) * distance,
    );
    camera.lookAt(0, targetY, 0);
    accents.update(
      t,
      stemGrowth,
      smooth(t, TIMING.bloom - 0.3, TIMING.bloom + 1.45),
      camera,
      renderer.getDrawingBufferSize(bufferSize).y,
      renderer.getPixelRatio(),
    );
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  function butterflyPositions() {
    accents.butterflies.forEach((butterfly, index) => {
      projected.copy(butterfly.position).project(camera);
      const screen = screenPositions[index];
      screen.x = (projected.x + 1) * 50;
      screen.y = (1 - projected.y) * 50;
      screen.visible = butterfly.visible && projected.z >= -1 && projected.z <= 1
        && Math.abs(projected.x) < 1 && Math.abs(projected.y) < 1;
    });
    return screenPositions;
  }

  resize();
  return {
    resize, render, butterflyPositions, butterflyCount: accents.butterflies.length,
    flutter: accents.flutter, resetFlights: accents.reset,
  };
}
