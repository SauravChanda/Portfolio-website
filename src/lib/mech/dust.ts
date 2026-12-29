import * as THREE from "three";
import { onSteps, seeded } from "@/lib/world/kit";
import { softEdges } from "@/lib/world/pixel-renderer";
import { groundHeight } from "@/lib/world/terrain";

const COUNT = 48;
const LIFE = 0.42;

/** Small puffs kicked up where the spider pushes off and lands, to give its weight something to act on. */
export function createDust(scene: THREE.Scene) {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  // Lightness decides which background tone it takes: a shade above the ground
  const mat = new THREE.MeshStandardMaterial({ color: 0xf4ead6, flatShading: true, roughness: 1 });
  softEdges(mat, "land");
  const mesh = new THREE.InstancedMesh(geo, mat, COUNT);
  mesh.frustumCulled = false;
  scene.add(mesh);
  const rand = seeded(77);
  const puffs = Array.from({ length: COUNT }, () => ({ age: LIFE, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, size: 0 }));
  const dummy = new THREE.Object3D();
  let next = 0;
  let busy = true;

  return {
    /** `strength` is 1 for a landing, less for a push-off. */
    burst(x: number, z: number, strength: number) {
      const n = Math.round(6 + strength * 8);
      const ring = 1.15;
      for (let i = 0; i < n; i++) {
        const a = ((i + rand() * 0.7) / n) * Math.PI * 2;
        const p = puffs[next];
        next = (next + 1) % COUNT;
        const out = 0.6 + strength * (1.2 + rand() * 1.6);
        p.age = 0;
        p.x = x + Math.sin(a) * ring;
        p.z = z + Math.cos(a) * ring;
        p.y = groundHeight(p.x, p.z) + 0.04;
        p.vx = Math.sin(a) * out;
        p.vz = Math.cos(a) * out;
        p.vy = 0.5 + rand() * 0.9 * (0.4 + strength);
        p.size = 0.06 + strength * (0.05 + rand() * 0.07);
      }
      busy = true;
    },
    update(dt: number) {
      if (!busy) return;
      busy = false;
      puffs.forEach((p, i) => {
        p.age += dt;
        const alive = p.age < LIFE;
        if (alive) {
          busy = true;
          const drag = Math.exp(-dt * 4.5);
          p.vx *= drag;
          p.vz *= drag;
          p.vy *= drag;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.z += p.vz * dt;
        }
        // Grows, then shrinks away, in steps like the rest of the small motion
        const t = onSteps(p.age, 14) / LIFE;
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(i, i * 2.1, 0);
        const size = alive ? p.size * Math.max(0.001, Math.min(1, 0.55 + t * 2.4) * (1 - t * t)) : 0;
        // Low and flattened, like a skirt of dust
        dummy.scale.set(size * 1.25, size * 0.8, size * 1.25);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
    dispose() {
      mesh.dispose();
      geo.dispose();
      mat.dispose();
    },
  };
}
