import * as THREE from "three";
import { BlockSet, Build, roughen, type Style } from "@/lib/world/blocks";
import { FAR_SHORE, HOUSES, laneZ, YARDS, type House } from "@/lib/world/hamlets";
import type { Light } from "@/lib/world/journey";
import { BUILT } from "@/lib/world/pixel-renderer";
import { noise2, onSteps, seeded } from "@/lib/world/kit";
import { bend, onRoad, PLAN_GAP, roadX } from "@/lib/world/road";
import { underWords } from "@/lib/world/words";

/** What it needs from the land it stands on (see terrain.ts). */
export interface Land {
  scene: THREE.Scene;
  blocks: BlockSet;
  high: boolean;
  /** Height of the ground at a place on the plan. */
  height: (x: number, z: number) => number;
  /** Height of the slopes across the lake, or null where there are none. */
  slopes: (x: number, z: number) => number | null;
  /** Metres to the water, less than zero in it. */
  dry: (x: number, z: number) => number;
  /** Whether a low thing there would end up in front of a camera. */
  inTheWay: (x: number, z: number) => boolean;
  plants: { crown: THREE.Material; pine: THREE.Material; hedge: THREE.Material; stone: THREE.Material; tuft: THREE.Material; tuftShape: THREE.BufferGeometry };
  shaded: (g: THREE.BufferGeometry, from: number, to: number, low?: number) => THREE.BufferGeometry;
  keep: <T extends { dispose: () => void }>(d: T) => T;
}

interface Plant {
  /** On the plan. */
  x: number;
  z: number;
  y: number;
  s: [number, number, number];
  turn: number;
  c?: THREE.Color;
}

const WATER = -0.42;

/**
 * The country round about: all that is seen from a distance and never walked to. It is there in few triangles, casts no shadow
 * of its own (see far-shadows.ts), and is kept in stretches of road, so that only what is in the picture is drawn.
 */
export function buildCountry(land: Land) {
  const { scene, blocks, high, height, keep, plants } = land;
  const rand = seeded(9127);
  const col = (h: number) => new THREE.Color(h);
  const all: THREE.Object3D[] = [];
  const trash: { dispose: () => void }[] = [];
  const add = (o: THREE.Object3D) => {
    scene.add(o);
    all.push(o);
    // What people have made keeps its own colours
    if (!(o instanceof THREE.InstancedMesh)) o.traverse((m) => m.layers.enable(BUILT));
    return o;
  };

  // ── Plants, by the stretch ──
  const LENGTH = 34;
  const dummy = new THREE.Object3D();
  const planted = (geo: THREE.BufferGeometry, mat: THREE.Material, list: Plant[]) => {
    const stretches = new Map<number, Plant[]>();
    list.forEach((p) => {
      const k = Math.floor(p.x / LENGTH);
      stretches.set(k, [...(stretches.get(k) ?? []), p]);
    });
    stretches.forEach((some) => {
      const m = new THREE.InstancedMesh(geo, mat, some.length);
      some.forEach((p, i) => {
        const [x, z] = onRoad(p.x, p.z);
        dummy.position.set(x, p.y, z);
        dummy.scale.set(...p.s);
        dummy.rotation.set(0, p.turn, 0);
        dummy.updateMatrix();
        m.setMatrixAt(i, dummy.matrix);
        if (p.c) m.setColorAt(i, p.c);
      });
      m.computeBoundingSphere();
      trash.push(m);
      add(m);
    });
  };

  const free = (x: number, z: number, room: number) =>
    !HOUSES.some((h) => Math.hypot(h.x - x, h.z - z) < Math.max(h.size[0], h.size[2]) * 0.62 + room) && !YARDS.some(([a, b, r]) => Math.hypot(a - x, b - z) < r + room * 0.4) && Math.abs(z - laneZ(x)) > 1.3 + room * 0.5;

  // Trees in the distance are one round crown and a smaller one beside it, on a stem
  const crown = land.shaded(
    (() => {
      const b = new Build(blocks);
      b.rock([1, 0.78, 0.95], "olive", [0, 0, 0], 1, 0.2, 9).rock([0.62, 0.5, 0.6], "olive", [0.72, -0.18, 0.25], 0, 0.2, 4);
      const g = b.merge();
      g.deleteAttribute("color");
      return g;
    })(), -0.7, 0.5, 0.55
  );
  const stem = keep(new Build(blocks).prism(0.08, 0.16, 1, 5, "bark", [0, 0.5, 0]).merge());
  const cone = (r: number, h: number, y: number, turn: number) => new THREE.ConeGeometry(r, h, 6).rotateY(turn).translate(0, y, 0).toNonIndexed();
  const pine = land.shaded(
    (() => {
      const b = new Build(blocks);
      [[0.7, 1.0, 0.75], [0.52, 0.95, 1.35], [0.32, 0.85, 1.95]].forEach(([r, h, y], i) => b.geo(cone(r, h, y, i * 0.8), "olive"));
      const g = b.merge();
      g.deleteAttribute("color");
      return g;
    })(), 0.3, 2.2, 0.55
  );
  const crowns: Plant[] = [];
  const stems: Plant[] = [];
  const pines: Plant[] = [];
  const tree = (x: number, z: number, size: number) => {
    const y = height(x, z);
    const tall = 1.5 * size;
    stems.push({ x, z, y: y - 0.1, s: [size, tall, size], turn: rand() * 3 });
    crowns.push({ x, z, y: y + tall + 0.35 * size, s: [1.45 * size, (1.25 + rand() * 0.4) * size, 1.4 * size], turn: rand() * 6.28, c: col(0x5f9142).lerp(col(0xa3bd55), rand()) });
  };
  const fir = (x: number, z: number, y: number, size: number) => {
    stems.push({ x, z, y: y - 0.1, s: [size * 0.9, size * 0.6, size * 0.9], turn: 0 });
    pines.push({ x, z, y: y - 0.05, s: [size, size * (0.95 + rand() * 0.3), size], turn: rand() * 6.28, c: col(0x3c6650).lerp(col(0x5f8a58), rand()) });
  };
  // Woods on the hills behind the lane, broad trees by the tea and more and more pines towards the mountains
  for (let i = 0; i < (high ? 2300 : 1150); i++) {
    const x = -96 + rand() * 250;
    const z = 22.5 + Math.pow(rand(), 0.8) * 66;
    const thick = noise2(x * 0.075 + 31, z * 0.09 + 8);
    if (thick < 0.53 - Math.max(0, z - 34) * 0.0035 || !free(x, z, 1.6)) continue;
    const pineLand = x > 58 + noise2(x * 0.1, z * 0.1) * 30 - 15;
    if (pineLand) fir(x, z, height(x, z), 1.25 + rand() * 1.1);
    else tree(x, z, 1.05 + rand() * 0.75);
  }
  // To the west, where the walk begins, and past its end in the east
  for (let i = 0; i < (high ? 300 : 150); i++) {
    const west = i % 2 === 0;
    const x = west ? -36 - rand() * 60 : 122 + rand() * 46;
    const z = -30 + rand() * 50;
    if (noise2(x * 0.09 + 12, z * 0.09) < 0.47 || land.dry(x, z) < 2) continue;
    if (west) tree(x, z, 1.05 + rand() * 0.8);
    else fir(x, z, height(x, z), 1.3 + rand() * 1.1);
  }
  // The bare hill at the end of the lake
  for (let i = 0; i < 260; i++) {
    const x = 85 + rand() * 13;
    const z = -9 - rand() * 23;
    // Lower ones, and none close by, under the last headline
    const read = x > 84.5 && x < 97;
    if (read && z > -20) continue;
    if (land.dry(x, z) < 2.4 || noise2(x * 0.24 + 4, z * 0.24) < 0.4) continue;
    fir(x, z, height(x, z), read ? 0.7 + rand() * 0.4 : 0.95 + rand() * 0.95);
  }
  // And the feet of the mountains across the water
  for (let i = 0; i < (high ? 1500 : 700); i++) {
    const x = -20 + rand() * 170;
    const z = -40 - rand() * 13;
    const y = land.slopes(x, z);
    if (y === null || y < 0.1 || y > 5.5 || noise2(x * 0.13 + 60, z * 0.13) < 0.42 + y * 0.05) continue;
    fir(x, z, y, 1.3 + rand() * 1.1);
  }
  planted(crown, plants.crown, crowns);
  planted(stem, blocks.base, stems);
  planted(pine, plants.pine, pines);

  // Low things between the road and the lane: shrubs in drifts, stones and grass. None of it reaches up into the picture
  const shrub = land.shaded(roughen(new THREE.IcosahedronGeometry(0.5, 1), 0.22, 3), -0.3, 0.3, 0.55);
  const stone = land.shaded(roughen(new THREE.IcosahedronGeometry(0.5, 0), 0.3, 6), -0.3, 0.25, 0.6);
  const shrubs: Plant[] = [];
  const stones: Plant[] = [];
  const grass: Plant[] = [];
  for (let i = 0; i < (high ? 2600 : 1300); i++) {
    const x = -33 + rand() * 158;
    const z = 6.2 + rand() * 26;
    const thick = noise2(x * 0.21 + 80, z * 0.24);
    if (land.dry(x, z) < 1.4 || !free(x, z, 0.4)) continue;
    const y = height(x, z);
    if (thick > 0.6 && !land.inTheWay(x, z)) {
      const s = 0.55 + rand() * 0.75;
      shrubs.push({ x, z, y: y + 0.12 * s, s: [s * 1.25, s * 0.85, s * 1.1], turn: rand() * 6.28, c: col(0x4c8a45).lerp(col(0x9cc354), 0.2 + rand() * 0.6) });
    } else if (thick < 0.27 && rand() < 0.45 && !land.inTheWay(x, z)) {
      const s = 0.25 + Math.pow(rand(), 2) * 0.8;
      stones.push({ x, z, y: y + s * 0.08, s: [s * 1.35, s * 0.8, s * 1.1], turn: rand() * 6.28, c: col(0x868981).lerp(col(0xb3b3a8), rand()) });
    } else if (z < 26) {
      const s = 0.7 + rand() * 0.7;
      grass.push({ x, z, y: y - 0.01, s: [s, s, s], turn: rand() * 6.28, c: col(0x869060).lerp(col(0xb9cc66), rand() * 0.7) });
    }
  }
  // The yard round the map of the robots is looked down on, so what grows there shows
  for (let i = 0; i < 260; i++) {
    const [x, z] = [70.5 + rand() * 18.5, -3.4 + rand() * 10];
    if ((x > 75.6 && x < 85.4 && z < 2.5) || noise2(x * 0.45 + 3, z * 0.5) < 0.5) continue;
    const s = 0.6 + rand() * 0.6;
    if (land.dry(x, z) < 1.6) continue;
    if (i % 9) grass.push({ x, z, y: height(x, z) - 0.01, s: [s, s * 0.8, s], turn: rand() * 6.28, c: col(0x869060).lerp(col(0xb9cc66), rand() * 0.7) });
    else if (i % 2) stones.push({ x, z, y: height(x, z), s: [s * 0.45, s * 0.24, s * 0.4], turn: rand() * 6, c: col(0x9a9a90) });
    else if (z > 5 || x < 73) shrubs.push({ x, z, y: height(x, z) + 0.08, s: [s * 0.9, s * 0.55, s * 0.8], turn: rand() * 6, c: col(0x7aa24e) });
  }
  // Tea on this side of the road too, in rows down to the lane, and vegetables by the farm
  const rows = (x0: number, x1: number, z0: number, z1: number, every: number, size: number) => {
    for (let z = z0; z < z1; z += every)
      for (let x = x0; x < x1; x += size * 1.02) {
        const v = z + Math.sin(x * 0.16) * 0.5;
        if (!free(x, v, 0.2) || noise2(x * 0.2 + 7, v * 0.3) > 0.8 || land.inTheWay(x, v)) continue;
        const s = size * (0.95 + rand() * 0.15);
        shrubs.push({ x: x + (rand() - 0.5) * 0.12, z: v, y: height(x, v) + 0.16 * s, s: [s * 1.2, s * 0.9, s * 0.9], turn: rand() * 0.3, c: col(0x4c8a45).lerp(col(0x9cc354), [0.3, 0.55, 0.75][Math.floor(rand() * 3)]) });
      }
  };
  rows(-32, 3, 12.2, 19, 1.25, 0.95);
  rows(-30, -13, 23.4, 33, 1.25, 0.95);
  rows(34, 44, 22.6, 25, 1.1, 0.6);
  const clear = (of: Plant[]) => of.filter((p) => !underWords(...onRoad(p.x, p.z)));
  // Nor do shrubs hide the way up to the cabin from where the last pictures are taken
  const ahead = (p: Plant) => Math.abs(p.x - 6 * PLAN_GAP) < 11 && p.z < 15;
  planted(shrub, plants.hedge, clear(shrubs).filter((p) => !ahead(p)));
  planted(stone, plants.stone, clear(stones));
  planted(plants.tuftShape, plants.tuft, clear(grass));

  // ── Houses and what goes with them ──
  /** Places parts round a point on the plan, turned with it. */
  const site = (b: Build, x: number, z: number, turn: number, y = height(x, z)) => {
    const [ox, oz] = onRoad(x, z);
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    const to = (lx: number, ly: number, lz: number): [number, number, number] => [ox + lx * c + lz * s, y + ly, oz - lx * s + lz * c];
    return {
      box: (size: [number, number, number], style: Style, lx: number, ly: number, lz: number, tilt = 0) => b.box(size, style, to(lx, ly, lz), [0, turn, tilt], true),
      post: (top: number, low: number, h: number, sides: number, style: Style, lx: number, ly: number, lz: number) => b.prism(top, low, h, sides, style, to(lx, ly, lz), [0, turn, 0]),
      gable: (w: number, rise: number, d: number, style: Style, ly: number, lx = 0, lz = 0) => {
        const shape = new THREE.Shape([new THREE.Vector2(-d / 2, 0), new THREE.Vector2(d / 2, 0), new THREE.Vector2(0, rise)]);
        b.geo(new THREE.ExtrudeGeometry(shape, { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2), style, to(lx, ly, lz), [0, turn, 0]);
      },
    };
  };
  const erect = (b: Build, h: House, y?: number) => {
    const [w, tall, d, rise] = h.size;
    const s = site(b, h.x, h.z, h.turn, y);
    s.box([w, tall + 0.6, d], h.walls, 0, tall / 2 - 0.3, 0);
    s.gable(w + 0.4, rise, d + 0.5, h.roof, tall - 0.03);
    // The side towards the road is the one that is seen
    const n = Math.max(2, Math.round(w / 1.3));
    const facing = h.z > 0 ? -1 : 1;
    const door = Math.floor(n / 2);
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * w;
      if (i === door) s.box([0.5, 1.0, 0.1], "dark", x, 0.45, (facing * d) / 2);
      else s.box([0.46, 0.46, 0.1], "window", x, tall * 0.55, (facing * d) / 2);
    }
    if (tall < 2.6 && rise > 0.6 && h.walls !== "paper") s.box([0.34, 0.8, 0.34], "stone", w * 0.24, tall + rise * 0.75, d * 0.12);
    return s;
  };
  const stretch = (from: number, to: number, more?: (b: Build) => void) => {
    const b = new Build(blocks);
    HOUSES.filter((h) => h.x >= from && h.x < to).forEach((h) => erect(b, h));
    more?.(b);
    add(b.build(false));
  };
  const fence = (b: Build, x0: number, x1: number, z: number) => {
    for (let x = x0; x < x1; x += 1.6) {
      const s = site(b, x, z, 0);
      s.box([0.1, 0.75, 0.1], "bark", 0, 0.3, 0);
      const drop = height(x + 1.6, z) - height(x, z);
      if (x + 1.6 < x1) [0.3, 0.55].forEach((y) => s.box([1.66, 0.07, 0.05], "bark", 0.8, y + drop / 2, 0, Math.atan2(drop, 1.6)));
    }
  };

  // The tea estate
  stretch(-40, 34, (b) => {
    const f = site(b, 9, 29.5, 0.12);
    f.post(0.26, 0.42, 5.6, 8, "leather", 3.1, 2.8, 0.9);
    f.post(0.32, 0.32, 0.25, 8, "cream", 3.1, 5.3, 0.9);
    ([-2.6, 0, 2.6] as const).forEach((x) => f.gable(1.3, 0.5, 1.2, "leather", 3.35, x));
    f.box([2.4, 0.5, 1.1], "leather", -3.4, 0.35, -2.7);
    // The water tower
    const w = site(b, 27.6, 32.6, 0.3);
    ([-1, 1] as const).forEach((x) => ([-1, 1] as const).forEach((z) => w.box([0.12, 3.2, 0.12], "iron", x * 0.6, 1.6, z * 0.6)));
    w.post(0.95, 0.95, 1.3, 9, "boardPale", 0, 3.8, 0);
    w.post(0.05, 1.05, 0.6, 9, "leather", 0, 4.75, 0);
    // Hay
    [[27.3, 21.9], [29.0, 22.9], [30.2, 21.4]].forEach(([x, z], i) => {
      const h = site(b, x, z, i);
      h.post(0.62, 0.78, 0.8, 8, "gold", 0, 0.35, 0);
      h.post(0.1, 0.66, 0.6, 8, "gold", 0, 1.0, 0);
    });
    // The windmill, but for its sails
    const m = site(b, 31.5, 26.8, 0);
    m.post(0.85, 1.35, 4.0, 8, "cream", 0, 1.9, 0);
    m.post(0.1, 1.0, 1.0, 8, "leather", 0, 4.35, 0);
    m.box([0.5, 1.0, 0.12], "dark", 0, 0.5, -1.25);
    m.box([0.36, 0.36, 0.12], "window", 0, 2.4, -1.05);
    fence(b, 11, 26, 18.3);
  });
  // The farm
  stretch(34, 62, (b) => {
    const f = site(b, 49.2, 29.4, 0);
    f.post(0.85, 0.85, 3.8, 10, "steel", 0, 1.8, 0);
    f.post(0.15, 0.9, 0.5, 10, "iron", 0, 3.95, 0);
    const barn = site(b, 45.5, 27.5, 0.25);
    barn.box([1.5, 1.8, 0.12], "cream", 0.1, 0.8, -1.82);
    barn.box([1.2, 1.55, 0.14], "redBoards", 0.1, 0.72, -1.84);
    fence(b, 48, 62, 23.6);
    [[56.6, 27], [58.8, 28.4], [60.6, 26.6]].forEach(([x, z], i) => {
      const h = site(b, x, z, i * 0.7);
      b.prism(0.55, 0.55, 0.9, 9, "gold", [onRoad(x, z)[0], height(x, z) + 0.5, onRoad(x, z)[1]], [Math.PI / 2, 0, i * 0.8]);
      if (i === 1) h.box([0.12, 0.1, 0.12], "gold", 0, 1.1, 0);
    });
  });
  // The town
  stretch(62, 87, (b) => {
    // The tower of the church, at the end towards the road
    const c = site(b, 73.6, 31.2, 0.05);
    c.box([1.5, 5.0, 1.5], "paper", 0, 2.3, -2.6);
    c.post(0.03, 1.12, 2.6, 4, "roof", 0, 6.0, -2.6);
    c.box([0.42, 0.7, 0.1], "window", 0, 3.7, -3.36);
    c.box([0.08, 0.7, 0.08], "gold", 0, 7.5, -2.6);
    c.box([0.34, 0.08, 0.08], "gold", 0, 7.6, -2.6);
    [[66, 22.6], [73.4, 22.4], [77.2, 22.0], [84.6, 23.4]].forEach(([x, z]) => {
      const p = site(b, x, z, 0);
      p.post(0.04, 0.05, 2.0, 5, "iron", 0, 1.0, 0);
      p.box([0.22, 0.26, 0.22], "bulb", 0, 2.05, 0);
    });
    fence(b, 63.5, 71, 22.9);
  });
  // The depot of the robots, and the masts beyond it
  stretch(87, 130, (b) => {
    const d = site(b, 90.2, 19.6, -0.12);
    ([-2.3, 0, 2.3] as const).forEach((x, i) => d.box([1.7, 1.8, 0.14], i === 1 ? "dark" : "orange", x, 0.9, -2.12));
    d.box([7.7, 0.3, 0.12], "cream", 0, 2.35, -2.12);
    // Round the map: a place to charge, with two of them asleep in it, a few pallets, and cones
    const dock = site(b, 82.2, -3.95, -0.05);
    dock.box([3.9, 0.1, 1.3], "concrete", 0, 0.03, 0);
    ([-1.3, 0, 1.3] as const).forEach((x) => {
      dock.box([0.5, 0.95, 0.22], "olive", x, 0.5, -0.5);
      dock.box([0.3, 0.2, 0.05], "lamp", x, 0.72, -0.37);
    });
    ([-1.95, -0.65, 0.65, 1.95] as const).forEach((x) => dock.box([0.06, 0.03, 1.2], "gold", x, 0.1, 0));
    ([-1.3, 1.3] as const).forEach((x, i) => {
      dock.box([0.62, 0.24, 0.74], i ? "gold" : "orange", x, 0.26, 0.12);
      dock.box([0.5, 0.05, 0.6], "dark", x, 0.4, 0.12);
      dock.box([0.12, 0.1, 0.04], "lamp", x, 0.27, 0.5);
    });
    const pallet = (x: number, z: number, turn: number, load: Style | null, more = false) => {
      const p = site(b, x, z, turn);
      p.box([0.95, 0.12, 0.95], "board", 0, 0.07, 0);
      if (load) p.box([0.8, 0.5, 0.8], load, 0, 0.38, 0);
      if (more) p.box([0.62, 0.4, 0.62], "cream", 0.04, 0.84, 0.02);
    };
    pallet(86.4, -2.2, 0.2, "orange", true);
    pallet(87.5, -1.5, -0.15, "steel");
    pallet(86.7, -0.6, 0.5, null);
    pallet(88.0, 0.5, 0.3, "teal", true);
    pallet(88.7, 1.7, -0.1, "board");
    [[86.2, 2.7], [87.0, 3.0], [87.9, 3.1], [74.6, -1.4]].forEach(([x, z]) => {
      const c = site(b, x, z, 0.3);
      c.box([0.34, 0.04, 0.34], "dark", 0, 0.03, 0);
      c.post(0.04, 0.13, 0.42, 7, "orange", 0, 0.25, 0);
      c.post(0.075, 0.095, 0.1, 7, "paper", 0, 0.28, 0);
    });
    const crates: [number, number, Style][] = [[84.4, 15.0, "orange"], [85.6, 15.6, "steel"], [95.4, 16.2, "teal"]];
    crates.forEach(([x, z, style], i) => {
      const s = site(b, x, z, 0.2 - i * 0.3);
      s.box([1.0, 0.14, 1.0], "board", 0, 0.05, 0);
      s.box([0.86, 0.62, 0.86], style, 0, 0.42, 0);
      if (i !== 1) s.box([0.7, 0.5, 0.7], "cream", 0.05, 0.98, 0);
    });
    // A lattice mast with a light on top, and two dishes that listen
    const m = site(b, 98.6, 24.8, 0.4);
    for (let i = 0; i < 6; i++) {
      const r = 0.62 - i * 0.085;
      ([[-1, -1], [1, -1], [0, 1]] as const).forEach(([x, z]) => m.box([0.09, 1.6, 0.09], i % 2 ? "cream" : "orange", x * r, 0.8 + i * 1.55, z * r));
      m.box([r * 2.1, 0.07, 0.07], "iron", 0, 1.55 + i * 1.55, -r);
      m.box([r * 2.1, 0.06, 0.06], "iron", 0, 0.8 + i * 1.55, -r, 0.75);
    }
    m.box([0.07, 1.3, 0.07], "iron", 0, 9.9, 0);
    m.box([0.24, 0.24, 0.24], "beacon", 0, 10.6, 0);
    m.box([1.6, 1.3, 1.3], "steel", 2.2, 0.6, 0.2);
    ([[103.4, 22.8, 1.25, 0.5], [106.8, 30.4, 1.6, -0.2]] as const).forEach(([x, z, r, turn]) => {
      const s = site(b, x, z, turn);
      s.post(0.2, 0.4, 1.7, 7, "iron", 0, 0.8, 0);
      const [ox, oz] = onRoad(x, z);
      b.geo(new THREE.ConeGeometry(r, r * 0.45, 12, 1).rotateX(Math.PI), "paper", [ox, height(x, z) + 2.1, oz], [-0.85, turn, 0]);
      b.prism(0.04, 0.04, r * 0.9, 4, "iron", [ox, height(x, z) + 2.1 + r * 0.4, oz - r * 0.45], [-0.85, turn, 0]);
    });
  });
  // Poles along the lane
  {
    for (let k = -3; k < 9; k++) {
      const b = new Build(blocks);
      for (let x = k * 18; x < k * 18 + 18; x += 9) {
        const z = laneZ(x) + 2.0;
        if (HOUSES.some((h) => Math.hypot(h.x - x, h.z - z) < h.size[0] * 0.6 + 0.6)) continue;
        const p = site(b, x, z, 0.05);
        p.post(0.07, 0.11, 4.4, 5, "bark", 0, 2.1, 0);
        p.box([0.1, 0.1, 1.3], "bark", 0, 3.95, 0);
        p.box([0.1, 0.1, 0.9], "bark", 0, 3.55, 0);
      }
      add(b.build(false));
    }
  }

  // ── The lake: a village on the far side, a lighthouse, and two sails ──
  {
    const b = new Build(blocks);
    FAR_SHORE.forEach((h) => erect(b, h, 0.1));
    const c = site(b, 65.6, -35.8, 0, 0.1);
    c.box([2.0, 2.2, 3.4], "paper", 0, 0.9, 0);
    c.gable(2.2, 1.3, 3.6, "roof", 1.95);
    c.box([1.2, 4.0, 1.2], "paper", 0, 1.9, 1.6);
    c.post(0.03, 0.92, 2.0, 4, "roof", 0, 4.9, 1.6);
    [[55, 5.2], [61, 6.4], [68, 6.8], [74, 4.6]].forEach(([x, r], i) => b.rock([r, 0.75, 2.6], "stone", [roadX(x), -0.62, -35.6 + bend(roadX(x))], 1, 0.22, i + 3));
    add(b.build(false));
    const l = new Build(blocks);
    const s = site(l, 57.2, -25.5, 0, WATER);
    const [ox, oz] = onRoad(57.2, -25.5);
    l.rock([2.6, 0.9, 1.9], "stone", [ox, WATER - 0.1, oz], 1, 0.28, 5).rock([1.3, 0.7, 1.0], "stone", [ox - 2.2, WATER - 0.15, oz + 0.5], 1, 0.3, 8);
    s.post(0.62, 0.92, 1.4, 10, "paper", 0, 1.2, 0);
    s.post(0.52, 0.64, 1.3, 10, "orange", 0, 2.5, 0);
    s.post(0.44, 0.53, 1.2, 10, "paper", 0, 3.7, 0);
    s.post(0.66, 0.66, 0.12, 10, "iron", 0, 4.35, 0);
    s.post(0.34, 0.34, 0.5, 8, "bulb", 0, 4.65, 0);
    s.post(0.03, 0.48, 0.42, 8, "orange", 0, 5.1, 0);
    s.box([1.5, 1.0, 1.1], "cream", 1.5, 1.0, 0.1);
    s.gable(1.7, 0.6, 1.3, "leather", 1.48, 1.5, 0.1);
    add(l.build(false));
  }
  const sail = (style: Style, hull: Style) => {
    const leaf = (w: number, h: number) => new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(w, 0), new THREE.Vector2(0, h)]), { depth: 0.05, bevelEnabled: false });
    const b = new Build(blocks);
    b.box([2.3, 0.4, 0.8], hull, [0, 0.12, 0], [0, 0, 0], true).box([2.4, 0.08, 0.86], "cream", [0, 0.34, 0], [0, 0, 0], true).box([0.07, 3.3, 0.07], "bark", [0.1, 1.9, 0]);
    b.geo(leaf(-1.15, 2.7), style, [0.02, 0.62, 0]).geo(leaf(0.95, 2.3), "paper", [0.2, 0.62, 0]);
    return add(b.build(false));
  };
  const boats = [
    { g: sail("orange", "teal"), x: 70, z: -22, wide: 9, slow: 0.026, turn: 0.4 },
    { g: sail("cream", "redBoards"), x: 46, z: -31, wide: 13, slow: 0.017, turn: 2.6 },
    { g: sail("gold", "roof"), x: 64, z: -17.5, wide: 7, slow: 0.026, turn: 4.4 },
  ];

  // The sails of the mill
  const mill = new THREE.Group();
  {
    const b = new Build(blocks);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const to = (along: number, off: number): [number, number, number] => [Math.cos(a) * along - Math.sin(a) * off, Math.sin(a) * along + Math.cos(a) * off, 0];
      b.box([2.7, 0.1, 0.1], "bark", to(1.35, 0), [0, 0, a]);
      b.box([2.0, 0.5, 0.05], "cream", to(1.65, 0.28), [0, 0, a], true);
    }
    b.prism(0.16, 0.16, 0.5, 6, "iron", [0, 0, 0.1], [Math.PI / 2, 0, 0]);
    mill.add(b.build(false));
    const [x, z] = onRoad(31.5, 26.8);
    mill.position.set(x, height(31.5, 26.8) + 3.7, z - 1.25);
    add(mill);
  }

  return {
    update(elapsed: number, _light: Light, wind: number) {
      const t = onSteps(elapsed, 12);
      mill.rotation.z = -t * (0.35 + wind * 0.8);
      boats.forEach((b, i) => {
        // To and fro along the lake, turning at either end
        const a = t * b.slow + b.turn;
        const [x, z] = onRoad(b.x + Math.sin(a) * b.wide, b.z + Math.cos(a) * 1.6);
        b.g.position.set(x, WATER + 0.05 + Math.sin(t * 0.9 + i) * 0.03, z);
        b.g.rotation.set(Math.sin(t * 0.7 + i * 2) * 0.03, Math.atan2(Math.sin(a) * 1.6, Math.cos(a) * b.wide), 0.02 + Math.sin(t * 0.6 + i) * 0.03);
      });
    },
    dispose() {
      all.forEach((o) => {
        scene.remove(o);
        o.traverse((m) => m instanceof THREE.Mesh && !(m instanceof THREE.InstancedMesh) && m.geometry.dispose());
      });
      trash.forEach((d) => d.dispose());
    },
  };
}
