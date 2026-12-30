import * as THREE from "three";
import { elements } from "@/lib/world/elements";
import { hash2, smoothstep } from "@/lib/world/kit";
import { boardsAt } from "@/lib/world/pier";
import { softEdges } from "@/lib/world/pixel-renderer";
import { groundHeight } from "@/lib/world/terrain";

/** The marks that feet leave in the snow. */

/** How many footprints there are before the oldest is snowed over. */
const PRINTS = 88;

export function makePrints(scene: THREE.Scene) {
  const shape = new THREE.BufferGeometry();
  {
    // A pressed hollow: dark, with the light on its far edge only, and uneven
    const pos: number[] = [];
    const tone: number[] = [];
    const N = 12;
    const at = (i: number, r: number) => {
      const a = ((i % N) / N) * Math.PI * 2;
      const k = r * (0.92 + 0.16 * hash2(i % N, 3));
      return [Math.cos(a) * k, 0, Math.sin(a) * k];
    };
    for (let i = 0; i < N; i++) {
      pos.push(0, 0, 0, ...at(i + 1, 0.2), ...at(i, 0.2));
      tone.push(0, 0, 0);
      if (i < 1 || i > 5) continue;
      const wide = i === 1 || i === 5 ? 0.215 : 0.235;
      pos.push(...at(i, 0.2), ...at(i + 1, 0.2), ...at(i + 1, wide), ...at(i, 0.2), ...at(i + 1, wide), ...at(i, wide));
      tone.push(1, 1, 1, 1, 1, 1);
    }
    shape.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    shape.setAttribute("color", new THREE.Float32BufferAttribute(tone.flatMap((t) => (t ? [0.8, 0.86, 0.9] : [0.34, 0.42, 0.5])), 3));
    shape.setAttribute("normal", new THREE.Float32BufferAttribute(tone.flatMap(() => [0, 1, 0]), 3));
  }
  const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  softEdges(material, "snow");
  const mesh = new THREE.InstancedMesh(shape, material, PRINTS);
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  dummy.scale.setScalar(0);
  dummy.updateMatrix();
  for (let i = 0; i < PRINTS; i++) mesh.setMatrixAt(i, dummy.matrix);
  scene.add(mesh);
  const age = new Float32Array(PRINTS).fill(99);
  const where: [number, number][] = Array.from({ length: PRINTS }, () => [0, 0]);
  let next = 0;
  return {
    /** A foot has come down. */
    press(x: number, z: number) {
      if (elements.uSettled.value < 0.5 || boardsAt(x, z) !== null || groundHeight(x, z) < -0.2) return;
      // Not twice on the same spot, as when standing about
      if (where.some(([a, b], i) => age[i] < 90 && Math.hypot(a - x, b - z) < 0.2)) return;
      where[next] = [x, z];
      age[next] = 0;
      dummy.position.set(x, groundHeight(x, z) + 0.012, z);
      dummy.rotation.set(0, (hash2(next, 7) - 0.5) * 0.8, 0);
      dummy.scale.setScalar(1);
      dummy.updateMatrix();
      mesh.setMatrixAt(next, dummy.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      next = (next + 1) % PRINTS;
    },
    update(dt: number, falling: number) {
      mesh.visible = elements.uSettled.value > 0.45;
      if (!mesh.visible) return;
      for (let i = 0; i < PRINTS; i++) {
        if (age[i] >= 99) continue;
        const before = age[i];
        // Falling snow fills them within a minute or so. Otherwise they stay
        age[i] += dt * falling * 1.4;
        const small = 1 - smoothstep(40, 98, age[i]);
        if (Math.floor(before) === Math.floor(age[i])) continue;
        dummy.position.set(where[i][0], groundHeight(...where[i]) + 0.012, where[i][1]);
        dummy.rotation.set(0, (hash2(i, 7) - 0.5) * 0.8, 0);
        dummy.scale.setScalar(small);
        dummy.updateMatrix();
        mesh.setMatrixAt(i, dummy.matrix);
        mesh.instanceMatrix.needsUpdate = true;
      }
    },
    dispose() {
      scene.remove(mesh);
      shape.dispose();
      material.dispose();
      mesh.dispose();
    },
  };
}
