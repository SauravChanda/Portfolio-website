import * as THREE from "three";
import { STOPS, stopX, stopZ } from "@/lib/world/journey";

/**
 * The open ground at each stop that the words lie on. Nothing grows or lies about there, whichever way the window is
 * held. The three kinds of window are the ones in lib/phone.ts, and the areas are shares of the frame, from its top left.
 */
const KINDS = [
  { upright: false, shape: 1.39, back: 1.12, left: -0.34, right: 0.3, top: 0.76 },
  { upright: false, shape: 1.89, back: 1.12, left: -0.36, right: 0.32, top: 0.72 },
  { upright: true, shape: 0.587, back: 1.27, left: -0.05, right: 1.05, top: 0.9 },
] as const;
/** So far below the frame, for what looks into it from there. */
const BELOW = 1.9;

const areas = STOPS.flatMap((s, i) =>
  KINDS.map((kind) => {
    const shot = kind.upright ? s.mobile : s;
    const look = new THREE.Vector3(...shot.look);
    const camera = new THREE.PerspectiveCamera(shot.fov, kind.shape, 0.1, 100);
    camera.position.set(...shot.cam).sub(look).multiplyScalar(kind.back).add(look);
    camera.lookAt(look);
    camera.updateMatrixWorld();
    return { ...kind, x: stopX(i), z: stopZ(i), to: camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse), at: camera.position.clone() };
  })
);

const p = new THREE.Vector4();
/** Whether what stands at a place in the world would be under the words. */
export function underWords(x: number, z: number): boolean {
  return areas.some((a) => {
    const [dx, dz] = [x - a.x, z - a.z];
    if (Math.hypot(dx - a.at.x, dz - a.at.z) > 22) return false;
    p.set(dx, 0, dz, 1).applyMatrix4(a.to);
    if (p.w < 0.2) return false;
    const [fx, fy] = [(p.x / p.w + 1) / 2, (1 - p.y / p.w) / 2];
    return fx > a.left && fx < a.right && fy > a.top && fy < BELOW;
  });
}
