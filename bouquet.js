import * as THREE from 'three';
import { circleBouquet, createButterflyFlights } from './butterfly-flight.js';

// The first three blooms carry the main silhouettes. The smaller blooms fill
// the gaps around them. Species indices follow FLOWERS, angles are in radians.
export const ARRANGEMENT = [
  { species: 0, position: [0, 1.26, -0.72], scale: 0.56, pitch: 0.42, roll: -0.10 },
  { species: 1, position: [-1.90, -0.05, 0.34], scale: 0.55, pitch: 0.52, roll: 0.24 },
  { species: 2, position: [1.90, 0.20, 0.45], scale: 0.53, pitch: 0.66, roll: -0.19 },
  { species: 0, position: [0.10, -0.52, 1.03], scale: 0.39, pitch: 0.61, roll: 0.18 },
  { species: 1, position: [1.63, 1.10, -1.22], scale: 0.40, pitch: 0.58, roll: -0.27 },
  { species: 2, position: [-1.70, 0.96, -1.25], scale: 0.38, pitch: 0.79, roll: 0.26 },
];

function wingGeometry(lower) {
  const wing = new THREE.Shape();
  wing.moveTo(0, 0.02);
  if (lower) {
    wing.bezierCurveTo(0.90, -0.03, 0.90, -0.79, 0.49, -0.63);
    wing.bezierCurveTo(0.18, -0.58, 0.04, -0.27, 0, 0.02);
  } else {
    wing.bezierCurveTo(0.17, 0.40, 0.69, 0.88, 1.01, 0.73);
    wing.bezierCurveTo(1.20, 0.60, 0.89, 0.14, 0.56, 0.06);
    wing.quadraticCurveTo(0.21, -0.03, 0, 0.02);
  }
  return wing;
}

function createStemParticles() {
  const positions = [];
  const colors = [];
  const anchors = [];
  const base = new THREE.Color();
  const tip = new THREE.Color();
  const color = new THREE.Color();
  const center = new THREE.Vector3();
  const tangent = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const light = new THREE.Vector3(-0.50, 0.38, 0.77).normalize();
  const goldAngle = Math.PI * (3 - Math.sqrt(5));
  const palettes = [
    ['#394624', '#9bab58', 0.048],
    ['#45482d', '#899753', 0.042],
    ['#4d5729', '#afb65b', 0.059],
  ];

  ARRANGEMENT.forEach(({ position: [x, y, z], species, scale }, stem) => {
    const bend = Math.sin(stem * 2.1) * 0.14;
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.02 + x * 0.040, -2.64 + (stem % 3) * 0.025, 0.17 + z * 0.11),
      new THREE.Vector3(x * 0.20 + bend, -1.67, 0.12 - bend),
      new THREE.Vector3(x * 0.68 - bend, y - 0.69, z * 0.76),
      new THREE.Vector3(x, y - (x === 0 ? 0.02 : 0.20), z + (x === 0 ? 0 : 0.11)),
    ]);
    const [baseColor, tipColor, thickness] = palettes[species];
    base.set(baseColor);
    tip.set(tipColor);
    const count = Math.ceil(curve.getLength() * 820);

    for (let i = 0; i < count; i++) {
      const t = (i + 0.5) / count;
      curve.getPointAt(t, center);
      curve.getTangentAt(t, tangent);
      normal.set(0, 0, 1).cross(tangent).normalize();
      binormal.crossVectors(tangent, normal);
      const angle = i * goldAngle + stem * 1.7;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const radius = thickness * (0.56 + scale) * (1 - 0.57 * t)
        * (1 + 0.08 * Math.sin(t * 22 + stem) + 0.055 * Math.sin(i * 2.4));
      center.addScaledVector(normal, radius * cos).addScaledVector(binormal, radius * sin);
      positions.push(center.x, center.y, center.z);
      anchors.push(stem, t);

      const shade = Math.max(0, normal.dot(light) * cos + binormal.dot(light) * sin);
      const grain = 0.85 + 0.15 * Math.sin(i * 1.73 + stem) ** 2;
      const tipShade = 1 - 0.36 * THREE.MathUtils.smoothstep(t, 0.88, 1);
      color.copy(base).lerp(tip, 0.21 + 0.19 * t + 0.54 * shade)
        .multiplyScalar(0.67 * grain * tipShade);
      colors.push(color.r, color.g, color.b);
    }

    if (stem >= 3) return;
    // Small folded leaves appear at two points along each of the first stems.
    for (const [leaf, along] of [0.34, 0.59].entries()) {
      curve.getPointAt(along, center);
      const direction = (stem + leaf) % 2 ? -1 : 1;
      for (let i = 0; i < 640; i++) {
        const u = (i + 0.5) / 640;
        const side = ((i * 0.61803398875) % 1) * 2 - 1;
        const width = Math.sin(u * Math.PI) * (0.14 + 0.04 * leaf);
        positions.push(
          center.x + direction * (0.61 - 0.07 * leaf) * u,
          center.y + u * (0.33 + 0.10 * leaf) + side * width,
          center.z + 0.19 * u + width * (0.38 - Math.abs(side) * 0.37),
        );
        anchors.push(stem, along + 0.16 * u);
        color.copy(base).lerp(tip, 0.30 + 0.38 * Math.max(0, 1 - Math.abs(side) * 2.2))
          .multiplyScalar(0.76);
        colors.push(color.r, color.g, color.b);
      }
    }
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('aTint', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aAnchor', new THREE.Float32BufferAttribute(anchors, 2));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uGrowth: { value: new Float32Array(ARRANGEMENT.length) },
      uHeight: { value: 900 },
    },
    vertexShader: `
      attribute vec3 aTint;
      attribute vec2 aAnchor;
      uniform float uGrowth[${ARRANGEMENT.length}], uHeight;
      varying vec3 vTint;
      varying float vOpacity;
      void main() {
        int stem = int(aAnchor.x);
        float progress = uGrowth[stem];
        vec4 view = modelViewMatrix * vec4(position, 1.0);
        vOpacity = 0.73 * smoothstep(0.0, 0.065, progress - aAnchor.y);
        vTint = aTint;
        gl_PointSize = clamp(uHeight * 0.024 / -view.z, 1.0, 3.0);
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: `
      varying vec3 vTint;
      varying float vOpacity;
      void main() {
        float edge = 1.0 - smoothstep(0.38, 1.0, length(gl_PointCoord - 0.5) * 2.0);
        gl_FragColor = vec4(vTint, edge * vOpacity);
      }
    `,
    transparent: true, depthWrite: false, toneMapped: false,
  });
  const stems = new THREE.Points(geometry, material);
  stems.frustumCulled = false;
  return stems;
}

export function createBouquetAccents(scene) {
  const group = new THREE.Group();
  scene.add(group);
  const stemCloud = createStemParticles();
  group.add(stemCloud);

  const upper = wingGeometry(false);
  const lower = wingGeometry(true);
  const upperFill = new THREE.ShapeGeometry(upper, 16);
  const lowerFill = new THREE.ShapeGeometry(lower, 16);
  const upperEdge = new THREE.BufferGeometry().setFromPoints(upper.getPoints(28));
  const lowerEdge = new THREE.BufferGeometry().setFromPoints(lower.getPoints(24));
  const body = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(0, -0.43, 0), new THREE.Vector3(0, 0.38, 0),
  ]);
  const butterflies = ['#ffac79', '#ffca6b', '#ff96b4', '#ffe2a1', '#ff938c', '#f7bf7b'].map((color, index) => {
    const root = new THREE.Group();
    const crest = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending });
    const fill = new THREE.MeshBasicMaterial({
      color, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending,
    });
    const wings = [1, -1].map(side => {
      const wing = new THREE.Group();
      wing.scale.x = side;
      wing.add(new THREE.Mesh(upperFill, fill), new THREE.Mesh(lowerFill, fill));
      wing.add(new THREE.Line(upperEdge, crest), new THREE.Line(lowerEdge, crest));
      root.add(wing);
      return wing;
    });
    root.add(new THREE.Line(body, crest));
    root.scale.setScalar(0.11 + (index % 3) * 0.025);
    group.add(root);
    return { root, wings, crest, fill };
  });
  const facing = new THREE.Vector3(0, 0, 1);
  const flights = createButterflyFlights(group, ARRANGEMENT, butterflies.length);

  const approach = new THREE.Vector3();
  function update(time, stems, flight, camera, height, pixelRatio) {
    group.visible = true;
    const uniforms = stemCloud.material.uniforms;
    uniforms.uHeight.value = height;
    uniforms.uGrowth.value.set(stems);
    butterflies.forEach(({ root, wings, crest, fill }, index) => {
      const opacity = index === 0 ? 1 : flight;
      root.visible = opacity > 0;
      if (!root.visible) return;
      const angle = circleBouquet(root.position, time, index);
      if (index === 0) {
        const travel = Math.min(1, time / 6.6);
        const join = THREE.MathUtils.smoothstep(time, 5.1, 8.1);
        approach.set(
          -3.15 + travel * 3.35,
          0.55 + 0.98 * travel + 0.29 * Math.sin(travel * 9.2),
          0.74 + 0.30 * Math.sin(travel * 5.3),
        );
        root.position.lerp(approach, 1 - join);
        root.scale.setScalar(THREE.MathUtils.lerp(0.22, 0.11, join));
      }
      flights.move(root.position, time, index);
      root.quaternion.copy(camera.quaternion);
      root.rotateOnAxis(facing, -0.65 * Math.sin(angle) + 0.2 * Math.cos(time * 2 + index));
      const flap = 0.32 + 0.78 * Math.sin(time * (20 + index) + index * 2);
      wings[0].rotation.y = flap;
      wings[1].rotation.y = -flap;
      crest.opacity = opacity * 0.93;
      fill.opacity = opacity * 0.28;
    });
    flights.update(time, pixelRatio);
  }

  group.visible = false;
  return {
    update,
    butterflies: butterflies.map(({ root }) => root),
    flutter(index, time) {
      flights.start(index, butterflies[index].root.position, time);
    },
    reset: flights.reset,
  };
}
