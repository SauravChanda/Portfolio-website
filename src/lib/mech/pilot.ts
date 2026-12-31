import * as THREE from "three";
import { voice } from "@/lib/sound/cues";
import { softEdges } from "@/lib/world/pixel-renderer";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lerp, onSteps, smoothstep } from "@/lib/world/kit";

/**
 * Saurav, at the controls, as a pixel art character: big eyes behind heavy black glasses, thick eyebrows, wavy black hair
 * swept up off the forehead and a wide, easy smile. His head is painted in large squares, but the shape under them is
 * rounded. He wears an open green bomber jacket over a cream T-shirt with the crab on it, and jeans.
 */
export const LOOK = {
  skin: "#d99c72",
  skinLight: "#e6b088",
  skinDark: "#c08258",
  lens: "#efc7a0",
  hair: "#15141b",
  hairLight: "#454b5a",
  brows: "#24150f",
  eyes: "#17100d",
  glint: "#fffdf6",
  white: "#f7ead6",
  mouth: "#7a2c22",
  glasses: "#0b0a0d",
  glassesLight: "#565b68",
  jacket: "#1f7c66",
  jacketDark: "#0e5a47",
  rib: "#16262d",
  ribLight: "#24414b",
  zip: "#9ea3ae",
  tee: "#f7f1df",
  teeDark: "#d8ceb6",
  crab: "#e2521c",
  jeans: "#2f5061",
  shoes: "#e0d8c2",
};
type Paint = keyof typeof LOOK;

/** Side of one painted square on his head, in metres. */
const U = 0.0125;
/** The seat he sits on, in the body's own space. */
const HIP = new THREE.Vector3(0, 0.47, -0.1);
const NECK = new THREE.Vector3(0, 0.68, -0.09);
/** Height of the middle of the head above the neck. */
const HEAD = 0.174;
const UPPER_ARM = 0.15;
const FOREARM = 0.16;
/** A little larger than life, so that his face can be read from far away. */
const HEAD_SIZE = 1.04;

export interface Pilot {
  group: THREE.Group;
  /** Follows him, for whoever wants to point at him. */
  head: THREE.Object3D;
  /** `day` is how much sun there is, from 0 to 1. `extra` adds light on him, for a close look after dark. */
  light: (day: number, extra: number) => void;
  update: (p: {
    elapsed: number;
    dt: number;
    /** Where to look, sideways and up, as angles from straight ahead. */
    yaw: number;
    pitch: number;
    /** 0 at rest, 1 at a full run or in a leap. */
    effort: number;
    pull: readonly [number, number]; waving: boolean;
  }) => void;
  dispose: () => void;
}

type Pen = CanvasRenderingContext2D;

/** A picture with a hand-painted copy for each smaller size, because shrinking pixel art only smudges it. */
function painted(wide: number, high: number, background: string, draw: (c: Pen, w: number, h: number) => void) {
  const level = (w: number, h: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d")!;
    c.fillStyle = background;
    c.fillRect(0, 0, w, h);
    draw(c, w, h);
    return canvas;
  };
  const full = level(wide, high);
  const t = new THREE.CanvasTexture(full);
  t.mipmaps = [full];
  for (let w = wide, h = high; w > 1 || h > 1; ) {
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
    t.mipmaps.push(level(w, h));
  }
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.NearestMipmapNearestFilter;
  return t;
}

/** Size of the painted front of the jacket, in squares and in metres, from the middle of the chest. */
const COAT = { squares: 48, size: 0.32 };
const CRAB = ["o..o...o..o", "oo.o...o.oo", ".oo.....oo.", "..ooooooo..", ".oo.ooo.oo.", "..ooooooo..", ".o.o...o.o."];

/** Open bomber jacket, T-shirt and crab. The outermost columns are what the sides and the back get. */
function drawCoat(c: Pen, N: number) {
  const k = N / 48;
  const mid = N / 2;
  const pair = (out: number, y: number, w: number, h: number, colour: string) => {
    c.fillStyle = colour;
    c.fillRect(mid + out * k, y * k, Math.max(1, w * k), Math.max(1, h * k));
    c.fillRect(mid - (out + w) * k, y * k, Math.max(1, w * k), Math.max(1, h * k));
  };
  pair(0, 0, 9, 48, LOOK.tee);
  // The T-shirt's neck, and the shade of the jacket on it
  pair(0, 0, 7, 9, LOOK.skin);
  pair(0, 9, 5, 2, LOOK.teeDark);
  pair(5, 7, 2, 3, LOOK.teeDark);
  pair(7, 5, 2, 43, LOOK.teeDark);
  // Zip, lapels of ribbing, a seam and a pocket
  pair(9, 0, 1, 48, LOOK.zip);
  pair(10, 0, 3, 13, LOOK.rib);
  pair(10, 13, 2, 3, LOOK.rib);
  pair(13, 18, 11, 1, LOOK.jacketDark);
  pair(13, 28, 7, 1, LOOK.jacketDark);
  pair(13, 29, 1, 5, LOOK.jacketDark);
  pair(10, 41, 14, 7, LOOK.rib);
  if (N === 48) {
    c.fillStyle = LOOK.crab;
    CRAB.forEach((row, j) => [...row].forEach((k, i) => k === "o" && c.fillRect(mid - 5 + i, 15 + j, 1, 1)));
    for (let x = 11; x < 24; x += 2) pair(x, 41, 1, 7, LOOK.ribLight);
  }
}

/** A ball pushed into shape by `shape`. Smooth, because at this size every facet would get its own outline. */
function form(detail: number, shape: (p: THREE.Vector3) => void) {
  const ball = new THREE.IcosahedronGeometry(1, detail);
  ball.deleteAttribute("uv");
  ball.deleteAttribute("normal");
  const g = mergeVertices(ball);
  ball.dispose();
  const a = g.attributes.position;
  const v = new THREE.Vector3();
  for (let i = 0; i < a.count; i++) {
    shape(v.fromBufferAttribute(a, i));
    a.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** Chest and shoulders in one: broad at the top, where the sleeves come out, and a little narrower at the hem. */
function chest(p: THREE.Vector3) {
  const square = (v: number, by: number) => Math.sign(v) * Math.abs(v) ** by;
  const high = p.y;
  const drop = Math.max(0, high) * p.x * p.x * 0.05;
  p.set(square(p.x, 0.66) * (0.134 + 0.012 * high), square(high, 0.62) * 0.135 - drop, square(p.z, 0.66) * (0.09 - 0.006 * high));
}

/**
 * Builds a solid out of small cubes and then melts it: every corner moves towards its neighbours a few times, which
 * turns the steps into curves. Each square keeps its own colour, so it is still painted pixel by pixel. `at` says what is
 * in each place: x and z run from -w/2 to w/2 - 1, y from 0. `picks` splits the squares into
 * separate meshes, and `repaint` can give one of them other colours on the same shape.
 */
function melted(w: number, h: number, d: number, soft: number, at: (x: number, y: number, z: number) => Paint | null, picks: { pick: (p: Paint) => boolean; repaint?: (x: number, y: number, z: number) => Paint | null }[]) {
  const W = w / 2;
  const D = d / 2;
  const cells = new Map<number, Paint>();
  const key = (x: number, y: number, z: number) => (x + W + 1) * 10000 + (y + 1) * 100 + (z + D + 1);
  for (let x = -W; x < W; x++)
    for (let y = 0; y < h; y++)
      for (let z = -D; z < D; z++) {
        const p = at(x, y, z);
        if (p) cells.set(key(x, y, z), p);
      }
  const SIDES: [[number, number, number], number[][]][] = [
    [[0, 0, 1], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]]],
    [[0, 0, -1], [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]]],
    [[1, 0, 0], [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]]],
    [[-1, 0, 0], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]]],
    [[0, 1, 0], [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]]],
    [[0, -1, 0], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]]],
  ];
  const corners: THREE.Vector3[] = [];
  const known = new Map<number, number>();
  const beside: Set<number>[] = [];
  const corner = (x: number, y: number, z: number) => {
    const k = key(x, y, z);
    let i = known.get(k);
    if (i === undefined) {
      i = corners.push(new THREE.Vector3(x, y, z)) - 1;
      known.set(k, i);
      beside.push(new Set());
    }
    return i;
  };
  const quads: { q: number[]; p: Paint; x: number; y: number; z: number }[] = [];
  for (let x = -W; x < W; x++)
    for (let y = 0; y < h; y++)
      for (let z = -D; z < D; z++) {
        const p = cells.get(key(x, y, z));
        if (!p) continue;
        for (const [n, c] of SIDES) {
          if (cells.has(key(x + n[0], y + n[1], z + n[2]))) continue;
          const q = c.map((o) => corner(x + o[0], y + o[1], z + o[2]));
          quads.push({ q, p, x, y, z });
          q.forEach((i, j) => {
            beside[i].add(q[(j + 1) % 4]);
            beside[i].add(q[(j + 3) % 4]);
          });
        }
      }
  const mean = new THREE.Vector3();
  // In and back out by turns, so that it gets smoother without getting smaller
  for (let k = 0; k < soft * 2; k++) {
    const pull = k % 2 ? -0.52 : 0.5;
    const next = corners.map((c, i) => {
      mean.set(0, 0, 0);
      beside[i].forEach((j) => mean.add(corners[j]));
      return c.clone().lerp(mean.divideScalar(beside[i].size), pull);
    });
    next.forEach((c, i) => corners[i].copy(c));
  }
  const normals = corners.map(() => new THREE.Vector3());
  const e = new THREE.Vector3();
  const f = new THREE.Vector3();
  quads.forEach(({ q }) => {
    e.subVectors(corners[q[2]], corners[q[0]]).cross(f.subVectors(corners[q[3]], corners[q[1]]));
    q.forEach((i) => normals[i].add(e));
  });
  // The light goes by a still smoother shape, so that no trace of a step shows in the shading
  for (let k = 0; k < 5; k++) {
    const next = normals.map((n, i) => {
      const sum = n.clone().normalize();
      beside[i].forEach((j) => sum.add(mean.copy(normals[j]).normalize()));
      return sum;
    });
    next.forEach((n, i) => normals[i].copy(n));
  }
  normals.forEach((n) => n.normalize());
  const c = new THREE.Color();
  return picks.map(({ pick, repaint }) => {
    const pos: number[] = [];
    const nor: number[] = [];
    const col: number[] = [];
    quads.forEach(({ q, p, x, y, z }) => {
      if (!pick(p)) return;
      c.set(LOOK[repaint?.(x, y, z) ?? p]);
      [0, 1, 2, 0, 2, 3].forEach((j) => {
        const v = corners[q[j]];
        const n = normals[q[j]];
        pos.push(v.x * U, v.y * U, v.z * U);
        nor.push(n.x, n.y, n.z);
        col.push(c.r, c.g, c.b);
      });
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    return g;
  });
}

/** Counts from the middle outwards, the same on both sides: 0 is the first cube left and right of it. */
const beside = (x: number) => (x < 0 ? -x - 1 : x);
/** Inside a rounded block, `r` being half its size each way in cubes. */
const within = (x: number, z: number, rx: number, rz: number, square = 2.7) => Math.abs((x + 0.5) / rx) ** square + Math.abs((z + 0.5) / rz) ** square < 1;

/** Half the width of the face at each height, from the chin up: a full jaw, then straight up to the temples. */
const FACE = [5, 7, 8.2, 9, 9.3, 9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.4, 9.2, 9, 9, 8.8, 8.4, 7.6, 6.4, 4.6];

type Spot = [number, number, number];
/** Waves of hair, each from its root over a middle to its tip, with its thickness: up off the forehead and over to one side. */
const LOCKS: [Spot, Spot, Spot, number][] = [
  // The front, lifted off the forehead, each wave falling over the next
  [[-0.094, 0.08, 0.056], [-0.146, 0.098, 0.066], [-0.132, 0.14, 0.05], 0.02],
  [[-0.074, 0.1, 0.076], [-0.134, 0.132, 0.098], [-0.104, 0.178, 0.07], 0.025],
  [[-0.046, 0.108, 0.088], [-0.082, 0.166, 0.122], [-0.026, 0.19, 0.084], 0.027],
  [[-0.01, 0.11, 0.094], [-0.026, 0.178, 0.132], [0.044, 0.178, 0.104], 0.028],
  [[0.03, 0.11, 0.092], [0.044, 0.186, 0.12], [0.098, 0.168, 0.08], 0.028],
  [[0.064, 0.102, 0.08], [0.108, 0.148, 0.1], [0.142, 0.124, 0.066], 0.024],
  [[0.09, 0.08, 0.058], [0.138, 0.104, 0.066], [0.14, 0.08, 0.036], 0.019],
  // Over the crown
  [[-0.086, 0.126, 0.026], [-0.126, 0.158, -0.014], [-0.112, 0.112, -0.07], 0.032],
  [[-0.036, 0.152, 0.044], [-0.05, 0.196, 0.0], [-0.056, 0.148, -0.08], 0.034],
  [[0.024, 0.154, 0.044], [0.05, 0.198, 0.006], [0.03, 0.146, -0.08], 0.034],
  [[0.082, 0.126, 0.028], [0.126, 0.152, -0.01], [0.106, 0.108, -0.07], 0.032],
];

/** Which wave of hair is in a place, or -1, and whether the light catches it there: on top, along the middle. */
function lockAt(px: number, py: number, pz: number): [number, boolean] {
  let best = -1;
  let near = 1;
  let bright = false;
  LOCKS.forEach(([a, b, c, r], i) => {
    // Nowhere near this one
    if ([px, py, pz].some((v, j) => v < Math.min(a[j], b[j], c[j]) - r || v > Math.max(a[j], b[j], c[j]) + r)) return;
    for (let k = 0; k <= 10; k++) {
      const t = k / 10;
      const u = 1 - t;
      const at = (j: 0 | 1 | 2) => u * u * a[j] + 2 * u * t * b[j] + t * t * c[j];
      const thick = r * (1 - 0.55 * Math.max(0, (t - 0.4) / 0.6) ** 2);
      const d = Math.hypot(px - at(0), py - at(1), pz - at(2)) / thick;
      if (d < near) {
        near = d;
        best = i;
        bright = t > 0.3 && t < 0.85 && (py - at(1)) / thick > 0.42;
      }
    }
  });
  return [best, bright];
}

type Eyes = "open" | "down" | "shut";
type Mouth = "smile" | "grin" | "oh";
/** The head, 24 cubes across and 36 high with its hair, for one face. */
function headAt(eyes: Eyes, mouth: Mouth) {
  return (x: number, y: number, z: number): Paint | null => {
    const o = beside(x);
    // Middle of the face in cubes: the skull runs from the chin, 2 up, to the crown
    const row = y - 2;
    const half = FACE[row] ?? 0;
    const deep = half * (row < 3 ? 0.86 : 1);
    const face = half > 0 && within(x, z, half, deep);
    /** How far in front of everything else at this spot: 0 is the skin itself. */
    const front = half > 0 && !within(x, z + 1, half, deep) && z > 0;
    const px = (x + 0.5) * U;
    const py = (y + 0.5) * U - HEAD_MID;
    const pz = (z + 0.5) * U;

    // Hair before skin, so that it falls over the forehead
    const [wave, bright] = lockAt(px, py, pz);
    if (wave >= 0) return bright ? "hairLight" : "hair";
    const line = z > 5 ? 20 : z > 2 ? 16 - Math.max(0, 4 - z) : z > -2 ? 12 : 5;
    const close = row >= line && row < 24 && within(x, z, Math.max(half, 6) + 0.9, Math.max(deep, 6) + 0.9);
    if (close && (!face || row > 18 || z < 3)) return "hair";

    // Ears
    if (o >= 9 && o <= 10 && row >= 8 && row <= 12 && z >= -3 && z <= -1 && !(o === 10 && (row === 8 || row === 12))) return o === 9 && z === -2 && row > 8 && row < 12 ? "skinDark" : "skin";
    // Nose: straight, one cube proud of the face
    if (o === 0 && z === Math.floor(deep) && row >= 7 && row <= 12) return row === 7 ? "skinDark" : row >= 11 ? null : "skinLight";
    if (!face) {
      // Neck
      return row < 3 && within(x, z + 1, 4.6, 4.4) ? (row >= 0 ? "skinDark" : "skin") : null;
    }
    if (!front) return row === 0 ? "skinDark" : "skin";
    // The face itself
    if (row === 17 && o >= 2 && o <= 5) return "brows";
    if (row >= 9 && row <= 13 && o >= 2 && o <= 7) {
      if (eyes === "shut") return row === 11 && o >= 3 && o <= 6 ? "eyes" : "lens";
      if (eyes === "down") {
        // Lids lowered over what he is working on
        if (row >= 12) return "skinLight";
        if (row === 11) return o >= 3 && o <= 6 ? "eyes" : "lens";
        return o === 4 || o === 5 ? "eyes" : o === 3 || o === 6 ? "white" : "lens";
      }
      // Dark, wide open eyes behind clear glass
      if (row >= 10 && row <= 12 && (o === 4 || o === 5)) return row === 12 && (x === -6 || x === 4) ? "glint" : "eyes";
      // The white of the eye, one cube on either side
      if (row >= 10 && row <= 11 && (o === 3 || o === 6)) return "white";
      return "lens";
    }
    if (mouth === "oh") {
      if (row >= 2 && row <= 5 && o <= (row === 2 || row === 5 ? 1 : 2)) return "mouth";
    } else if (mouth === "grin") {
      if (row === 5 && o <= 3) return "glint";
      if (row === 4 && o <= 3) return "mouth";
      if (row === 3 && o <= 2) return "mouth";
      if (row === 5 && o === 4) return "mouth";
    } else {
      if (row === 4 && o <= 3) return "mouth";
      if (row === 5 && (o === 3 || o === 4)) return "mouth";
      if (row === 3 && o <= 1) return "skinDark";
    }
    if (row === 1 && o <= 2) return "skinLight";
    return o >= 8 || row === 0 ? "skinDark" : "skin";
  };
}
/** Height of the middle of the skull above the bottom row, in metres. */
const HEAD_MID = 14 * U;

/**
 * A sleeve in one piece from inside the shoulder to the wrist, so that nothing shows where arm and body meet or where
 * the elbow bends. `set` lays it along the arm again.
 */
function createSleeve() {
  const LONG = 26;
  const ROUND = 14;
  const g = new THREE.BufferGeometry();
  const count = (LONG + 1) * (ROUND + 1);
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3);
  const col = new Float32Array(count * 3);
  const index: number[] = [];
  const c = new THREE.Color();
  for (let i = 0; i <= LONG; i++) {
    const t = i / LONG;
    // A cream band round the upper arm and a ribbed cuff
    c.set(t > 0.93 ? LOOK.rib : t > 0.9 ? LOOK.ribLight : t > 0.4 && t < 0.47 ? LOOK.tee : LOOK.jacket);
    for (let j = 0; j <= ROUND; j++) {
      c.toArray(col, (i * (ROUND + 1) + j) * 3);
      if (i === LONG || j === ROUND) continue;
      const a = i * (ROUND + 1) + j;
      const b = a + ROUND + 1;
      index.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  g.setAttribute("position", pos);
  g.setAttribute("normal", nor);
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setIndex(index);
  const path = new THREE.CatmullRomCurve3([0, 1, 2, 3, 4].map(() => new THREE.Vector3()), false, "centripetal");
  const p = new THREE.Vector3();
  const along = new THREE.Vector3();
  const n = new THREE.Vector3();
  const b = new THREE.Vector3();
  const v = new THREE.Vector3();
  return {
    geometry: g,
    set(root: THREE.Vector3, shoulder: THREE.Vector3, elbow: THREE.Vector3, wrist: THREE.Vector3) {
      const [p0, p1, p2, p3, p4] = path.points;
      p0.copy(root);
      p1.copy(shoulder);
      p2.lerpVectors(shoulder, elbow, 0.96);
      p3.lerpVectors(elbow, wrist, 0.3);
      p4.copy(wrist);
      n.set(0, 0, 1);
      for (let i = 0; i <= LONG; i++) {
        const t = i / LONG;
        path.getPoint(t, p);
        path.getTangent(t, along);
        // Carried along from ring to ring, so the sleeve doesn't twist
        n.addScaledVector(along, -n.dot(along)).normalize();
        b.crossVectors(along, n);
        const cuff = t > 0.93 ? 0.031 : t > 0.88 ? 0.04 : 0;
        const r = cuff || lerp(0.056, 0.041, smoothstep(0.15, 0.85, t));
        for (let j = 0; j <= ROUND; j++) {
          const a = (j / ROUND) * Math.PI * 2;
          v.copy(n).multiplyScalar(Math.cos(a)).addScaledVector(b, Math.sin(a));
          const k = i * (ROUND + 1) + j;
          nor.setXYZ(k, v.x, v.y, v.z);
          pos.setXYZ(k, p.x + v.x * r, p.y + v.y * r, p.z + v.z * r);
        }
      }
      pos.needsUpdate = nor.needsUpdate = true;
      g.computeBoundingSphere();
    },
  };
}

export function createPilot(): Pilot {
  const group = new THREE.Group();
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T) => {
    trash.push(d);
    return d;
  };
  type Tint = [number, number, number];
  const glow = { value: 0.8 };
  /**
   * Paint for a sprite. Its shades don't come from the sun but are laid on as an artist would, always from the upper
   * left of the picture: light, plain and dark, with a clean edge between them. `dark` tints the shade.
   */
  const paint = (colour: string, dark: Tint, o: { light?: Tint; map?: THREE.Texture; vertexColors?: boolean; flat?: boolean; edge?: number } = {}) => {
    const light = o.light ?? [1.24, 1.22, 1.16];
    const m = keep(new THREE.MeshStandardMaterial({ color: colour, map: o.map ?? null, vertexColors: o.vertexColors ?? false, roughness: 1 }));
    m.onBeforeCompile = (s) => {
      s.uniforms.uGlow = glow;
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform float uGlow;")
        .replace(
          "#include <emissivemap_fragment>",
          `#include <emissivemap_fragment>
${
  o.flat
    ? ""
    : `float turned = dot(normal, vec3(-0.46, 0.66, 0.60));
diffuseColor.rgb *= turned > 0.80 ? vec3(${light.map((d) => d.toFixed(2)).join(", ")}) : turned > ${(o.edge ?? 0.12).toFixed(2)} ? vec3(1.0) : vec3(${dark.map((d) => d.toFixed(2)).join(", ")});`
}
totalEmissiveRadiance = diffuseColor.rgb * uGlow;
diffuseColor.rgb *= 0.1;`
        );
    };
    m.customProgramCacheKey = () => `sprite-${dark.join()}-${light.join()}-${o.edge ?? ""}-${!!o.map}-${!!o.vertexColors}-${!!o.flat}`;
    softEdges(m, "lit");
    return m;
  };
  const WARM: Tint = [0.66, 0.54, 0.48];
  const COOL: Tint = [0.42, 0.56, 0.58];
  const skin = paint(LOOK.skin, WARM, { light: [1.16, 1.24, 1.42] });
  // Hardly any shade on the face itself: it would age him
  const face = paint("#ffffff", [0.9, 0.84, 0.8], { vertexColors: true, light: [1, 1, 1], edge: -0.3 });
  const cloth = paint("#ffffff", COOL, { vertexColors: true });
  const rib = paint(LOOK.rib, COOL);
  const jeans = paint(LOOK.jeans, COOL);
  const shoes = paint(LOOK.shoes, WARM);
  const hair = paint("#ffffff", [0.8, 0.8, 0.85], { vertexColors: true });
  const frame = paint(LOOK.glasses, [1, 1, 1], { flat: true });
  const gleam = paint(LOOK.glassesLight, [1, 1, 1], { flat: true });
  const coatMap = keep(painted(COAT.squares, COAT.squares, LOOK.jacket, (c, w) => w >= 12 && drawCoat(c, w)));
  const coat = paint("#ffffff", COOL, { map: coatMap });
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  /** Lays a picture on a shape from the front. What faces sideways or back takes the colour at the picture's edge. */
  const project = (geo: THREE.BufferGeometry, wide: number, high: number, from: number) => {
    const p = geo.attributes.position;
    const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      uv.setXY(i, p.getZ(i) < from ? (x < 0 ? 0.01 : 0.99) : 0.5 + x / wide, 0.5 + p.getY(i) / high);
    }
    geo.setAttribute("uv", uv);
    return geo;
  };

  // Torso, leaning on the backrest, with a ribbed collar that stands open round the neck
  const torso = new THREE.Group();
  torso.position.copy(HIP);
  group.add(torso);
  add(torso, project(form(16, chest), COAT.size, COAT.size, 0.01), coat, 0, 0.082, 0);
  const collar = add(torso, new THREE.TorusGeometry(0.07, 0.019, 8, 24, Math.PI * 1.36), rib, 0, 0.212, 0.0);
  collar.rotation.set(Math.PI / 2 - 0.16, 0, 0);
  collar.geometry.rotateZ(Math.PI * 0.82);

  // Legs reach forward under the dashboard
  [-0.07, 0.07].forEach((x) => {
    const thigh = add(group, new THREE.CapsuleGeometry(0.057, 0.2, 6, 14), jeans, x, 0.505, 0.03);
    thigh.rotation.x = Math.PI / 2;
    add(group, new THREE.CapsuleGeometry(0.048, 0.1, 6, 14), jeans, x, 0.44, 0.17);
    add(group, new THREE.CapsuleGeometry(0.036, 0.07, 6, 12).rotateX(Math.PI / 2), shoes, x, 0.4, 0.2);
  });

  // Head
  const head = new THREE.Group();
  head.position.copy(NECK);
  head.scale.setScalar(HEAD_SIZE);
  group.add(head);
  const isHair = (p: Paint) => p === "hair" || p === "hairLight";
  const low = HEAD - HEAD_MID;
  const LOOKS: [Eyes, Mouth][] = [["open", "smile"], ["down", "smile"], ["shut", "smile"], ["open", "grin"], ["shut", "grin"], ["open", "oh"]];
  // One shape for all of them, painted differently
  const [mop, ...bare] = melted(28, 34, 28, 6, headAt("open", "smile"), [{ pick: isHair }, ...LOOKS.map(([eyes, mouth]) => ({ pick: (p: Paint) => !isHair(p), repaint: headAt(eyes, mouth) }))]);
  add(head, mop, hair, 0, low, 0);
  const faces = LOOKS.map(([eyes, mouth], i) => ({ eyes, mouth, mesh: add(head, bare[i], face, 0, low, 0) }));

  // Glasses: large heavy black frames with clear glass, standing a little clear of the face
  const glasses = new THREE.Group();
  glasses.position.set(0, HEAD, 9.1 * U);
  head.add(glasses);
  const rounded = (path: THREE.Path, x: number, y: number, w: number, h: number, r: number) => {
    path.moveTo(x - w + r, y - h);
    path.lineTo(x + w - r, y - h).quadraticCurveTo(x + w, y - h, x + w, y - h + r);
    path.lineTo(x + w, y + h - r).quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    path.lineTo(x - w + r, y + h).quadraticCurveTo(x - w, y + h, x - w, y + h - r);
    path.lineTo(x - w, y - h + r).quadraticCurveTo(x - w, y - h, x - w + r, y - h);
  };
  [-1, 1].forEach((s) => {
    const rim = new THREE.Shape();
    rounded(rim, 0, 0, 4.15 * U, 4 * U, 1.3 * U);
    const hole = new THREE.Path();
    rounded(hole, 0, -0.55 * U, 3.05 * U, 2.6 * U, 0.8 * U);
    rim.holes.push(hole);
    const side = new THREE.Group();
    side.position.set(s * 5 * U, 0, -0.004);
    side.rotation.y = s * 0.13;
    glasses.add(side);
    add(side, new THREE.ExtrudeGeometry(rim, { depth: U, bevelEnabled: false, curveSegments: 5 }), frame);
    // A small gleam at the corner
    add(side, new THREE.BoxGeometry(1.8 * U, 0.55 * U, 0.002), gleam, s * 2 * U, 3.1 * U, U + 0.0005);
    const arm = add(glasses, new THREE.BoxGeometry(0.9 * U, 1.7 * U, 10 * U), frame, s * 9.35 * U, 2.6 * U, -5 * U);
    arm.rotation.y = s * -0.06;
  });
  add(glasses, new THREE.BoxGeometry(2.4 * U, 1.5 * U, U), frame, 0, 1.4 * U, 0.002);

  // Arms: a sleeve in one piece, and a hand
  const arms = [-1, 1].map((side) => {
    const sleeve = createSleeve();
    add(group, sleeve.geometry, cloth).frustumCulled = false;
    // The hand points down its own -Y with its back to +Z
    const hand = new THREE.Group();
    group.add(hand);
    // Closed round a lever, four fingers across the front and the thumb over them
    const fist = new THREE.Group();
    hand.add(fist);
    add(fist, form(5, (p) => p.set(Math.sign(p.x) * Math.abs(p.x) ** 0.7 * 0.034, p.y * 0.03, Math.sign(p.z) * Math.abs(p.z) ** 0.7 * 0.034)), skin, 0, -0.018, 0);
    [-0.027, -0.009, 0.009, 0.027].forEach((z, i) =>
      add(fist, new THREE.CapsuleGeometry(0.0105, [0.03, 0.036, 0.036, 0.032][i], 4, 10).rotateZ(Math.PI / 2), skin, side * 0.002, -0.044, z)
    );
    // Open, to wave
    const palm = new THREE.Group();
    hand.add(palm);
    add(palm, form(5, (p) => p.set(Math.sign(p.x) * Math.abs(p.x) ** 0.8 * 0.038, p.y * 0.038, p.z * 0.02)), skin, 0, -0.026, 0);
    [-0.027, -0.009, 0.009, 0.027].forEach((x, i) => {
      const finger = add(palm, new THREE.CapsuleGeometry(0.0098, [0.022, 0.032, 0.032, 0.022][i], 4, 10), skin, x * 1.12, i === 0 || i === 3 ? -0.064 : -0.07, 0);
      finger.rotation.z = x * 5;
    });
    const out = add(palm, new THREE.CapsuleGeometry(0.0108, 0.026, 4, 10), skin, -side * 0.043, -0.032, 0.004);
    out.rotation.z = -side * 0.8;
    return { side, sleeve, hand, palm, fist, root: new THREE.Vector3(side * 0.05, 0.625, -0.095), shoulder: new THREE.Vector3(side * 0.118, 0.632, -0.095), at: new THREE.Vector3(side * 0.13, 0.6, 0.15) };
  });
  let yaw = 0;
  const elbow = new THREE.Vector3();
  const way = new THREE.Vector3();
  const out = new THREE.Vector3();
  const back = new THREE.Vector3();
  const turn = new THREE.Matrix4();
  const bend = ({ side, sleeve, hand, palm, fist, root, shoulder, at }: (typeof arms)[number], up: number) => {
    const reach = Math.min(at.distanceTo(shoulder), UPPER_ARM + FOREARM - 0.01);
    const half = (UPPER_ARM ** 2 - FOREARM ** 2 + reach ** 2) / (2 * reach);
    way.subVectors(at, shoulder).normalize();
    // Elbows hang outwards, and swing out to the side for a raised hand
    out.set(side * (0.6 + 0.6 * up), -1 + 0.5 * up, -0.1);
    out.addScaledVector(way, -out.dot(way)).normalize();
    elbow.copy(shoulder).addScaledVector(way, half).addScaledVector(out, Math.sqrt(Math.max(0, UPPER_ARM ** 2 - half ** 2)));
    way.multiplyScalar(reach).add(shoulder);
    hand.position.copy(way);
    root.z = shoulder.z;
    sleeve.set(root, shoulder, elbow, hand.position);
    // It lies on what it holds with its back up, and shows its open palm to wave
    way.subVectors(hand.position, elbow).normalize().lerp(out.set(side * 0.18, 1, 0.1), up * 0.75).normalize().negate();
    back.set(-Math.sin(yaw) * up, 1 - up, -Math.cos(yaw) * up);
    back.addScaledVector(way, -back.dot(way)).normalize();
    hand.quaternion.setFromRotationMatrix(turn.makeBasis(out.crossVectors(way, back), way, back));
    palm.visible = up > 0.35;
    fist.visible = !palm.visible;
  };

  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });

  let raised = 0;
  let pitch = 0;
  const goal = new THREE.Vector3();
  /** Which arm waves: the one away from the viewer, so it never covers his face. */
  let waver = -1;

  return {
    group,
    head,
    light(day, extra) {
      // The same by day and by night: a sprite carries its own light. A little less under a bright sky
      glow.value = 0.92 + extra * 0.3 - 0.06 * day;
    },
    update({ elapsed, dt, yaw: wantYaw, pitch: wantPitch, effort, waving, pull }) {
      const beat = onSteps(elapsed);
      // Unhurried, as when somebody is absorbed in something
      const ease = Math.min(1, dt * (waving ? 7 : 4));
      yaw += (wantYaw - yaw) * ease;
      pitch += (wantPitch - pitch) * ease;
      raised += ((waving ? 1 : 0) - raised) * Math.min(1, dt * 9);
      const breath = Math.sin(beat * 2.2) * 0.006;
      // Braced and bent forward at speed
      const lean = effort * 0.22;
      torso.rotation.x = -0.1 + lean;
      torso.position.y = HIP.y + breath * 0.5;
      const bob = effort * Math.sin(elapsed * 17) * 0.008;
      head.position.set(NECK.x, NECK.y + breath + bob - lean * 0.06, NECK.z + lean * 0.22);
      head.rotation.set(-pitch + lean * 0.3, yaw * 0.85, waving ? Math.sin(onSteps(elapsed, 10) * 6) * 0.05 + 0.08 : 0, "YXZ");
      torso.rotation.y = yaw * 0.18;
      // Now and then he blinks
      const shut = beat % 3.7 < 0.16 || (beat % 11.1 > 0.32 && beat % 11.1 < 0.46);
      let mouth: Mouth = raised > 0.4 ? "grin" : "smile";
      let eyes: Eyes = shut ? "shut" : mouth === "smile" && pitch < -0.16 ? "down" : "open";
      const speaks = voice.level();
      if (speaks !== null) {
        // His mouth opens as wide as he is loud, drawn anew twelve times a second like everything about him
        mouth = speaks > 0.6 ? "grin" : speaks > 0.22 ? "oh" : "smile";
        eyes = shut && mouth !== "oh" ? "shut" : "open";
      }
      faces.forEach((f) => (f.mesh.visible = f.eyes === eyes && f.mouth === mouth));

      // A hand on each lever, until there is somebody to wave to
      if (raised < 0.05) waver = yaw < -0.3 ? 1 : -1;
      const swing = Math.sin(onSteps(elapsed, 12) * 9) * 0.05;
      arms.forEach((a) => {
        const up = a.side === waver ? raised : 0;
        goal.set(a.side * 0.14, 0.645 + bob, 0.17 + pull[a.side > 0 ? 1 : 0] * 0.06);
        goal.lerp(way.set(a.side * (0.3 - swing), 0.82, 0.03), up);
        a.at.lerp(goal, Math.min(1, dt * 14));
        a.shoulder.z = NECK.z + lean * 0.16;
        bend(a, up);
      });
    },
    dispose() {
      trash.forEach((d) => d.dispose());
    },
  };
}
