import * as THREE from "three";
import type { BlockSet } from "@/lib/world/blocks";
import { lerp, noise2, smoothstep } from "@/lib/world/kit";

/** Snow on roofs and ledges, as thick as it lies there. */
const drifts = new Set<THREE.Mesh>();

/** Grows and shrinks all the snow that lies on things. */
export function layDrifts(settled: number) {
  const k = smoothstep(0.35, 1, settled);
  drifts.forEach((d) => {
    d.visible = k > 0.02;
    d.scale.y = Math.max(0.02, k);
  });
}

/**
 * Snow on something flat, `w` by `d` metres and about `h` thick: rounded over the edges, higher in some places than in others.
 * Its underside is at y = 0. Hang it into whatever it lies on, turned the way that is turned.
 */
export function drift(set: BlockSet, w: number, d: number, h: number, seed = 1): THREE.Mesh {
  const nx = Math.max(4, Math.round(w / 0.16));
  const nz = Math.max(3, Math.round(d / 0.16));
  const pos: number[] = [];
  const index: number[] = [];
  const put = (i: number, k: number): [number, number, number] => {
    const u = (i / nx) * 2 - 1;
    const v = (k / nz) * 2 - 1;
    // It hangs over the edge here and there
    const over = 0.03 + 0.05 * noise2(i * 0.4 + seed * 9, k * 0.4 + seed);
    const x = u * (w / 2 + over);
    const z = v * (d / 2 + over);
    const inside = Math.min(w / 2 - Math.abs(u) * (w / 2), d / 2 - Math.abs(v) * (d / 2));
    const round = Math.sqrt(Math.min(1, Math.max(0, inside) / (h * 1.3)));
    return [x, lerp(0.0, 1, round) * h * (0.72 + 0.56 * noise2(i * 0.33 + seed, k * 0.33 + seed * 3)), z];
  };
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) pos.push(...put(i, k));
  for (let k = 0; k < nz; k++)
    for (let i = 0; i < nx; i++) {
      const a = k * (nx + 1) + i;
      index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(pos.flatMap((_, i) => (i % 3 ? [] : [0.8, 0.86, 0.9])), 3));
  g.setIndex(index);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, set.snow);
  m.castShadow = true;
  m.receiveShadow = true;
  m.visible = false;
  drifts.add(m);
  g.addEventListener("dispose", () => drifts.delete(m));
  return m;
}
