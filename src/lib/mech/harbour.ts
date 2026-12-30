import * as THREE from "three";
import { BlockSet, Build, type Style } from "@/lib/world/blocks";
import { elements } from "@/lib/world/elements";
import { clamp01, lerp, onSteps, seeded, smoothstep } from "@/lib/world/kit";
import { DECK_Y, LANDING, PIER, pierHalf, pierLine, pierTop } from "@/lib/world/pier";
import { slant } from "@/lib/world/road";

/**
 * What makes the bridge a harbour and not only a way across: boats tied up beside it, a windsock, things that lie about on a
 * quay, and gulls that take off when the spider comes. All of it is along the edges or outside the railing,
 * so that nobody has to climb over it.
 */

type V3 = [number, number, number];
const WATER = -0.42;

/** Beside the pier: `side` metres from its middle line towards the viewer, and `up` from its boards. */
const beside = (x: number, side: number, up = 0): V3 => {
  const a = slant(x);
  return [x - Math.sin(a) * side, pierTop(x) + up, pierLine(x) + Math.cos(a) * side];
};

/** The hull of a small boat, from sections along it: each half as wide at the top and at the bottom, how high, and how deep. */
function hull(sections: { x: number; top: number; low: number; rim: number; keel: number }[], shrink = 0) {
  const at = (s: (typeof sections)[number]): V3[] => {
    const t = Math.max(0.01, s.top - shrink);
    const l = Math.max(0.005, s.low - shrink);
    const k = s.keel + shrink * 1.2;
    return [[s.x, s.rim, -t], [s.x, k, -l], [s.x, k, l], [s.x, s.rim, t]];
  };
  const out: number[] = [];
  const tri = (a: V3, b: V3, c: V3) => (shrink ? out.push(...a, ...c, ...b) : out.push(...a, ...b, ...c));
  sections.slice(1).forEach((s, i) => {
    const p = at(sections[i]);
    const q = at(s);
    for (let k = 0; k < 3; k++) {
      tri(p[k], q[k], q[k + 1]);
      tri(p[k], q[k + 1], p[k + 1]);
    }
  });
  const first = at(sections[0]);
  tri(first[0], first[1], first[2]);
  tri(first[0], first[2], first[3]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  return g;
}
const LINES = [
  { x: -1.05, top: 0.36, low: 0.24, rim: 0.3, keel: -0.12 },
  { x: -0.5, top: 0.48, low: 0.32, rim: 0.27, keel: -0.17 },
  { x: 0.2, top: 0.48, low: 0.32, rim: 0.27, keel: -0.17 },
  { x: 0.8, top: 0.3, low: 0.17, rim: 0.33, keel: -0.13 },
  { x: 1.25, top: 0.03, low: 0.02, rim: 0.44, keel: 0.0 },
];

/** A rowing boat, its bow towards +x. */
function rowboat(set: BlockSet, paint: Style, covered: Style | null) {
  const b = new Build(set);
  b.geo(hull(LINES), paint).geo(hull(LINES, 0.05), "woodPale");
  // A pale strake round the top, which is what one sees of it from the bridge
  LINES.slice(1).forEach((s, i) => {
    const p = LINES[i];
    ([-1, 1] as const).forEach((k) => {
      const dx = s.x - p.x;
      const dz = (s.top - p.top) * k;
      const dy = s.rim - p.rim;
      const long = Math.hypot(dx, dz, dy);
      b.box([long + 0.03, 0.06, 0.07], "cream", [(s.x + p.x) / 2, (s.rim + p.rim) / 2, ((s.top + p.top) / 2) * k], [0, -Math.atan2(dz, dx), Math.asin(dy / long)], true);
    });
  });
  b.box([0.06, 0.06, 0.72], "cream", [-1.05, 0.3, 0], [0, 0, 0], true);
  if (covered) {
    // A sheet over it, higher in the middle, tied down
    b.box([1.3, 0.05, 0.56], covered, [-0.22, 0.4, 0.23], [0.34, 0, 0], true).box([1.3, 0.05, 0.56], covered, [-0.22, 0.4, -0.23], [-0.34, 0, 0], true);
    [-0.65, 0.2].forEach((x) => ([-1, 1] as const).forEach((k) => b.box([0.035, 0.02, 0.5], "rope", [x, 0.435, k * 0.23], [k * 0.34, 0, 0])));
  } else {
    [-0.55, 0.15].forEach((x) => b.box([0.2, 0.05, 0.86], "wood", [x, 0.16, 0]));
    // Oars, laid across the seats
    ([-1, 1] as const).forEach((k) => {
      b.prism(0.022, 0.022, 1.7, 5, "boardPale", [-0.15, 0.24, k * 0.17], [0, k * 0.08, Math.PI / 2]);
      b.box([0.36, 0.03, 0.13], "orange", [-1.05, 0.24, k * 0.24], [0, k * 0.08, 0]);
    });
  }
  return b.build();
}

/** One gull. The wings hang from the shoulders, and fold when it sits. */
function gull(set: BlockSet) {
  const root = new THREE.Group();
  root.add(
    new Build(set)
      .rock([0.17, 0.085, 0.085], "paper", [0, 0.13, 0], 1, 0.04, 2)
      .rock([0.065, 0.06, 0.055], "paper", [0.15, 0.225, 0], 1, 0.03, 4)
      .box([0.08, 0.025, 0.025], "gold", [0.235, 0.215, 0])
      .box([0.13, 0.02, 0.09], "roof", [-0.2, 0.135, 0], [0, 0, -0.1])
      .box([0.015, 0.08, 0.015], "orange", [0.0, 0.03, 0.03])
      .box([0.015, 0.08, 0.015], "orange", [0.0, 0.03, -0.03])
      .build()
  );
  const wings = ([-1, 1] as const).map((k) => {
    const g = new THREE.Group();
    g.position.set(0.02, 0.17, 0.05 * k);
    g.add(new Build(set).box([0.15, 0.02, 0.27], "steel", [-0.01, 0, 0.13 * k]).box([0.1, 0.018, 0.13], "roof", [-0.03, 0, 0.32 * k]).build());
    root.add(g);
    return g;
  });
  return {
    root,
    /** `open` is 0 sitting and 1 in the air, `beat` is where the wings are. */
    pose(open: number, beat: number) {
      wings.forEach((w, i) => {
        const k = i ? 1 : -1;
        // Folded, they lie along the back
        w.rotation.set(k * lerp(0.75, -beat * 0.7, open), k * lerp(1.15, 0.1, open), 0);
        w.scale.setScalar(lerp(0.72, 1, open));
      });
    },
  };
}

export function buildHarbour(scene: THREE.Scene, set: BlockSet, calm: boolean) {
  const root = new THREE.Group();
  scene.add(root);
  const still = new Build(set);
  const rand = seeded(4711);

  // ── On the landing ──
  const barrel = (x: number, z: number, y = DECK_Y) => {
    still.prism(0.19, 0.17, 0.27, 9, "leather", [x, y + 0.13, z]).prism(0.17, 0.19, 0.27, 9, "leather", [x, y + 0.4, z]);
    [0.1, 0.27, 0.45].forEach((h) => still.prism(0.2, 0.2, 0.035, 9, "iron", [x, y + h, z]));
    still.prism(0.15, 0.15, 0.02, 9, "wood", [x, y + 0.545, z]);
  };
  const back = LANDING.far;
  barrel(LANDING.from + 2.95, back + 0.46);
  barrel(LANDING.from + 3.42, back + 0.38);
  barrel(LANDING.from + 3.2, back + 0.86);
  // A sack trolley with a crate on it
  {
    const [x, z] = [LANDING.from + 1.95, back + 0.62];
    const tilt = -0.3;
    ([-1, 1] as const).forEach((k) => {
      still.prism(0.022, 0.022, 1.15, 5, "orange", [x + k * 0.17, DECK_Y + 0.62, z - 0.16], [tilt, 0, 0]);
      still.prism(0.1, 0.1, 0.06, 9, "dark", [x + k * 0.25, DECK_Y + 0.1, z + 0.02], [0, 0, Math.PI / 2]);
    });
    [0.4, 0.75, 1.1].forEach((h) => still.box([0.36, 0.035, 0.03], "orange", [x, DECK_Y + h, z - 0.16 - (h - 0.62) * 0.3]));
    still.box([0.44, 0.38, 0.36], "wood", [x, DECK_Y + 0.33, z + 0.13], [tilt, 0, 0]).box([0.34, 0.28, 0.3], "woodPale", [x + 0.02, DECK_Y + 0.65, z + 0.04], [tilt, 0.12, 0]);
  }
  /** A rope laid up in rings. */
  const coil = (x: number, y: number, z: number, r = 0.24) => {
    [0, 1, 2].forEach((i) => still.geo(new THREE.TorusGeometry(r - i * 0.012, 0.035, 5, 14), "rope", [x + i * 0.008, y + 0.035 + i * 0.058, z - i * 0.008], [Math.PI / 2, 0, i * 0.7]));
    still.box([0.4, 0.035, 0.04], "rope", [x + r + 0.12, y + 0.02, z + 0.1], [0, 0.5, 0]);
  };
  const bollard = (x: number, y: number, z: number) => {
    still.prism(0.08, 0.11, 0.26, 8, "iron", [x, y + 0.13, z]).prism(0.13, 0.11, 0.07, 8, "iron", [x, y + 0.28, z]);
  };
  coil(LANDING.from + 2.35, DECK_Y, LANDING.near - 0.5);
  bollard(LANDING.from + 1.75, DECK_Y, LANDING.near - 0.32);
  bollard(LANDING.from + 6.1, DECK_Y, LANDING.near - 0.32);
  coil(LANDING.from + 0.95, DECK_Y, back + 0.6, 0.2);

  // ── Along the railing ──
  const ring = ([x, y, z]: V3, turn: number) => {
    still.geo(new THREE.TorusGeometry(0.2, 0.062, 6, 16), "orange", [x, y, z], [0, turn, 0]);
    for (let i = 0; i < 4; i++) still.geo(new THREE.TorusGeometry(0.2, 0.071, 6, 3, 0.42).rotateZ((i + 0.5) * (Math.PI / 2) - 0.21), "paper", [x, y, z], [0, turn, 0]);
  };
  const postX = (i: number) => lerp(PIER.widens, PIER.to - 0.2, i / 5);
  const onRail = (i: number, up: number, out = 0): V3 => beside(postX(i), -pierHalf(postX(i)) - 0.09 + out, up);
  ring([LANDING.from + 0.12 + ((LANDING.to - LANDING.from - 0.24) * 2) / 3, DECK_Y + 0.5, back + 0.05], 0);
  ring(onRail(4, 0.5, 0.14), -slant(postX(4)));

  // A third lantern, halfway over (its pool of light is in lamps.ts)
  {
    const [x, y, z] = onRail(1, 0);
    still.prism(0.05, 0.06, 0.55, 6, "bark", [x, y + 1.0, z]);
    still.box([0.24, 0.05, 0.24], "iron", [x, y + 1.28, z]).box([0.17, 0.22, 0.17], "bulb", [x, y + 1.41, z]).prism(0.03, 0.2, 0.13, 4, "iron", [x, y + 1.58, z], [0, Math.PI / 4, 0]);
  }

  // ── On the water ──
  const tie = (from: V3, to: V3) => {
    const p = Array.from({ length: 5 }, (_, i) => {
      const u = i / 4;
      return new THREE.Vector3(lerp(from[0], to[0], u), lerp(from[1], to[1], u) - 0.6 * u * (1 - u), lerp(from[2], to[2], u));
    });
    p.slice(1).forEach((q, i) => {
      const way = q.clone().sub(p[i]);
      const mid = q.clone().add(p[i]).multiplyScalar(0.5);
      const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
      still.prism(0.022, 0.022, way.length(), 5, "rope", [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
    });
  };
  const moor = (g: THREE.Group, x: number, out: number, off: number) => {
    const [px, , pz] = beside(x, pierHalf(x) + out);
    root.add(g);
    return { g, x: px, z: pz, turn: -slant(x) + off };
  };
  const boats = [moor(rowboat(set, "redBoards", null), LANDING.to + 3.9, 1.05, 0.1), moor(rowboat(set, "teal", "cream"), PIER.widens + 5.6, 1.15, Math.PI - 0.12)];
  const bow = (b: (typeof boats)[number]): V3 => [b.x + Math.cos(b.turn) * 1.2, WATER + 0.42, b.z - Math.sin(b.turn) * 1.2];
  tie(beside(LANDING.to + 5.9, pierHalf(LANDING.to + 5.9) + 0.12, -0.1), bow(boats[0]));
  tie(beside(PIER.widens + 4.0, pierHalf(PIER.widens + 4.0) + 0.12, -0.1), bow(boats[1]));

  const buoys = ([[LANDING.to + 7.2, 4.6, "orange"], [PIER.widens + 3.2, -6.6, "orange"], [PIER.widens + 7.4, 5.2, "gold"]] as [number, number, Style][]).map(([x, side, style]) => {
    const g = new Build(set).prism(0.2, 0.16, 0.2, 9, style, [0, 0.04, 0]).prism(0.05, 0.2, 0.34, 9, style, [0, 0.31, 0]).prism(0.115, 0.14, 0.09, 9, "paper", [0, 0.3, 0]).prism(0.02, 0.02, 0.2, 5, "iron", [0, 0.55, 0]).build();
    const [px, , pz] = beside(x, side);
    root.add(g);
    return { g, x: px, z: pz };
  });

  // Reeds where the banks are low
  const reeds = (x: number, z: number, n: number, wide: number) => {
    for (let i = 0; i < n; i++) {
      const px = x + (rand() - 0.5) * wide;
      const pz = z + (rand() - 0.5) * wide * 0.7;
      const tall = 0.65 + rand() * 0.6;
      const lean: V3 = [(rand() - 0.5) * 0.3, rand() * 3, (rand() - 0.5) * 0.3];
      still.prism(0.012, 0.034, tall, 4, i % 4 ? "reed" : "olive", [px, WATER - 0.1 + tall / 2, pz], lean);
      if (i % 4 === 0) still.prism(0.036, 0.036, 0.17, 6, "boot", [px + Math.sin(-lean[2]) * tall * 0.4, WATER - 0.12 + tall * 0.95, pz + Math.sin(lean[0]) * tall * 0.4], lean);
    }
  };
  reeds(LANDING.from + 1.7, LANDING.near + 1.2, 24, 1.2);
  reeds(LANDING.from + 1.2, back - 1.1, 18, 1.1);
  reeds(PIER.to - 2.7, beside(PIER.to - 2.7, pierHalf(PIER.to) + 2.6)[2], 22, 1.1);

  // ── The windsock: slack in still air, and out straight in a storm ──
  const mast: V3 = [LANDING.from + 4.35, DECK_Y, back + 0.34];
  still.prism(0.035, 0.05, 2.9, 7, "cream", [mast[0], mast[1] + 1.45, mast[2]]).prism(0.12, 0.14, 0.1, 8, "iron", [mast[0], mast[1] + 0.05, mast[2]]).prism(0.05, 0.05, 0.05, 7, "orange", [mast[0], mast[1] + 2.92, mast[2]]);
  const sock: THREE.Group[] = [];
  {
    const swivel = new THREE.Group();
    swivel.position.set(mast[0], mast[1] + 2.72, mast[2]);
    root.add(swivel);
    let on: THREE.Object3D = swivel;
    for (let i = 0; i < 4; i++) {
      const g = new THREE.Group();
      g.position.x = i ? 0.24 : 0.05;
      const r = 0.165 - i * 0.024;
      g.add(new Build(set).prism(r - 0.024, r, 0.25, 8, i % 2 ? "paper" : "orange", [0.12, 0, 0], [0, 0, -Math.PI / 2]).build());
      on.add(g);
      on = g;
      sock.push(g);
    }
  }

  root.add(still.build());

  // ── Gulls ──
  const frontPost = (i: number): V3 => {
    const x = lerp(LANDING.from + 0.12, PIER.to - 0.2, i / 12);
    return beside(x, pierHalf(x) + 0.09, 0.8);
  };
  const gulls = ([
    [[LANDING.from + 0.12 + (LANDING.to - LANDING.from - 0.24) / 3, DECK_Y + 0.8, back - 0.09], 0.5],
    [onRail(3, 0.8), 2.5],
    [onRail(2, 0.8), 0.9],
    [frontPost(10), 3.6],
  ] as [V3, number][]).map(([home, turn], i) => {
    const g = gull(set);
    root.add(g.root);
    return { ...g, home, turn, out: 0, flown: false, wait: 0, way: [(i % 2 ? 1 : -1) * (5 + i), 3.4 + (i % 3) * 0.7, -8 - i * 1.4] as V3 };
  });

  let blow = 0.2;
  return {
    root,
    /** `x` and `z` are where the spider is. */
    update(elapsed: number, dt: number, x: number, z: number) {
      root.visible = Math.abs(x - (LANDING.from + PIER.to) / 2) < 44;
      if (!root.visible) return;
      const t = calm ? 0 : onSteps(elapsed, 12);
      const frozen = smoothstep(0.35, 0.6, elements.uSettled.value);
      const wind = elements.uWind.value;
      const swell = (1 - frozen) * (0.6 + wind);
      boats.forEach((b, i) => {
        b.g.position.set(b.x, WATER + 0.1 + Math.sin(t * 1.1 + i * 2) * 0.03 * swell, b.z);
        b.g.rotation.set(Math.sin(t * 0.9 + i) * 0.05 * swell, b.turn + Math.sin(t * 0.35 + i) * 0.03 * swell, Math.sin(t * 0.8 + i * 3) * 0.025 * swell);
      });
      buoys.forEach((b, i) => {
        b.g.position.set(b.x, WATER + 0.02 + Math.sin(t * 1.4 + i * 1.7) * 0.04 * swell, b.z);
        b.g.rotation.set(Math.sin(t * 1.1 + i) * 0.14 * swell, 0, Math.cos(t * 0.9 + i * 2) * 0.14 * swell);
      });

      blow = calm ? wind : lerp(blow, clamp01(wind * 1.25 + Math.sin(t * 0.7) * 0.07 + Math.sin(t * 1.9) * 0.05), Math.min(1, dt * 2));
      sock.forEach((g, i) => (g.rotation.z = i ? lerp(-0.16, 0, blow) + Math.sin(t * 5 - i * 1.1) * 0.09 * blow : -lerp(1.15, 0.08, blow)));
      sock[0].rotation.y = Math.sin(t * 0.4) * 0.25;

      gulls.forEach((g, i) => {
        const far = Math.hypot(x - g.home[0], z - g.home[2]);
        if (!g.flown && far < 3.1 && !calm) {
          g.flown = true;
          g.wait = 0;
        }
        if (g.flown) g.wait = far > 6.5 ? g.wait + dt : 0;
        if (g.wait > 2.5 + i) {
          g.flown = false;
          g.wait = 0;
        }
        g.out = clamp01(g.out + (g.flown ? dt / 2.6 : -dt / 3.4));
        const k = g.out * g.out * (3 - 2 * g.out);
        g.root.visible = k < 0.995;
        // Up first, then away
        g.root.position.set(g.home[0] + g.way[0] * k * k, g.home[1] + g.way[1] * Math.sin(k * 1.45), g.home[2] + g.way[2] * k * k);
        const open = smoothstep(0, 0.05, k);
        const going = Math.atan2(-g.way[2], g.way[0]) + (g.flown ? 0 : Math.PI);
        g.root.rotation.set(0, open > 0 ? going : g.turn + (Math.sin(t * 0.3 + i * 2) > 0.6 ? 0.7 : 0), open * (g.flown ? 0.25 : -0.1));
        g.pose(open, Math.sin(t * (g.flown ? 17 : 11) + i));
      });
    },
    dispose() {
      scene.remove(root);
      root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    },
  };
}
