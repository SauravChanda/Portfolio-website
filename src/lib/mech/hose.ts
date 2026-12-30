import * as THREE from "three";
import { smoothstep } from "@/lib/world/kit";

/**
 * A rubber hose. It is a row of points that keep their distance and fall, and it is worked out in small equal steps, so that it hangs,
 * swings and lies down the same way on every computer. Its ends can be held anywhere, or left loose.
 */
const POINTS = 17;
const STEP = 1 / 90;
const ROUNDS = 16;
/** Rings along the tube, and corners round it. */
const RINGS = 49;
const SIDES = 8;

export interface Hold {
  at: THREE.Vector3;
  /** Which way the hose leaves from there. Left out, it may turn as it likes. */
  out?: THREE.Vector3;
}

export function makeHose(long: number, r: number, colour: number, material: THREE.Material, floor: (x: number, z: number) => number) {
  const bit = long / (POINTS - 1);
  const p = Array.from({ length: POINTS }, () => new THREE.Vector3());
  const old = p.map((v) => v.clone());
  const push = [new THREE.Vector3(), new THREE.Vector3()];
  const d = new THREE.Vector3();
  let left = 0;

  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3);
  const nor = new THREE.BufferAttribute(new Float32Array(RINGS * SIDES * 3), 3);
  const col = new Float32Array(RINGS * SIDES * 3);
  const base = new THREE.Color(colour);
  const index: number[] = [];
  for (let k = 0; k < RINGS; k++)
    for (let i = 0; i < SIDES; i++) {
      // Ribbed, every third ring a shade darker
      const shade = k % 4 === 0 ? 0.62 : 1;
      col.set([base.r * shade, base.g * shade, base.b * shade], (k * SIDES + i) * 3);
      if (k === RINGS - 1) continue;
      const [a, b] = [k * SIDES + i, k * SIDES + ((i + 1) % SIDES)];
      index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES);
    }
  geo.setAttribute("position", pos);
  geo.setAttribute("normal", nor);
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, material);
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.frustumCulled = false;

  const one = (a: Hold | null, b: Hold | null) => {
    const fix = [a, b];
    for (let i = 0; i < POINTS; i++) {
      const v = p[i];
      d.subVectors(v, old[i]).multiplyScalar(0.988);
      // Never faster than it could be drawn
      d.clampLength(0, 0.12);
      old[i].copy(v);
      v.add(d);
      v.y -= 9.8 * STEP * STEP;
      if (i < 2) v.addScaledVector(push[0], STEP * STEP);
      if (i > POINTS - 3) v.addScaledVector(push[1], STEP * STEP);
    }
    for (let k = 0; k < ROUNDS; k++) {
      fix.forEach((h, e) => {
        if (!h) return;
        const [end, next] = e ? [POINTS - 1, POINTS - 2] : [0, 1];
        p[end].copy(h.at);
        if (h.out) p[next].copy(h.at).addScaledVector(h.out, bit);
      });
      for (let i = 0; i < POINTS - 1; i++) {
        d.subVectors(p[i + 1], p[i]);
        const l = d.length() || 1e-5;
        d.multiplyScalar(((l - bit) / l) * 0.5);
        p[i].add(d);
        p[i + 1].sub(d);
      }
      // Rubber does not fold: every other point stays well apart
      for (let i = 0; i < POINTS - 2; i++) {
        d.subVectors(p[i + 2], p[i]);
        const l = d.length() || 1e-5;
        const least = bit * 1.86;
        if (l >= least) continue;
        d.multiplyScalar(((l - least) / l) * 0.24);
        p[i].add(d);
        p[i + 2].sub(d);
      }
    }
    for (let i = 0; i < POINTS; i++) {
      const y = floor(p[i].x, p[i].z) + r;
      if (p[i].y >= y) continue;
      p[i].y = y;
      // It drags over the sand
      old[i].x += (p[i].x - old[i].x) * 0.35;
      old[i].z += (p[i].z - old[i].z) * 0.35;
      old[i].y = y;
    }
    fix.forEach((h, e) => h && p[e ? POINTS - 1 : 0].copy(h.at));
  };

  /** A place along it, 0 to 1. */
  const along = (s: number, out: THREE.Vector3) => {
    const x = Math.max(0, Math.min(0.99999, s)) * (POINTS - 1);
    const i = Math.floor(x);
    const t = x - i;
    const [a, b, c, e] = [p[Math.max(0, i - 1)], p[i], p[i + 1], p[Math.min(POINTS - 1, i + 2)]];
    const f = (k: "x" | "y" | "z") => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - e[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + e[k]) * t * t * t);
    return out.set(f("x"), f("y"), f("z"));
  };

  const [here, ahead, dir, side, up] = Array.from({ length: 5 }, () => new THREE.Vector3());
  return {
    mesh,
    long,
    points: p,
    along,
    /** Pushes on either end, like the kick of water coming out. */
    push,
    /** Lays it out between two places to begin with. */
    lay(a: THREE.Vector3, b: THREE.Vector3) {
      p.forEach((v, i) => {
        v.lerpVectors(a, b, i / (POINTS - 1));
        v.y -= Math.sin((i / (POINTS - 1)) * Math.PI) * 0.4;
        old[i].copy(v);
      });
    },
    step(dt: number, a: Hold | null, b: Hold | null) {
      left = Math.min(0.12, left + dt);
      while (left >= STEP) {
        left -= STEP;
        one(a, b);
      }
    },
    /** Which way it points at an end, outwards. */
    way(end: 0 | 1, out: THREE.Vector3) {
      return end ? out.subVectors(p[POINTS - 1], p[POINTS - 2]).normalize() : out.subVectors(p[0], p[1]).normalize();
    },
    /** `swell` is how much thicker it is at each place, for what goes through it. */
    draw(swell: (s: number) => number) {
      up.set(0, 0, 1);
      along(0, here);
      for (let k = 0; k < RINGS; k++) {
        const s = k / (RINGS - 1);
        along(Math.min(1, s + 1 / (RINGS - 1)), ahead);
        if (k < RINGS - 1) dir.subVectors(ahead, here).normalize();
        // Each ring takes over the turn of the one before, so that the tube never twists
        side.crossVectors(up, dir);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize();
        up.crossVectors(dir, side).normalize();
        const wide = r * (1 + swell(s)) * (k % 4 === 0 ? 1.12 : 1);
        for (let i = 0; i < SIDES; i++) {
          const a = (i / SIDES) * Math.PI * 2;
          const [c, n] = [Math.cos(a), Math.sin(a)];
          const [x, y, z] = [side.x * c + up.x * n, side.y * c + up.y * n, side.z * c + up.z * n];
          pos.setXYZ(k * SIDES + i, here.x + x * wide, here.y + y * wide, here.z + z * wide);
          nor.setXYZ(k * SIDES + i, x, y, z);
        }
        here.copy(ahead);
      }
      pos.needsUpdate = nor.needsUpdate = true;
    },
    dispose: () => geo.dispose(),
  };
}
export type Hose = ReturnType<typeof makeHose>;

const UP = new THREE.Vector3(0, 1, 0);

/** Drops of water. They fly and land, and where they land a few small ones jump up and are gone. */
export function makeDrops(many: number, r: number, material: THREE.Material, floor: (x: number, z: number) => number) {
  const geo = new THREE.IcosahedronGeometry(r, 0);
  const mesh = new THREE.InstancedMesh(geo, material, many);
  mesh.frustumCulled = false;
  const all = Array.from({ length: many }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), t: 9, size: 1 }));
  const dummy = new THREE.Object3D();
  // Some catch the light and some do not
  const tint = new THREE.Color();
  all.forEach((_, i) => mesh.setColorAt(i, tint.setScalar([1, 0.5, 1.55, 0.72][i % 4])));
  let next = 0;
  const spray = (at: THREE.Vector3, v: THREE.Vector3, wild: number, size = 1) => {
    const one = all[next];
    next = (next + 1) % many;
    one.p.copy(at);
    one.v.set(v.x + (Math.random() - 0.5) * wild, v.y + (Math.random() - 0.5) * wild, v.z + (Math.random() - 0.5) * wild);
    one.t = 0;
    one.size = size * (0.7 + Math.random() * 0.6);
  };
  const bounce = new THREE.Vector3();
  const hit = new THREE.Vector3();
  return {
    mesh,
    spray,
    update(dt: number) {
      all.forEach((o, i) => {
        o.t += dt;
        if (o.t < 1.6) {
          o.v.y -= 9.8 * dt;
          o.p.addScaledVector(o.v, dt);
          const y = floor(o.p.x, o.p.z);
          if (o.p.y < y + 0.03) {
            o.t = 9;
            if (o.size > 0.6) {
              hit.set(o.p.x, y + 0.05, o.p.z);
              for (let k = 1 + Math.floor(Math.random() * 3); k > 0; k--) {
                const a = Math.random() * Math.PI * 2;
                const out = 0.35 + Math.random() * 0.55;
                spray(hit, bounce.set(o.v.x * 0.15 + Math.cos(a) * out, 0.9 + Math.random() * 0.9, o.v.z * 0.15 + Math.sin(a) * out), 0.2, 0.42);
              }
            }
          }
        }
        const shown = o.t < 1.6 ? o.size * (1 - smoothstep(1.2, 1.6, o.t)) : 0;
        dummy.position.copy(o.p);
        // Drawn out along its way, the faster the longer
        const fast = o.v.length();
        if (fast > 0.01) dummy.quaternion.setFromUnitVectors(UP, bounce.copy(o.v).divideScalar(fast));
        dummy.scale.set(shown, shown * (1 + Math.min(1.9, fast * 0.42)), shown);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      geo.dispose();
      mesh.dispose();
    },
  };
}
