import { dots } from "@/lib/world/dots";
import { cue } from "@/lib/sound/cues";
import * as THREE from "three";
import { BlockSet, Build, type Style } from "@/lib/world/blocks";
import { drift } from "@/lib/world/drifts";
import { STOP, stopX, stopZ, type Light } from "@/lib/world/journey";
import {
  clamp01,
  drawText,
  ease,
  lerp,
  onSteps,
  popIn,
  screenCanvas,
  seeded,
  SIGN_FONT,
  smoothstep,
} from "@/lib/world/kit";
import { buildPods, buildYard } from "@/lib/mech/agents";
import { buildClinic } from "@/lib/mech/clinic";
import { buildSpecc } from "@/lib/mech/specc";
import { cornerFrame, wordSheet } from "@/lib/world/marks";
import { hitBox, reach, selfStarter, type Hands, type Play } from "@/lib/world/play";
import { BUILT, softEdges } from "@/lib/world/pixel-renderer";
import { paintTexture } from "@/lib/mech/pixel-textures";
import { DECK_Y, LANDING, PIER, pierHalf, pierLine, pierTop } from "@/lib/world/pier";
import { slant } from "@/lib/world/road";
import { buildCabin, cabinSnow, cloudParts, groundHeight, WATER_Y } from "@/lib/world/terrain";

/** The four project scenes, built from the low-poly kit in the spider's own colours. */

export interface Stations {
  roots: THREE.Object3D[];
  /** What goes on at each stop. */
  plays: Play[];
  /** Phones are framed upright, with other places in view. */
  setUpright: (v: boolean) => void;
  /** `f` is the journey position: 0 at the first stop, 1 at the next. */
  update: (elapsed: number, f: number, light: Light, dt: number, hands: Hands) => void;
  dispose: () => void;
}

type V3 = [number, number, number];
export type Station = { root: THREE.Object3D; play: Play; update: (elapsed: number, f: number, light: Light, dt: number, hands: Hands) => void; dispose: () => void };

const INK = "#16262d";

function disposeTree(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) o.geometry.dispose();
  });
}

/** A post in the same make as the spider's legs: boot, steel strut, armour plate, bolted hub. */
function mechLeg(b: Build, x: number, z: number, h: number, facing = 1) {
  b.box([0.3, 0.14, 0.3], "boot", [x, 0.07, z]);
  b.box([0.14, h - 0.2, 0.14], "steel", [x, 0.1 + (h - 0.2) / 2, z]);
  b.box([0.3, h * 0.56, 0.1], "olive", [x, h * 0.5, z + 0.1 * facing]);
  b.box([0.24, 0.22, 0.24], "gear", [x, h - 0.08, z]);
}

// ── JboxAI: a flow map that builds itself, ending in a running app ───────────
/** Briefs the spider hands in, and what comes out of each. */
const BRIEFS = [
  { brief: "Clinic", app: "Bookings" },
  { brief: "Shop", app: "Orders" },
  { brief: "Loans", app: "Payments" },
  { brief: "Staff", app: "Team" },
] as const;

function buildFlowTable(scene: THREE.Scene, set: BlockSet, calm: boolean): Station {
  const root = new THREE.Group();
  root.position.set(stopX(1) + 1.75, 0, stopZ(1) - 0.35);
  root.rotation.y = -0.1;
  scene.add(root);

  const base = new Build(set, true);
  // Its top is in use, so it is swept, with what was swept off heaped along the back
  const top = new Build(set, true).box([4.9, 0.22, 2.2], "olive", [0, 0.62, 0]).build();
  top.children.forEach((m) => ((m as THREE.Mesh).material = set.swept));
  root.add(top);
  const heap = drift(set, 4.7, 0.42, 0.17, 2);
  heap.position.set(0, 0.73, -0.86);
  root.add(heap);
  base.box([5.02, 0.08, 2.32], "steel", [0, 0.49, 0]);
  ([-1, 1] as const).forEach((sx) => ([-1, 1] as const).forEach((sz) => mechLeg(base, sx * 2.2, sz * 0.86, 0.5)));
  base.box([0.5, 0.36, 0.2], "leather", [-1.2, 0.36, 1.16]);
  base.box([0.12, 0.14, 0.04], "gold", [-1.2, 0.38, 1.27]);
  base.box([0.34, 0.08, 0.05], "beacon", [2.0, 0.62, 1.12]);
  root.add(base.build());

  const trash: { dispose: () => void }[] = [];
  const sign = (w: number, h: number, paint: (c: CanvasRenderingContext2D) => void) => {
    const { ctx, tex } = screenCanvas(w, h);
    paint(ctx);
    const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.85 });
    trash.push(tex, m);
    return m;
  };

  const nodes: { obj: THREE.Group; at: number }[] = [];
  const TOP = 0.73;
  const addNode = (obj: THREE.Group, pos: V3, at: number) => {
    obj.position.set(...pos);
    root.add(obj);
    nodes.push({ obj, at });
  };

  // The brief, clipped to a board
  const paper = screenCanvas(44, 52);
  const briefMat = new THREE.MeshStandardMaterial({ map: paper.tex, roughness: 0.85 });
  trash.push(paper.tex, briefMat);
  const write = (kind: number) => {
    const c = paper.ctx;
    c.fillStyle = "#f4efe0";
    c.fillRect(0, 0, 44, 52);
    drawText(c, "Brief", 4, 2, 17, INK);
    drawText(c, BRIEFS[kind].brief, 4, 17, 15, "#df5a24");
    c.fillStyle = "#857b5e";
    [33, 24, 29].forEach((w, i) => c.fillRect(5, 33 + i * 6, w, 2.6));
    paper.tex.needsUpdate = true;
  };
  write(0);
  {
    const g = new THREE.Group();
    const b = new Build(set);
    b.box([0.98, 1.16, 0.08], "woodPale", [0, 0.66, -0.03], [-0.14, 0, 0]);
    b.box([0.82, 0.98, 0.03], "paper", [0, 0.64, 0.03], [-0.14, 0, 0]);
    b.box([0.34, 0.12, 0.08], "steel", [0, 1.19, -0.02], [-0.14, 0, 0]);
    b.box([1.02, 0.09, 0.24], "steel", [0, 0.05, 0.02]);
    b.box([0.08, 0.95, 0.08], "bark", [0, 0.45, -0.28], [0.3, 0, 0]);
    g.add(b.build());
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 0.98), briefMat);
    m.position.set(0, 0.641, 0.048);
    m.rotation.x = -0.14;
    g.add(m);
    addNode(g, [-1.93, TOP, 0.15], 0);
  }

  const tile = (label: string, style: Style, post: number, icon: (c: CanvasRenderingContext2D) => void) => {
    const g = new THREE.Group();
    const b = new Build(set);
    b.prism(0.13, 0.17, 0.08, 8, "gear", [0, 0.04, 0]);
    b.prism(0.05, 0.05, post, 8, "steel", [0, post / 2, 0]);
    b.box([1.12, 0.54, 0.18], style, [0, post + 0.24, 0], [0, 0, 0], true);
    g.add(b.build());
    const f = new THREE.Mesh(
      new THREE.PlaneGeometry(1.12, 0.54),
      sign(60, 29, (c) => {
        icon(c);
        drawText(c, label, 20, 7.4, 16, "#fffbe9");
      })
    );
    f.position.set(0, post + 0.24, 0.0925);
    g.add(f);
    return g;
  };
  addNode(
    tile("Roles", "teal", 1.16, (c) => {
      c.fillStyle = "#fffbe9";
      c.beginPath();
      c.arc(12.5, 10.5, 3.2, 0, 7);
      c.fill();
      c.beginPath();
      c.arc(12.5, 21, 5.6, Math.PI, 0);
      c.fill();
    }),
    [-0.68, TOP, -0.45],
    0.16
  );
  addNode(
    tile("Flows", "orange", 0.32, (c) => {
      c.strokeStyle = "#fffbe9";
      c.fillStyle = "#fffbe9";
      c.lineWidth = 1.4;
      c.beginPath();
      c.moveTo(8.5, 9);
      c.lineTo(8.5, 20);
      c.moveTo(8.5, 15);
      c.quadraticCurveTo(15.5, 15, 15.5, 9.5);
      c.stroke();
      ([[8.5, 9], [8.5, 20], [15.5, 9]] as const).forEach(([x, y]) => {
        c.beginPath();
        c.arc(x, y, 2.1, 0, 7);
        c.fill();
      });
    }),
    [-0.72, TOP, 0.52],
    0.28
  );

  // The schema: stacked storage drawers
  {
    const g = new THREE.Group();
    const b = new Build(set);
    // Eight-sided drums, turned so one flat face carries the label
    const flat: V3 = [0, Math.PI / 8, 0];
    b.prism(0.5, 0.54, 0.08, 8, "iron", [0, 0.04, 0], flat);
    (["steel", "steel", "gold"] as const).forEach((c, i) => {
      b.prism(0.47, 0.47, 0.24, 8, c, [0, 0.21 + i * 0.3, 0], flat);
      b.prism(0.41, 0.47, 0.03, 8, c, [0, 0.345 + i * 0.3, 0], flat);
      b.prism(0.36, 0.36, 0.05, 8, "dark", [0, 0.37 + i * 0.3, 0], flat);
      b.box([0.07, 0.06, 0.05], "mint", [0.3, 0.21 + i * 0.3, 0.335], [0, Math.PI / 4, 0]);
    });
    g.add(b.build());
    // Its name plate stands in front, wide enough to read
    const plate = new Build(set).box([1.0, 0.3, 0.07], "iron", [0, 0.17, 0.62], [0, 0, 0], true).build();
    const f = new THREE.Mesh(
      new THREE.PlaneGeometry(0.92, 0.24),
      sign(61, 16, (c) => {
        c.fillStyle = "#f4efe0";
        c.fillRect(0, 0, 61, 16);
        drawText(c, "Schema", 4, 0.8, 16, INK);
      })
    );
    f.position.set(0, 0.17, 0.657);
    g.add(plate, f);
    addNode(g, [0.42, TOP, 0.2], 0.42);
  }

  // The app: a field monitor drawn live, from wireframe to working screen
  const app = screenCanvas(208, 138);
  const appMat = new THREE.MeshBasicMaterial({ map: app.tex });
  softEdges(appMat, "lit");
  trash.push(app.tex, appMat);
  {
    const g = new THREE.Group();
    const b = new Build(set);
    b.box([1.0, 0.08, 0.56], "iron", [0, 0.04, 0]);
    b.box([0.16, 0.34, 0.16], "steel", [0, 0.22, -0.02]);
    b.box([0.26, 0.16, 0.26], "gear", [0, 0.24, -0.02]);
    b.box([1.94, 1.38, 0.22], "olive", [0, 0.99, -0.04], [0, 0, 0], true);
    b.box([1.76, 1.2, 0.06], "dark", [0, 0.99, 0.06]);
    b.box([0.12, 0.08, 0.05], "beacon", [0.8, 0.345, 0.075]);
    g.add(b.build());
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 1.1), appMat);
    s.position.set(0, 0.99, 0.0925);
    g.add(s);
    g.rotation.y = -0.16;
    addNode(g, [1.58, TOP, 0.05], 0.58);
  }

  let kind = 0;
  const drawApp = (p: number, t: number) => {
    const c = app.ctx;
    c.fillStyle = "#f4efdf";
    c.fillRect(0, 0, 208, 138);
    // Few things, drawn large: the screen is only about a hundred pixels across when you see it
    c.fillStyle = "#d8cfb4";
    c.fillRect(0, 0, 208, 16);
    ["#df5a24", "#e8b73e", "#8d8676"].forEach((k, i) => {
      c.fillStyle = k;
      c.fillRect(6 + i * 11, 5, 7, 7);
    });
    const wire = p < 0.45;
    c.fillStyle = wire ? "#e2dac3" : "#24414b";
    c.fillRect(0, 16, 36, 122);
    c.fillStyle = wire ? "#c3b999" : "#bdb5a0";
    [22, 16, 22, 13].forEach((w, i) => c.fillRect(7, 28 + i * 17, w, 6));
    if (p > 0.12) drawText(c, BRIEFS[kind].app, 44, 17, 32, INK);
    const tiles = ["#e0a92f", "#df5a24", "#24414b"];
    const q = (at: number) => clamp01((p - at) / 0.18);
    if (kind === 1) {
      // A shop: three things for sale, each with its price
      tiles.forEach((k, i) => {
        const x = 44 + i * 54;
        const on = q(0.25 + i * 0.1);
        c.fillStyle = "#e0d7bf";
        c.fillRect(x, 53, 49, 56);
        c.fillStyle = k;
        if (i === 0) c.fillRect(x + 12, 60, 25 * on, 40);
        else if (i === 1) {
          c.beginPath();
          c.arc(x + 24.5, 81, 20 * on, 0, 7);
          c.fill();
        } else {
          c.beginPath();
          c.moveTo(x + 24.5, 102 - 42 * on);
          c.lineTo(x + 45, 102);
          c.lineTo(x + 4, 102);
          c.fill();
        }
        c.fillStyle = on >= 1 ? "#24414b" : "#c2b795";
        c.fillRect(x, 114, 49 * Math.max(0.3, q(0.55 + i * 0.08)), 12);
      });
    } else if (kind === 2) {
      // Loans: what comes in, month by month
      [0.35, 0.5, 0.42, 0.7, 0.62, 0.95].forEach((v, i) => {
        const h = 72 * v * q(0.2 + i * 0.07);
        c.fillStyle = "#e0d7bf";
        c.fillRect(44 + i * 27, 54, 21, 72);
        c.fillStyle = i === 5 ? "#df5a24" : i % 2 ? "#24414b" : "#e0a92f";
        c.fillRect(44 + i * 27, 126 - h, 21, h);
      });
    } else if (kind === 3) {
      // Staff: a list of people
      for (let i = 0; i < 4; i++) {
        const on = q(0.25 + i * 0.11);
        const y = 54 + i * 20;
        c.fillStyle = "#e0d7bf";
        c.fillRect(44, y, 157 * Math.max(0.1, on), 17);
        if (on < 1) continue;
        c.fillStyle = [...tiles, "#5d8573"][i];
        c.beginPath();
        c.arc(54, y + 8.5, 6.5, 0, 7);
        c.fill();
        c.fillStyle = "#857b5e";
        c.fillRect(67, y + 6, [62, 80, 54, 72][i], 5);
        c.fillStyle = Math.floor(t * 0.7) % 4 === i ? "#5d8573" : "#c2b795";
        c.fillRect(178, y + 4, 17, 9);
      }
    } else {
      tiles.forEach((k, i) => {
        const on = q(0.25 + i * 0.1);
        const x = 44 + i * 54;
        c.strokeStyle = "#b9ae8d";
        c.lineWidth = 2;
        c.strokeRect(x + 1, 53, 47, 41);
        if (on > 0) {
          c.fillStyle = k;
          c.fillRect(x, 52 + Math.round(43 * (1 - on)), 49, Math.round(43 * on));
        }
        if (on >= 1) drawText(c, String([48, 12, 31][i]), x + 5, 55, 38, "#fffdf4");
      });
      for (let i = 0; i < 2; i++) {
        const on = clamp01((p - 0.5 - i * 0.14) / 0.2);
        const y = 101 + i * 18;
        c.fillStyle = "#e0d7bf";
        c.fillRect(44, y, Math.round(157 * Math.max(0.12, on)), 15);
        if (on < 1) continue;
        c.fillStyle = ["#df5a24", "#24414b"][i];
        c.fillRect(48, y + 4, 8, 8);
        c.fillStyle = "#857b5e";
        c.fillRect(62, y + 5, [66, 84][i], 5);
        c.fillStyle = Math.floor(t * 0.7) % 2 === i ? "#24414b" : "#c2b795";
        c.fillRect(176, y + 4, 20, 7);
      }
    }
    app.tex.needsUpdate = true;
  };

  // Conduit: square pipe in straight runs, with a light running along each
  const runs: { pts: V3[]; at: number }[] = [
    { pts: [[-1.44, 1.62, 0.1], [-1.32, 1.62, 0.1], [-1.32, 2.13, 0.1], [-1.32, 2.13, -0.45], [-1.15, 2.13, -0.45]], at: 0.1 },
    { pts: [[-1.44, 1.29, 0.15], [-1.32, 1.29, 0.15], [-1.32, 1.29, 0.52], [-1.2, 1.29, 0.52]], at: 0.2 },
    { pts: [[-0.12, 2.13, -0.45], [0.42, 2.13, -0.45], [0.42, 2.13, 0.15], [0.42, 1.74, 0.15]], at: 0.34 },
    { pts: [[-0.16, 1.29, 0.52], [-0.08, 1.29, 0.52], [-0.08, 1.29, 0.3], [0.04, 1.29, 0.3]], at: 0.38 },
    { pts: [[0.82, 1.24, 0.1], [0.92, 1.24, 0.1], [0.92, 1.24, -0.1]], at: 0.54 },
  ];
  const beadGeo = new Build(set).rock([0.075, 0.075, 0.075], "lamp", [0, 0, 0], 0, 0).merge();
  trash.push(beadGeo);
  const pipes = runs.map(({ pts, at }) => {
    const v = pts.map((p) => new THREE.Vector3(...p));
    const lens = v.slice(1).map((p, i) => p.distanceTo(v[i]));
    const total = lens.reduce((a, b) => a + b, 0);
    let run = 0;
    const segs = lens.map((len, i) => {
      const d = v[i + 1].clone().sub(v[i]);
      const size: V3 = [Math.abs(d.x) + 0.07, Math.abs(d.y) + 0.07, Math.abs(d.z) + 0.07];
      const mid = v[i].clone().add(v[i + 1]).multiplyScalar(0.5);
      const g = new Build(set).box(size, "steel", [mid.x, mid.y, mid.z]).build();
      root.add(g);
      run += len;
      return { g, end: run / total };
    });
    const bead = new THREE.Mesh(beadGeo, set.glow.lamp);
    root.add(bead);
    const along = (u: number, out: THREE.Vector3) => {
      let d = u * total;
      for (let i = 0; i < lens.length; i++) {
        if (d <= lens[i] || i === lens.length - 1) return out.lerpVectors(v[i], v[i + 1], clamp01(d / lens[i]));
        d -= lens[i];
      }
      return out;
    };
    return { segs, bead, along, at };
  });

  // The crank that drives it all, on the end of the bench where the spider stands
  const crank = new THREE.Group();
  crank.position.set(-2.62, 0.72, 0.62);
  const CRANK = 0.24;
  crank.add(
    new Build(set)
      .prism(0.17, 0.17, 0.12, 8, "gear", [0.05, 0, 0], [0, 0, Math.PI / 2])
      .box([0.07, CRANK + 0.08, 0.1], "steel", [-0.05, CRANK / 2, 0])
      .box([0.24, 0.1, 0.1], "orange", [-0.16, CRANK, 0])
      .build()
  );
  root.add(crank);

  // The next brief, over the board: it hangs there while the bench is pointed at, and a click lets it down
  const sheet = wordSheet(0.76, 0.31, 0.245, "sign");
  trash.push(sheet);
  root.add(sheet.mesh);
  let pointed = false;
  let offered = 0;
  let falling = false;

  const starter = selfStarter(11, 1.6);
  const play: Play = {
    hits: [hitBox(root, [5.2, 0.9, 2.4], [0, 0.45, 0]), hitBox(root, [4.8, 1.65, 0.7], [0, 1.7, -0.1])],
    hint(at) {
      pointed = at !== null;
    },
    act() {
      if (play.since < 0.8) return;
      falling = offered > 0.3 && !calm;
      play.since = calm ? 5 : 0;
      if (calm) turnPage();
      starter.reset();
    },
    since: 99,
    left: reach(),
    right: reach(),
    marker: new THREE.Vector3(stopX(1) - 0.2, 2.75, stopZ(1) - 0.3),
    tap: new THREE.Vector3(stopX(1) + 3.67, 1.33, stopZ(1) + 0.05),
  };
  const turnPage = () => {
    kind = (kind + 1) % BRIEFS.length;
    write(kind);
    sheet.write(BRIEFS[(kind + 1) % BRIEFS.length].brief);
  };
  sheet.write(BRIEFS[1].brief);
  let last = -1;
  let spin = 0;
  /** How far the building had got the frame before. */
  let pBefore = 9;
  const at = new THREE.Vector3();
  return {
    root,
    play,
    update(elapsed, f, _light, dt) {
      root.visible = f < 2.1;
      const was = play.since;
      play.since += dt;
      if (!root.visible) return;
      // It is in sight from the start as well, far down the road, and at work there too
      const distant = f < 0.6;
      if (!calm && starter.due(dt, Math.abs(f - 1) < 0.04 || f < 0.3)) play.act();
      const s = play.since;
      // The new brief is slapped onto the board, and only then does anything move
      if (was < 0.72 && s >= 0.72) {
        turnPage();
        cue("paper", { stop: 1 });
      }
      const drop = falling ? smoothstep(0.24, 0.72, s) : 0;
      if (s >= 0.72 && falling) {
        falling = false;
        offered = 0;
      }
      offered = falling ? 1 : ease(offered, pointed && s > 1.2, dt, 9);
      sheet.show(offered * (1 - drop * drop));
      sheet.mesh.position.set(-1.93, lerp(TOP + 1.52, TOP + 1.0, drop * drop), 0.24);
      const p = Math.min(1.12, s < 0.5 ? lerp(1.12, 0.1, smoothstep(0.05, 0.45, s)) : s < 1 ? 0.1 : 0.1 + ((s - 1) / 3.4) * 1.02);
      nodes.forEach((n, i) => {
        // Everything after the brief can be heard as it lands
        if (i && pBefore < n.at + 0.06 && p >= n.at + 0.06) cue("piece", { stop: 1, nth: i - 1 });
        const size = popIn((p - n.at) / 0.24);
        n.obj.scale.setScalar(Math.max(0.0001, i === 0 && s < 5 ? (s > 0.72 ? 0.9 + 0.1 * popIn((s - 0.72) / 0.3) : 1) : size));
      });
      pipes.forEach((k, i) => {
        const q = (p - k.at) / 0.16;
        k.segs.forEach((g) => (g.g.visible = q >= g.end));
        k.bead.visible = q > 1;
        k.along((elapsed * 0.4 + i * 0.23) % 1, k.bead.position);
      });
      if (elapsed - last > (distant ? 0.4 : 0.09) || elapsed < last) {
        last = elapsed;
        drawApp(clamp01((p - 0.66) / 0.42), elapsed);
      }
      // One claw on the crank: fast while it builds, idling after
      const working = s > 0.9 && s < 4.6;
      if (pBefore < 1.1 && p >= 1.1 && s > 1) cue("done", { stop: 1 });
      pBefore = p;
      const teeth = Math.floor(spin / 1.05);
      if (!calm) spin += dt * (working ? 8.5 : 2.2);
      if (working && Math.floor(spin / 1.05) !== teeth) cue("crank", { stop: 1 });
      crank.rotation.x = spin;
      const near = 1 - smoothstep(0.03, 0.2, Math.abs(f - 1));
      crank.updateWorldMatrix(true, false);
      play.left.at.copy(crank.localToWorld(at.set(-0.2, CRANK, 0)));
      play.left.k = near;
      play.left.open = 0.12;
      // The other brings the brief
      play.right.at.copy(root.localToWorld(at.set(-2.0, 1.36, 0.36)));
      play.right.k = near * smoothstep(0.38, 0.66, s) * (1 - smoothstep(0.86, 1.2, s));
      play.right.open = 0.1;
    },
    dispose() {
      disposeTree(root);
      trash.forEach((t) => t.dispose());
    },
  };
}

/** What the containers come on: a flat barge moored along the jetty, its deck a step higher than the boards. */
const BARGE = { deck: 0.36, from: -2.75, to: 4.15, near: 1.92, far: -2.75 };
function barge(set: BlockSet) {
  const { deck, from, to, near, far } = BARGE;
  const b = new Build(set);
  const long = to - from;
  const wide = near - far;
  const x = (from + to) / 2;
  const z = (near + far) / 2;
  // Hull, with a band of orange at the waterline, and a blunt bow
  b.box([long, 1.0, wide], "teal", [x, deck - 0.54, z]);
  b.box([long + 0.06, 0.16, wide + 0.06], "orange", [x, -0.36, z]);
  b.box([0.9, 0.86, wide * 0.72], "teal", [to + 0.42, deck - 0.45, z]);
  b.box([0.5, 0.74, wide * 0.44], "teal", [to + 1.05, deck - 0.37, z]);
  b.box([long - 0.3, 0.08, wide - 0.3], "gear", [x, deck - 0.03, z]);
  // Rail all round
  b.box([long + 0.1, 0.2, 0.12], "cream", [x, deck + 0.05, near]);
  b.box([long + 0.1, 0.2, 0.12], "cream", [x, deck + 0.05, far]);
  b.box([0.12, 0.2, wide], "cream", [from, deck + 0.05, z]);
  b.box([0.12, 0.2, wide], "cream", [to, deck + 0.05, z]);
  // Wheelhouse in the stern corner, at the back
  b.box([1.15, 1.15, 1.1], "cream", [from + 0.75, deck + 0.6, far + 0.75]);
  b.box([1.35, 0.1, 1.3], "orange", [from + 0.75, deck + 1.22, far + 0.75]);
  b.box([0.86, 0.44, 0.05], "teal", [from + 0.75, deck + 0.8, far + 1.32]);
  b.box([0.74, 0.32, 0.06], "window", [from + 0.75, deck + 0.8, far + 1.33]);
  b.box([0.05, 0.34, 0.07], "teal", [from + 0.75, deck + 0.8, far + 1.335]);
  // A lamp at its corner, over the deck
  b.box([0.3, 0.05, 0.05], "iron", [from + 1.45, deck + 1.12, far + 1.24]);
  b.prism(0.05, 0.13, 0.08, 8, "iron", [from + 1.58, deck + 1.07, far + 1.24]);
  b.prism(0.09, 0.07, 0.15, 8, "bulb", [from + 1.58, deck + 0.96, far + 1.24]);
  b.prism(0.13, 0.13, 0.5, 8, "teal", [from + 0.5, deck + 1.5, far + 0.5]);
  b.prism(0.14, 0.14, 0.12, 8, "orange", [from + 0.5, deck + 1.62, far + 0.5]);
  // Tyres between the hull and the jetty, bollards, and the ropes that hold it
  [-1.6, 0.6, 2.8].forEach((u) => b.prism(0.24, 0.24, 0.14, 10, "dark", [u, 0.08, near + 0.12], [Math.PI / 2, 0, 0]));
  [from + 0.5, to - 0.4].forEach((u, i) => {
    b.prism(0.09, 0.12, 0.24, 8, "iron", [u, deck + 0.24, near - 0.02]);
    b.box([0.05, 0.05, 1.0], "rope", [u + (i ? 0.2 : -0.2), 0.42, near + 0.46], [0.42, i ? 0.4 : -0.4, 0]);
    b.prism(0.08, 0.11, 0.3, 8, "iron", [u + (i ? 0.4 : -0.4), DECK_Y + 0.15, near + 0.92]);
  });
  const all = b.build();
  const roof = drift(set, 1.36, 1.3, 0.16, 4);
  roof.position.set(from + 0.75, deck + 1.26, far + 0.75);
  all.add(roof);
  return all;
}

/** A solid with a top of four corners, in order round it, and level sides `deep` down. Boards cut like this fit a curve. */
function slab(top: V3[], deep: number) {
  const [a, b, c, d] = top;
  const low = top.map(([x, y, z]): V3 => [x, y - deep, z]);
  const quad = (p: V3, q: V3, r: V3, s: V3) => [...p, ...q, ...r, ...p, ...r, ...s];
  const sides = top.flatMap((p, i) => quad(p, low[i], low[(i + 1) % 4], top[(i + 1) % 4]));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...quad(a, b, c, d), ...sides, ...quad(low[0], low[3], low[2], low[1])], 3));
  return g;
}

/** The same for one board among many: it also knows how far across it a place is, how wide it is, and how far its two ends
 * are from the middle of the way over (see blocks.ts). */
function plank(top: V3[], deep: number, wide: number, off: [number, number]) {
  const g = slab(top, deep);
  const n = g.attributes.position.count;
  const seam = new Float32Array(n * 3);
  // Two triangles make its top: from its left edge to its right one
  [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]].forEach(([k, e], i) => seam.set([k * wide, wide, off[e]], i * 3));
  g.setAttribute("aSeam", new THREE.BufferAttribute(seam, 3));
  return g;
}

/** The boardwalk (see pier.ts): boards laid one by one on beams, on posts that stand in the water. */
function boardwalk(set: BlockSet, origin: THREE.Vector3) {
  const b = new Build(set);
  /** The railing on the viewer's side, which breaks up into dots at this stop (see dots.ts). */
  const front = new Build(set);
  const planks = new Build(set);
  let into = b;
  const rand = seeded(31);
  const board = (): Style => (rand() > 0.6 ? "boardPale" : "board");
  const place = (x: number, y: number, z: number): V3 => [x - origin.x, y, z - origin.z];
  /** A place on the pier: `side` metres off its middle line, towards the viewer, and `up` from its boards. */
  const on = (x: number, side: number, up = 0): V3 => {
    const a = slant(x);
    return place(x - Math.sin(a) * side, pierTop(x) + up, pierLine(x) + Math.cos(a) * side);
  };
  /** A straight round or square piece from one place to another. */
  const V = (p: V3) => new THREE.Vector3(...p);
  const between = (p: V3, q: V3, r: number, sides: number, style: Style) => {
    const way = V(q).sub(V(p));
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()));
    const mid = V(p).add(V(q)).multiplyScalar(0.5);
    into.prism(r, r, way.length(), sides, style, [mid.x, mid.y, mid.z], [e.x, e.y, e.z]);
  };
  /** Up from the bottom of the pond. */
  const post = ([x, y, z]: V3, tall: number, r = 0.1) => {
    into.prism(r, r * 1.2, tall + 1.8, 7, "bark", [x, y + tall / 2 - 0.9, z]);
    into.prism(r * 1.15, r * 1.25, 0.07, 7, "iron", [x, y + tall + 0.03, z]);
  };
  const lantern = ([x, y, z]: V3, tall: number) => {
    post([x, y, z], tall, 0.12);
    b.box([0.24, 0.05, 0.24], "iron", [x, y + tall + 0.09, z]);
    b.box([0.17, 0.22, 0.17], "bulb", [x, y + tall + 0.22, z]);
    b.prism(0.03, 0.2, 0.13, 4, "iron", [x, y + tall + 0.39, z], [0, Math.PI / 4, 0]);
  };

  // The landing, with beams along its edges and a sill let into the bank
  const L = LANDING;
  const rows = Math.round((L.to - L.from) / 0.46);
  const step = (L.to - L.from) / rows;
  for (let i = 0; i < rows; i++) {
    const x0 = L.from + i * step;
    const x1 = L.from + (i + 1) * step;
    const near = L.near + (rand() - 0.5) * 0.1;
    planks.geo(plank([place(x0, DECK_Y, L.far), place(x0, DECK_Y, near), place(x1, DECK_Y, near), place(x1, DECK_Y, L.far)], 0.09, step, [L.far - pierLine(Math.max(x0, PIER.from - 2)), near - pierLine(Math.max(x0, PIER.from - 2))]), board());
  }
  [L.near - 0.14, L.far + 0.14].forEach((z) => b.box([L.to - L.from, 0.2, 0.15], "bark", place((L.from + L.to) / 2, DECK_Y - 0.19, z)));
  [L.near - 0.065, L.far + 0.065].forEach((z) => b.box([L.to - L.from, 0.09, 0.13], "bark", place((L.from + L.to) / 2, DECK_Y + 0.035, z)));
  b.box([0.2, 0.3, L.near - L.far + 0.1], "bark", place(L.from - 0.09, DECK_Y - 0.14, (L.near + L.far) / 2));

  // The pier, board by board along its middle line. Each is cut to the curve, so there are no gaping joints
  const marks = [PIER.from];
  while (marks[marks.length - 1] < PIER.to) {
    const x = marks[marks.length - 1];
    marks.push(x + 0.46 * Math.cos(slant(x)));
  }
  const spread = (PIER.to - PIER.from) / (marks[marks.length - 1] - PIER.from);
  const xs = marks.map((x) => PIER.from + (x - PIER.from) * spread);
  xs.slice(1).forEach((x1, i) => {
    const x0 = xs[i];
    const near = (rand() - 0.5) * 0.1;
    const far = (rand() - 0.5) * 0.1;
    const h0 = pierHalf(x0);
    const h1 = pierHalf(x1);
    planks.geo(plank([on(x0, -h0 + far), on(x0, h0 + near), on(x1, h1 + near), on(x1, -h1 + far)], 0.09, x1 - x0, [-h0, h0]), board());
    // Beams under both edges, and a kerb on top of them
    ([-1, 1] as const).forEach((s) => {
      const strip = (x: number, h: number, a: number, c: number, up: number): [V3, V3] => [on(x, s * h - a, up), on(x, s * h + c, up)];
      const lay = (a: number, c: number, up: number, deep: number) => {
        const [p, q] = strip(x0, h0, a, c, up);
        const [r, t] = strip(x1, h1, a, c, up);
        b.geo(slab([p, q, t, r], deep), "bark");
      };
      lay(s > 0 ? 0.21 : -0.06, s > 0 ? -0.06 : 0.21, -0.09, 0.2);
      lay(s > 0 ? 0.13 : 0.0, s > 0 ? 0.0 : 0.13, 0.075, 0.075);
    });
  });

  // One railing all the way over: posts with a rope slung between them, and a lantern where it starts from the land. Only
  // the side where the barge lies is open, to load from
  const RAIL = 0.62;
  /** `lit` says whether there is a lantern at its two ends. */
  const rail = (at: (x: number) => V3, from: number, to: number, spans: number, lit: [boolean, boolean]) => {
    for (let i = 0; i <= spans; i++) {
      const x = lerp(from, to, i / spans);
      if ((i === 0 && lit[0]) || (i === spans && lit[1])) lantern(at(x), 1.05);
      else post(at(x), RAIL + 0.12, 0.085);
      if (!i) continue;
      const before = lerp(from, to, (i - 1) / spans);
      const line = Array.from({ length: 6 }, (_, m) => {
        const u = m / 5;
        const [lx, ly, lz] = at(lerp(before, x, u));
        return [lx, ly + RAIL - 0.2 * 4 * u * (1 - u), lz] as V3;
      });
      line.slice(1).forEach((q, m) => between(line[m], q, 0.032, 5, "rope"));
    }
  };
  const EDGE = 0.09;
  const LAST_POST = PIER.to - 0.2;
  into = front;
  rail((x) => (x < PIER.from ? place(x, DECK_Y, L.near + EDGE) : on(x, pierHalf(x) + EDGE)), L.from + 0.12, LAST_POST, 12, [true, true]);
  into = b;
  // Cut halfway between two posts, so that each of them is either whole or gone
  const gap = (LAST_POST - L.from - 0.12) / 12;
  dots.uCut.value = [1.5, 6.5].map((k) => L.from + 0.12 + k * gap - origin.x) as [number, number];
  // On the other side it starts at the bow of the barge, and behind the landing it runs up to the stern
  rail((x) => on(x, -pierHalf(x) - EDGE), PIER.widens, LAST_POST, 5, [false, true]);
  rail((x) => place(x, DECK_Y, L.far - EDGE), L.from + 0.12, L.to - 0.12, 3, [true, false]);
  // Further out a log from post to post carries the beams
  for (let i = 0; i <= 5; i++) {
    const x = lerp(PIER.widens, LAST_POST, i / 5);
    const out = pierHalf(x) + 0.21;
    if (i < 5) between(on(x, -out, -0.36), on(x, out, -0.36), 0.085, 7, "bark");
  }
  // A sill on the far shore, sunk into the sand
  {
    const x = PIER.to;
    const h = pierHalf(x);
    b.geo(slab([on(x - 0.1, -h, 0.01), on(x - 0.1, h, 0.01), on(x + 0.1, h, 0.01), on(x + 0.1, -h, 0.01)], 0.3), "bark");
  }
  const all = b.build();
  all.add(planks.build());
  all.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === set.base) o.material = set.boards;
  });
  const railing = front.build();
  railing.userData.dots = true;
  railing.traverse((o) => {
    if (o instanceof THREE.Mesh && o.material === set.base) o.material = set.railing;
  });
  all.add(railing);
  return all;
}

// ── Agents: sixteen containers on a barge. Clouds carry twelve of them off, and the spider keeps adding more ──
function buildQuay(scene: THREE.Scene, set: BlockSet, calm: boolean): Station & { pods: THREE.Object3D; setUpright: (v: boolean) => void } {
  const root = new THREE.Group();
  root.position.set(stopX(2) + 1.6, 0, stopZ(2) - 0.5);
  scene.add(root);

  const q = new Build(set);
  // Crates on the landing
  q.box([0.5, 0.42, 0.5], "wood", [-3.7, 0.34, -1.75], [0, 0.2, 0]);
  q.box([0.38, 0.32, 0.38], "wood", [-3.65, 0.71, -1.75], [0, -0.1, 0]);
  q.box([0.46, 0.38, 0.4], "wood", [-4.3, 0.32, -1.5], [0, 0.3, 0]);
  root.add(q.build());
  root.add(boardwalk(set, root.position), barge(set));

  const CW = 0.78;
  const CH = 0.8;
  const CL = 1.72;
  const trash: { dispose: () => void }[] = [];
  /** Doors are painted, not modelled: a big stencilled number on one, locking bars on the other. */
  const doors = (number: string, base: string, light: string, dark: string, ink: string) => {
    const map = paintTexture(36, 36, (c, w, h) => {
      c.fillStyle = base;
      c.fillRect(0, 0, w, h);
      c.fillStyle = light;
      c.fillRect(0, 0, w, 2);
      c.fillStyle = dark;
      c.frame(1.5, 2, w - 3, h - 4, 1.4);
      c.fillRect(17.2, 2, 1.6, h - 4);
      c.ctx.font = `800 17px ${SIGN_FONT}`;
      c.ctx.textBaseline = "top";
      c.ctx.textAlign = "center";
      c.ctx.fillStyle = ink;
      c.ctx.fillText(number, 10.2, 5.5, 13);
      c.fillStyle = ink;
      c.fillRect(5, 26, 10.4, 2);
      c.fillStyle = "#c9ccd3";
      [22.5, 29].forEach((x) => c.fillRect(x, 4, 1.6, h - 8));
      c.fillStyle = "#f3ecd6";
      c.fillRect(20.8, 19, 5, 2.4);
      c.fillRect(27.3, 19, 5, 2.4);
    });
    const m = new THREE.MeshStandardMaterial({ map });
    trash.push(map, m);
    return m;
  };
  const shell = (s: Style, paint: THREE.Material) => {
    const b = new Build(set);
    b.box([CW - 0.05, CH - 0.05, CL - 0.05], s);
    // Five broad ribs: fine ones break up into stripes at this size
    for (let i = 0; i < 5; i++) {
      const z = -CL / 2 + 0.24 + i * 0.31;
      ([-1, 1] as const).forEach((sx) => b.box([0.06, CH - 0.16, 0.16], s, [sx * (CW / 2 - 0.02), 0, z]));
      b.box([CW - 0.16, 0.06, 0.16], s, [0, CH / 2 - 0.02, z]);
    }
    ([-1, 1] as const).forEach((sx) => {
      ([-1, 1] as const).forEach((sy) => b.box([0.08, 0.08, CL - 0.04], s, [sx * (CW / 2 - 0.035), sy * (CH / 2 - 0.035), 0]));
      ([-1, 1] as const).forEach((sz) => b.box([0.08, CH - 0.04, 0.08], s, [sx * (CW / 2 - 0.035), 0, sz * (CL / 2 - 0.035)]));
    });
    ([-1, 1] as const).forEach((sx) =>
      ([-1, 1] as const).forEach((sy) =>
        ([-1, 1] as const).forEach((sz) => b.box([0.11, 0.11, 0.11], "iron", [sx * (CW / 2 - 0.03), sy * (CH / 2 - 0.03), sz * (CL / 2 - 0.03)]))
      )
    );
    const g = b.build();
    const face = new THREE.Mesh(new THREE.PlaneGeometry(CW - 0.1, CH - 0.1), paint);
    face.position.z = CL / 2 + 0.012;
    face.receiveShadow = true;
    g.add(face);
    return g;
  };
  const stay = shell("boxOrange", doors("05", "#e2632a", "#ff9159", "#8e3310", "#fff3dc"));
  const go = [
    shell("boxSteel", doors("01", "#8e929b", "#c3c7d0", "#484c55", "#fbfaf4")),
    shell("boxOlive", doors("02", "#7a7f8c", "#9ea3ae", "#3a3e4a", "#f7f1df")),
    shell("boxTeal", doors("03", "#bdb5a0", "#e0d8c2", "#8d8676", "#16262d")),
    shell("boxCream", doors("04", "#ddd4ba", "#fbf5e2", "#8d8676", "#16262d")),
  ];

  const cloudMat = set.base.clone();
  cloudMat.emissive.setHex(0xffffff);
  cloudMat.emissiveIntensity = 0.16;
  const cloudProto = [1, -1].map((flip) => {
    const b = new Build(set);
    cloudParts(b, flip);
    const g = b.build();
    g.children.forEach((m) => ((m as THREE.Mesh).material = cloudMat));
    return g;
  });
  const ropeGeo = new Build(set).prism(0.014, 0.014, 1, 5, "rope").merge();

  const stack = new THREE.Group();
  stack.position.set(0.85, BARGE.deck, -0.5);
  stack.rotation.y = -0.42;
  root.add(stack);

  // Eight columns, two high. Two columns stay.
  const lifts: { grp: THREE.Group; order: number; seed: number; home: THREE.Vector3 }[] = [];
  const rand = seeded(97);
  const plan: [number, number, boolean][] = [
    [0, 1, false], [3, 1, false], [2, 0, false], [0, 0, false], [3, 0, false], [1, 0, true], [2, 1, false], [1, 1, true],
  ];
  plan.forEach(([cx, cz, stays], i) => {
    const grp = new THREE.Group();
    grp.position.set((cx - 1.5) * 0.9, 0, (cz - 0.5) * 1.88);
    for (let h = 0; h < 2; h++) {
      const c = (stays ? stay : go[(i + h * 2 + cx) % 4]).clone();
      c.position.y = CH / 2 + h * (CH + 0.01);
      grp.add(c);
    }
    stack.add(grp);
    if (stays) return;
    const cloud = cloudProto[i % 2].clone();
    cloud.position.y = CH * 2 + 1.1;
    cloud.scale.setScalar(0.78);
    cloud.rotation.y = 0.42;
    grp.add(cloud);
    ([-1, 1] as const).forEach((sx) =>
      ([-1, 1] as const).forEach((sz) => {
        const from = new THREE.Vector3(sx * (CW / 2 - 0.04), CH * 2, sz * (CL / 2 - 0.04));
        const to = new THREE.Vector3(sx * 0.22, CH * 2 + 1.0, sz * 0.2);
        const r = new THREE.Mesh(ropeGeo, set.base);
        r.position.addVectors(from, to).multiplyScalar(0.5);
        r.scale.y = from.distanceTo(to);
        r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.clone().sub(from).normalize());
        grp.add(r);
      })
    );
    lifts.push({ grp, order: lifts.length, seed: rand() * 6, home: grp.position.clone() });
  });

  // How many are at work, on a board at the end of the quay
  const count = screenCanvas(66, 58);
  const countMat = new THREE.MeshStandardMaterial({ map: count.tex, roughness: 0.85 });
  trash.push(count.tex, countMat);
  const tell = (n: number) => {
    const c = count.ctx;
    c.fillStyle = "#24414b";
    c.fillRect(0, 0, 66, 58);
    drawText(c, "Agents", 6, 2, 18, "#ffc94d");
    c.textAlign = "center";
    drawText(c, String(n), 33, 17, 42, "#fff3dc");
    c.textAlign = "left";
    count.tex.needsUpdate = true;
  };
  tell(1);
  const board = new THREE.Group();
  board.position.set(3.35, BARGE.deck, 1.35);
  board.rotation.y = -0.3;
  board.add(
    new Build(set)
      .box([1.4, 1.24, 0.12], "steel", [0, 1.12, 0], [0, 0, 0], true)
      .box([0.12, 0.6, 0.12], "gear", [-0.45, 0.25, -0.02])
      .box([0.12, 0.6, 0.12], "gear", [0.45, 0.25, -0.02])
      .build()
  );
  const face = new THREE.Mesh(new THREE.PlaneGeometry(1.28, 1.12), countMat);
  face.position.set(0, 1.12, 0.064);
  board.add(face);
  root.add(board);
  const pods = buildPods(scene, set, cloudProto[0], tell, calm);
  pods.play.hits.push(hitBox(root, [6.9, 1.0, 4.6], [0.7, 0.2, -0.4]), hitBox(root, [3.9, 4.6, 2.4], [1.0, 2.5, -0.5]), hitBox(board, [1.5, 1.7, 0.3], [0, 0.85, 0]));

  // A small ferry crossing behind
  const b = new Build(set);
  const hull = (y0: number, y1: number, grow: number) => {
    const deck = new THREE.Shape(
      ([[-1.3, -0.42], [0.9, -0.42], [1.6, 0], [0.9, 0.42], [-1.3, 0.42]] as const).map(([x, z]) => new THREE.Vector2(x * grow, z * grow))
    );
    const g = new THREE.ExtrudeGeometry(deck, { depth: y1 - y0, bevelEnabled: false });
    g.rotateX(-Math.PI / 2);
    g.translate(0, y0, 0);
    return g;
  };
  b.geo(hull(-0.18, 0.02, 0.9), "leather");
  b.geo(hull(0.0, 0.3, 0.97), "steel");
  b.geo(hull(0.28, 0.4, 1.03), "cream");
  b.box([1.5, 0.42, 0.66], "cream", [-0.25, 0.58, 0]);
  ([-0.75, -0.35, 0.05] as const).forEach((x) => ([-1, 1] as const).forEach((s) => b.box([0.26, 0.2, 0.05], "window", [x, 0.62, s * 0.335])));
  b.box([0.6, 0.32, 0.54], "olive", [0.1, 0.94, 0]);
  b.prism(0.13, 0.15, 0.44, 8, "orange", [-0.55, 0.98, 0]);
  const boat = b.build(false);
  boat.scale.setScalar(1.4);
  scene.add(boat);

  return {
    root,
    pods: pods.root,
    play: pods.play,
    setUpright: (v: boolean) => {
      pods.setUpright(v);
      board.position.set(v ? 1.2 : 3.35, BARGE.deck, v ? 1.6 : 1.35);
    },
    update(elapsed, f, light, dt, hands) {
      pods.update(elapsed, f, dt, hands);
      root.visible = f < 3.1;
      boat.visible = f < 2.72;
      if (!root.visible) return;
      boat.position.set(stopX(2) + 9 - ((elapsed * 0.22) % 26), WATER_Y + 0.2 + Math.sin(elapsed * 1.1) * 0.03, stopZ(2) - 13.5);
      boat.rotation.set(0, Math.PI, Math.sin(elapsed * 0.9) * 0.015);
      cloudMat.color.setHex(0xffffff).lerp(light.horizon, 0.14);
      // Lifting starts as the quay comes into view and carries on while you read
      // From the start they are seen far off, already in the air. They are back on the ground before anyone gets there
      const ahead = calm ? 0.68 : 0.68 + Math.sin(onSteps(elapsed) * 0.4) * 0.09;
      const p = f < 0.9 ? ahead : smoothstep(1.72, 2.62, f) * 1.55;
      const beat = onSteps(elapsed);
      lifts.forEach((l) => {
        const t = Math.max(0, p - l.order * 0.13);
        // They leave the picture before the next headline takes that part of the sky
        const up = Math.pow(t, 1.7) * 7.2 + (t > 0.05 ? smoothstep(2.4, 2.9, f) * 11 : 0);
        const free = clamp01(up / 0.6);
        l.grp.position.set(
          l.home.x + up * 0.1 * (l.home.x > 0 ? 1 : 0.4) + Math.sin(beat * 0.7 + l.seed) * 0.05 * free,
          up + Math.sin(beat * 1.1 + l.seed) * 0.04 * free,
          l.home.z - up * 0.12
        );
        l.grp.rotation.z = Math.sin(beat * 0.9 + l.seed) * 0.03 * free;
        l.grp.rotation.y = Math.sin(beat * 0.35 + l.seed) * 0.12 * free;
      });
    },
    dispose() {
      disposeTree(root);
      disposeTree(boat);
      pods.dispose();
      [stay, ...go, ...cloudProto].forEach(disposeTree);
      ropeGeo.dispose();
      cloudMat.dispose();
      trash.forEach((t) => t.dispose());
    },
  };
}

// ── ATI Motors: a map editor. Put a stop on the map and a vehicle drives to it ──
function buildMapYard(scene: THREE.Scene, set: BlockSet, calm: boolean): Station {
  const W = 288;
  const H = 200;
  const PW = 5.3;
  const PD = 3.68;
  const root = new THREE.Group();
  root.position.set(stopX(STOP.robots) + 0.95, 0, stopZ(STOP.robots) - 0.15);
  scene.add(root);

  const toX = (x: number) => (x / W - 0.5) * PW;
  const toZ = (y: number) => (y / H - 0.5) * PD;
  const TOP = 0.13;
  const b = new Build(set);
  b.box([PW, 0.1, PD], "dark", [0, 0.06, 0]);
  ([-1, 1] as const).forEach((s) => {
    b.box([PW + 0.5, 0.17, 0.24], "olive", [0, 0.085, s * (PD / 2 + 0.12)]);
    b.box([0.24, 0.17, PD], "olive", [s * (PW / 2 + 0.12), 0.085, 0]);
  });
  ([-1, 1] as const).forEach((sx) =>
    ([-1, 1] as const).forEach((sz) => {
      const x = sx * (PW / 2 + 0.12);
      const z = sz * (PD / 2 + 0.12);
      b.box([0.36, 0.24, 0.36], "gear", [x, 0.12, z]);
      b.prism(0.03, 0.045, 0.5, 6, "steel", [x, 0.48, z]);
      b.prism(0.1, 0.07, 0.17, 6, "bulb", [x, 0.79, z]);
      b.prism(0.02, 0.14, 0.09, 6, "iron", [x, 0.92, z]);
    })
  );
  // Warehouses standing on the map: x, y, w, h in map pixels, then height
  const sheds: [number, number, number, number, number, Style][] = [
    [62, 50, 62, 38, 0.42, "cream"], [152, 45, 62, 32, 0.32, "steel"], [233, 55, 40, 52, 0.55, "cream"], [118, 110, 48, 30, 0.28, "steel"], [200, 125, 58, 32, 0.36, "steel"],
  ];
  sheds.forEach(([x, y, w, h, z, style]) => {
    const bw = (w / W) * PW;
    const bd = (h / H) * PD;
    b.box([bw, z, bd], style, [toX(x), TOP + z / 2, toZ(y)], [0, 0, 0], true);
    b.box([bw + 0.06, 0.06, bd + 0.06], "gear", [toX(x), TOP + z, toZ(y)]);
    b.box([0.16, 0.1, 0.16], "iron", [toX(x) + bw * 0.2, TOP + z + 0.08, toZ(y)]);
    const n = Math.max(2, Math.floor(bw / 0.26));
    for (let k = 0; k < n; k++)
      b.box([0.17, Math.min(0.2, z * 0.5), 0.03], "window", [toX(x) - bw / 2 + ((k + 0.5) * bw) / n, TOP + z * 0.42, toZ(y) + bd / 2 + 0.008]);
  });
  root.add(b.build());

  const map = screenCanvas(W, H, 4);
  const mapMat = new THREE.MeshBasicMaterial({ map: map.tex });
  const hitGeo = new THREE.PlaneGeometry(PW, PD);
  hitGeo.rotateX(-Math.PI / 2);
  const mapHitMesh = new THREE.Mesh(hitGeo, mapMat);
  mapHitMesh.position.y = TOP;
  root.add(mapHitMesh);
  // Lets the sheds and the mech cast real shadows onto the drawn map
  const shadeMat = new THREE.ShadowMaterial({ opacity: 0.55, color: 0x0d0d08 });
  const shade = new THREE.Mesh(hitGeo, shadeMat);
  shade.position.y = TOP + 0.003;
  shade.receiveShadow = true;
  root.add(shade);

  // Two tugs on a loop that keeps clear of the sheds
  const loop = new THREE.CatmullRomCurve3(
    ([[22, 82], [108, 80], [158, 80], [168, 92], [206, 98], [262, 100], [264, 164], [175, 168], [80, 164], [24, 150]] as const).map(
      ([x, y]) => new THREE.Vector3(toX(x), TOP, toZ(y))
    ),
    true,
    "catmullrom",
    0.2
  );
  const loopPx = loop.getSpacedPoints(220).map((v) => [(v.x / PW + 0.5) * W, (v.z / PD + 0.5) * H] as const);
  const makeTug = (style: Style) => {
    const t = new Build(set);
    t.box([0.26, 0.12, 0.4], style, [0, 0.12, 0]);
    t.box([0.2, 0.14, 0.13], "steel", [0, 0.24, -0.11]);
    t.prism(0.05, 0.05, 0.07, 8, "beacon", [0, 0.345, -0.11]);
    t.box([0.18, 0.05, 0.03], "lamp", [0, 0.12, 0.205]);
    ([-1, 1] as const).forEach((s) => ([-0.12, 0.12] as const).forEach((z) => t.prism(0.055, 0.055, 0.06, 8, "dark", [s * 0.13, 0.055, z], [0, 0, Math.PI / 2])));
    t.box([0.05, 0.03, 0.14], "iron", [0, 0.08, -0.25]);
    t.box([0.26, 0.05, 0.36], "iron", [0, 0.1, -0.48]);
    t.box([0.21, 0.17, 0.25], "wood", [0, 0.21, -0.48]);
    ([-1, 1] as const).forEach((s) => t.prism(0.05, 0.05, 0.06, 8, "dark", [s * 0.13, 0.05, -0.48], [0, 0, Math.PI / 2]));
    const g = t.build();
    root.add(g);
    return g;
  };
  const tugs = [
    { obj: makeTug("orange"), off: 0.12, hue: "#ff9a5c" },
    { obj: makeTug("gold"), off: 0.62, hue: "#ffd76a" },
  ];
  const tan = new THREE.Vector3();

  const pinProto = new Build(set)
    .prism(0.02, 0.02, 0.46, 6, "steel", [0, 0.23, 0])
    .prism(0.08, 0.11, 0.05, 6, "gear", [0, 0.025, 0])
    .box([0.3, 0.17, 0.04], "orange", [0.15, 0.42, 0])
    .build();
  // Pins are put up later on, so they have to be told by themselves that they belong to the subject
  pinProto.traverse((o) => o.layers.enable(BUILT));
  let now = 0;
  let last = -1;

  // ── Routes ──────────────────────────────────────────────────────────────
  // The free floor in squares of six map pixels, with room for a vehicle round every shed
  const CELL = 6;
  const COLS = W / CELL;
  const ROWS = Math.floor(H / CELL);
  const freeAt = (x: number, y: number) =>
    x > 10 && y > 10 && x < W - 10 && y < H - 10 && !sheds.some(([bx, by, bw, bh]) => Math.abs(x - bx) < bw / 2 + 11 && Math.abs(y - by) < bh / 2 + 11);
  const free = Array.from({ length: COLS * ROWS }, (_, i) => freeAt(((i % COLS) + 0.5) * CELL, (Math.floor(i / COLS) + 0.5) * CELL));
  type P2 = [number, number];
  /** The nearest free square to a point. */
  const square = (x: number, y: number) => {
    let best = 0;
    let far = Infinity;
    free.forEach((ok, i) => {
      if (!ok) return;
      const d = Math.hypot(((i % COLS) + 0.5) * CELL - x, (Math.floor(i / COLS) + 0.5) * CELL - y);
      if (d < far) {
        far = d;
        best = i;
      }
    });
    return best;
  };
  const middle = (i: number): P2 => [((i % COLS) + 0.5) * CELL, (Math.floor(i / COLS) + 0.5) * CELL];
  const clear = (a: P2, b: P2) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 3);
    for (let i = 1; i < n; i++) if (!freeAt(lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n))) return false;
    return true;
  };
  /** The shortest way between two points, round the sheds. */
  const findWay = (from: P2, to: P2): P2[] => {
    const start = square(...from);
    const goal = square(...to);
    const cost = new Float32Array(free.length).fill(Infinity);
    const back = new Int32Array(free.length).fill(-1);
    const open = [goal];
    cost[goal] = 0;
    while (open.length) {
      let k = 0;
      for (let i = 1; i < open.length; i++) if (cost[open[i]] < cost[open[k]]) k = i;
      const at = open.splice(k, 1)[0];
      if (at === start) break;
      const cx = at % COLS;
      const cy = Math.floor(at / COLS);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = cx + dx;
          const y = cy + dy;
          if ((!dx && !dy) || x < 0 || y < 0 || x >= COLS || y >= ROWS) continue;
          const i = y * COLS + x;
          const c = cost[at] + Math.hypot(dx, dy);
          if (!free[i] || c >= cost[i] - 1e-6) continue;
          cost[i] = c;
          back[i] = at;
          if (!open.includes(i)) open.push(i);
        }
    }
    const way: P2[] = [from];
    for (let i = start; i >= 0; i = back[i]) way.push(middle(i));
    // Cut the corners that need no square by square walking
    const out: P2[] = [way[0]];
    for (let i = 0; i < way.length - 1; ) {
      let j = way.length - 1;
      while (j > i + 1 && !clear(way[i], way[j])) j--;
      out.push(way[j]);
      i = j;
    }
    return out;
  };

  /** Stops still to be made, the first one being driven to. */
  const stopsAhead: { x: number; y: number; born: number; gone: number; pin: THREE.Group }[] = [];
  const lead = { way: null as P2[] | null, gone: 0, back: false, pause: 0, loop: tugs[0].off };
  const starter = selfStarter(9, 1.5);
  // Pointed at: a square on the grid, and the way the vehicle would take to it
  const spot = cornerFrame(0.36, 0.36, 0.11);
  spot.mesh.rotation.x = -Math.PI / 2;
  root.add(spot.mesh);
  const aim = { on: false, shown: 0, cell: -1, way: null as P2[] | null, asked: 0 };
  const suggestions: P2[] = [[140, 165], [262, 112], [70, 140], [118, 80], [215, 172], [30, 108]];
  let suggested = 0;
  const play: Play = {
    hits: [mapHitMesh],
    hint(at) {
      aim.on = false;
      if (!at || stopsAhead.length >= 5) return;
      const cell = square(...onMap(at));
      const [x, y] = middle(cell);
      aim.on = !stopsAhead.some((k) => !k.gone && Math.hypot(k.x - x, k.y - y) < 10);
      if (cell === aim.cell) return;
      aim.cell = cell;
      aim.way = null;
    },
    act(at) {
      let x: number;
      let y: number;
      if (at) [x, y] = onMap(at);
      else [x, y] = suggestions[suggested++ % suggestions.length];
      [x, y] = middle(square(x, y));
      starter.reset();
      play.since = 0;
      newest.set(root.position.x + toX(x), TOP, root.position.z + toZ(y));
      if (stopsAhead.length >= 5) return;
      const pin = pinProto.clone();
      pin.position.set(toX(x), TOP, toZ(y));
      root.add(pin);
      stopsAhead.push({ x, y, born: now, gone: 0, pin });
      cue("pin", { stop: STOP.robots });
      // Turn round if it was on its way home
      if (lead.back) {
        lead.way = null;
        lead.back = false;
      }
    },
    since: 99,
    left: reach(),
    right: reach(),
    marker: new THREE.Vector3(root.position.x + 0.1, 1.5, root.position.z + 0.75),
    tap: new THREE.Vector3(stopX(STOP.robots) + 2.36, 0.13, stopZ(STOP.robots) + 1.26),
  };
  const onMap = (at: THREE.Vector3): P2 => [((at.x - root.position.x) / PW + 0.5) * W, ((at.z - root.position.z) / PD + 0.5) * H];
  const pencil = new THREE.Vector3();
  /** Where the newest stop is. */
  const newest = new THREE.Vector3();

  /** Drives the first vehicle: round the loop, off to each stop, and home again. */
  const drive = (dt: number) => {
    const { obj } = tugs[0];
    const here: P2 = [(obj.position.x / PW + 0.5) * W, (obj.position.z / PD + 0.5) * H];
    if (lead.pause > 0) {
      lead.pause -= dt;
      return;
    }
    if (!lead.way) {
      const goal = stopsAhead.find((k) => !k.gone);
      if (goal) {
        lead.way = findWay(here, [goal.x, goal.y]);
        lead.gone = 0;
      } else {
        lead.loop = (lead.loop + dt * 0.026) % 1;
        loop.getPointAt(lead.loop, obj.position);
        loop.getTangentAt(lead.loop, tan);
        obj.rotation.y = Math.atan2(tan.x, tan.z);
        return;
      }
    }
    lead.gone += dt * 46;
    let left = lead.gone;
    const way = lead.way;
    for (let i = 1; i < way.length; i++) {
      const [ax, ay] = way[i - 1];
      const [bx, by] = way[i];
      const long = Math.hypot(bx - ax, by - ay);
      if (left < long) {
        const u = left / long;
        obj.position.set(toX(lerp(ax, bx, u)), TOP, toZ(lerp(ay, by, u)));
        let turn = Math.atan2(toX(bx) - toX(ax), toZ(by) - toZ(ay)) - obj.rotation.y;
        turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
        obj.rotation.y += turn * Math.min(1, dt * 10);
        return;
      }
      left -= long;
    }
    // Arrived
    const end = way[way.length - 1];
    obj.position.set(toX(end[0]), TOP, toZ(end[1]));
    lead.way = null;
    if (lead.back) {
      lead.back = false;
      return;
    }
    const done = stopsAhead.find((k) => !k.gone);
    if (done) {
      done.gone = now;
      cue("arrive", { stop: STOP.robots });
    }
    lead.pause = 0.7;
    if (!stopsAhead.some((k) => !k.gone)) {
      // Home to the nearest point of the loop
      let best = 0;
      loopPx.forEach(([x, y], i) => {
        if (Math.hypot(x - end[0], y - end[1]) < Math.hypot(loopPx[best][0] - end[0], loopPx[best][1] - end[1])) best = i;
      });
      lead.way = findWay(end, [loopPx[best][0], loopPx[best][1]]);
      lead.gone = 0;
      lead.back = true;
      lead.loop = best / (loopPx.length - 1);
    }
  };

  const draw = (elapsed: number, reveal: number) => {
    const c = map.ctx;
    c.fillStyle = "#16262d";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#1f343c";
    for (let x = 0; x < W; x += 36) c.fillRect(x, 0, 2, H);
    for (let y = 10; y < H; y += 36) c.fillRect(0, y, W, 2);

    const n = Math.floor(loopPx.length * reveal);
    c.strokeStyle = "#2f4a53";
    c.lineWidth = 17;
    c.lineJoin = c.lineCap = "round";
    const lane = (from: number, to: number) => {
      c.beginPath();
      for (let i = from; i <= to; i++) c.lineTo(loopPx[i][0], loopPx[i][1]);
      c.stroke();
    };
    lane(0, Math.min(n, loopPx.length - 1));
    c.strokeStyle = "#ffc94d";
    c.lineWidth = 3;
    c.setLineDash([9, 7]);
    c.lineDashOffset = -elapsed * 8;
    lane(0, Math.min(n, loopPx.length - 1));
    c.setLineDash([]);

    // Sensor sweep: rays that stop at the sheds
    tugs.forEach(({ obj, hue }, k) => {
      const cx = (obj.position.x / PW + 0.5) * W;
      const cy = (obj.position.z / PD + 0.5) * H;
      c.fillStyle = hue;
      for (let i = 0; i < 36; i++) {
        const ang = (i / 36) * Math.PI * 2;
        const dx = Math.cos(ang);
        const dy = Math.sin(ang);
        let r = 6;
        const max = 46;
        for (; r < max; r += 2) {
          const px = cx + dx * r;
          const py = cy + dy * r;
          if (sheds.some(([bx, by, bw, bh]) => Math.abs(px - bx) < bw / 2 + 2 && Math.abs(py - by) < bh / 2 + 2)) break;
        }
        const lag = (((elapsed * 0.6 + k * 0.5 - i / 36) % 1) + 1) % 1;
        c.globalAlpha = 0.25 + 0.75 * Math.pow(1 - lag, 2);
        const hit = r < max;
        c.beginPath();
        c.arc(cx + dx * r, cy + dy * r, hit ? 2.6 : 1.5, 0, 7);
        c.fill();
      }
      c.globalAlpha = 1;
    });

    const ahead = stopsAhead.filter((k) => !k.gone);
    // The way it would take to where the mouse is, from its last stop. Looked for again as the vehicle moves on
    if (aim.on && aim.cell >= 0) {
      const { obj } = tugs[0];
      const last = ahead[ahead.length - 1];
      if (!aim.way || (!last && elapsed - aim.asked > 0.3)) {
        aim.asked = elapsed;
        aim.way = findWay(last ? [last.x, last.y] : [(obj.position.x / PW + 0.5) * W, (obj.position.z / PD + 0.5) * H], middle(aim.cell));
      }
      c.strokeStyle = "#7f9094";
      c.lineWidth = 2;
      c.setLineDash([3, 6]);
      c.beginPath();
      aim.way.forEach(([x, y]) => c.lineTo(x, y));
      c.stroke();
      c.setLineDash([]);
    }
    // The way ahead, from the vehicle to each stop in turn
    if (ahead.length) {
      const { obj } = tugs[0];
      c.strokeStyle = "#ff7a3c";
      c.lineWidth = 3.4;
      c.beginPath();
      c.moveTo((obj.position.x / PW + 0.5) * W, (obj.position.z / PD + 0.5) * H);
      if (lead.way && !lead.back) {
        let run = 0;
        lead.way.slice(1).forEach(([x, y], i) => {
          run += Math.hypot(x - lead.way![i][0], y - lead.way![i][1]);
          if (run > lead.gone) c.lineTo(x, y);
        });
      }
      c.stroke();
      ahead.forEach((k) => {
        const pulse = ((elapsed - k.born) * 0.9) % 1;
        const w = Math.round(4 + pulse * 14);
        c.globalAlpha = 1 - pulse;
        c.lineWidth = 2;
        c.strokeRect(Math.round(k.x) - w, Math.round(k.y) - w, w * 2, w * 2);
        c.globalAlpha = 1;
      });
    }
    map.tex.needsUpdate = true;
  };

  return {
    root,
    play,
    update(elapsed, f, _light, dt) {
      now = elapsed;
      play.since += dt;
      root.visible = f < 5;
      // Out of sight until then, apart from its outline: drawn once and left alone
      if (!root.visible || (f < 1.9 && last >= 0)) return;
      // Nothing to suggest while the visitor's own stops are still being made
      if (!calm && starter.due(dt, Math.abs(f - 3) < 0.04 && !stopsAhead.length)) play.act();
      drive(dt);
      const u = (elapsed * 0.026 + tugs[1].off) % 1;
      loop.getPointAt(u, tugs[1].obj.position);
      loop.getTangentAt(u, tan);
      tugs[1].obj.rotation.y = Math.atan2(tan.x, tan.z);
      aim.shown = ease(aim.shown, aim.on, dt, aim.on ? 10 : 18);
      spot.show(aim.shown);
      if (aim.cell >= 0) {
        const [x, y] = middle(aim.cell);
        spot.mesh.position.set(toX(x), TOP + 0.02, toZ(y));
      }
      stopsAhead.forEach((k) => {
        const off = k.gone ? clamp01((elapsed - k.gone - 0.25) / 0.3) : 0;
        k.pin.scale.setScalar(Math.max(0.001, 1.25 * popIn((elapsed - k.born) / 0.45) * (1 - off)));
      });
      while (stopsAhead.length && stopsAhead[0].gone && elapsed - stopsAhead[0].gone > 0.6) root.remove(stopsAhead.shift()!.pin);
      if (elapsed - last > 0.11 || elapsed < last) {
        last = elapsed;
        draw(elapsed, smoothstep(2.3, 2.95, f));
      }
      // The pencil goes over the lane by the near edge, and darts out for every new stop
      const near = 1 - smoothstep(0.03, 0.2, Math.abs(f - 3));
      const t = calm ? 0 : onSteps(elapsed, 12);
      const dart = smoothstep(0, 0.12, play.since) * (1 - smoothstep(0.55, 0.9, play.since));
      pencil.set(root.position.x + toX(34) + Math.sin(t * 2.3) * 0.16, TOP + 0.05, root.position.z + toZ(120) + Math.cos(t * 1.4) * 0.42);
      play.right.at.copy(pencil).lerp(newest, dart * 0.6);
      play.right.tool = 0.86;
      play.right.k = near;
      play.left.at.set(root.position.x - PW / 2 - 0.12, 0.3 + Math.max(0, Math.sin(t * 5)) * 0.14, root.position.z + PD / 2 - 0.2);
      play.left.k = near;
      play.left.open = 0.1;
    },
    dispose() {
      disposeTree(root);
      disposeTree(pinProto);
      map.tex.dispose();
      spot.dispose();
      mapMat.dispose();
      shadeMat.dispose();
    },
  };
}

// ── MCP: a field computer left running outside a cabin ───────────────────────────
/** What a visitor's AI might ask, and what this site would tell it. Lines are short, because the screen is seen small. */
const ANSWERS = [
  ["his work?", "JboxAI: AI", "agents that", "build apps"],
  ["agents?", "Many at once", "in sandboxes", "with memory"],
  ["leads teams?", "Yes. At Ymir", "since 2021"],
  ["vehicles?", "Yes. I built", "their map", "editor"],
  ["say hello?", "sauravchanda9", "@gmail.com"],
] as const;

function buildTerminal(scene: THREE.Scene, set: BlockSet, calm: boolean): Station {
  const root = new THREE.Group();
  root.position.set(stopX(STOP.mcp) + 1.55, 0, stopZ(STOP.mcp) - 0.35);
  scene.add(root);

  const desk = new THREE.Group();
  desk.rotation.y = -0.2;
  root.add(desk);
  const b = new Build(set);
  for (let i = 0; i < 8; i++) b.box([3.7, 0.09, 0.31], "wood", [0, 0.17, -1.1 + i * 0.33]);
  ([-1.5, 0, 1.5] as const).forEach((x) => b.box([0.16, 0.16, 2.6], "bark", [x, 0.06, 0.04]));
  // Cabinet
  b.box([1.9, 0.3, 1.1], "iron", [0, 0.36, -0.3]);
  b.box([2.4, 1.78, 1.1], "olive", [0, 1.4, -0.3]);
  b.box([1.7, 1.2, 0.5], "steel", [0, 1.36, -1.08]);
  ([-1, 1] as const).forEach((s) => {
    b.box([0.16, 1.9, 0.16], "steel", [s * 1.18, 1.4, 0.24]);
    b.box([0.26, 0.26, 0.26], "gear", [s * 1.18, 0.55, 0.24]);
    b.box([0.26, 0.26, 0.26], "gear", [s * 1.18, 2.28, 0.24]);
  });
  const hood = drift(set, 2.42, 1.12, 0.2, 7);
  hood.position.set(0, 2.28, -0.3);
  desk.add(hood);
  b.box([2.2, 0.12, 0.14], "steel", [0, 2.32, 0.24]);
  b.box([2.0, 1.4, 0.1], "iron", [0, 1.5, 0.27]);
  b.box([1.84, 1.24, 0.06], "dark", [0, 1.5, 0.31]);
  b.box([0.15, 0.13, 0.08], "orange", [0.84, 0.64, 0.29]);
  b.box([0.1, 0.08, 0.06], "mint", [0.62, 0.64, 0.28]);
  for (let i = 0; i < 6; i++) b.box([0.045, 0.14, 0.04], "dark", [-0.92 + i * 0.1, 0.64, 0.265]);
  b.prism(0.015, 0.03, 1.0, 6, "bark", [-0.95, 2.76, -0.6]);
  b.box([0.18, 0.14, 0.18], "gear", [-0.95, 2.32, -0.6]);
  b.rock([0.075, 0.075, 0.075], "beacon", [-0.95, 3.3, -0.6], 0, 0);
  // Keyboard, one block per key
  b.box([1.95, 0.14, 0.76], "steel", [-0.05, 0.31, 0.92], [0.1, 0, 0]);
  // Few and large, so the gaps between them still show
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 8; c++) {
      if (r === 2 && c > 1 && c < 6) continue;
      const s: Style = r === 0 && c === 0 ? "orange" : c === 7 && r === 1 ? "gold" : c === 0 || c === 7 ? "iron" : "cream";
      b.box([0.175, 0.1, 0.165], s, [-0.86 + c * 0.232, 0.425 - r * 0.023, 0.7 + r * 0.226], [0.1, 0, 0]);
    }
  }
  b.box([0.87, 0.1, 0.165], "cream", [-0.048, 0.379, 1.152], [0.1, 0, 0]);
  // Mug and storm lantern
  b.prism(0.11, 0.1, 0.24, 8, "orange", [1.45, 0.33, 0.9]);
  b.prism(0.085, 0.085, 0.02, 8, "dark", [1.45, 0.445, 0.9]);
  b.box([0.05, 0.13, 0.05], "orange", [1.585, 0.33, 0.9]);
  b.prism(0.13, 0.15, 0.07, 6, "iron", [-1.5, 0.25, 0.72]);
  b.prism(0.09, 0.11, 0.24, 6, "bulb", [-1.5, 0.4, 0.72]);
  b.prism(0.04, 0.15, 0.1, 6, "iron", [-1.5, 0.57, 0.72]);
  b.geo(new THREE.TorusGeometry(0.09, 0.012, 4, 8, Math.PI), "steel", [-1.5, 0.61, 0.72]);
  desk.add(b.build());

  const W = 288;
  const H = 194;
  const crt = screenCanvas(W, H);
  const scrMat = new THREE.MeshBasicMaterial({ map: crt.tex });
  softEdges(scrMat, "lit");
  const scrGeo = new THREE.PlaneGeometry(1.74, 1.172);
  const scr = new THREE.Mesh(scrGeo, scrMat);
  scr.position.set(0, 1.5, 0.342);
  desk.add(scr);

  const cb = new Build(set);
  buildCabin(cb, true);
  const cabin = cb.build();
  cabin.add(cabinSnow(set));
  cabin.position.set(3.1, groundHeight(stopX(STOP.mcp) + 4.6, stopZ(STOP.mcp) - 5.6) - 0.05, -5.4);
  cabin.rotation.y = -0.4;
  cabin.scale.setScalar(1.25);
  // Drawn in the background tones, so the terminal in front of it is what stands out
  cabin.userData.background = true;
  root.add(cabin);

  // Faceted puffs from the chimney
  const smokeMat = new THREE.MeshBasicMaterial({ color: 0x8fa3bb, transparent: true, opacity: 0.3, depthWrite: false });
  const smokeGeo = new THREE.IcosahedronGeometry(0.62, 0);
  const smoke = Array.from({ length: 8 }, () => {
    const m = new THREE.Mesh(smokeGeo, smokeMat);
    root.add(m);
    return m;
  });

  const lantern = new THREE.PointLight(0xffc684, 0, 5, 1.7);
  lantern.position.set(-1.3, 0.85, 1.3);
  const glow = new THREE.PointLight(0xffd27a, 0, 4.5, 1.8);
  glow.position.set(-0.35, 1.3, 1.4);
  const porch = new THREE.PointLight(0xffa64a, 0, 9, 1.6);
  porch.position.set(2.2, 1.5, -2.6);
  // Turned off when nobody is near, but never taken away: a material goes by the number of lights, and would be made anew
  root.add(lantern, glow, porch);

  // Short and large: the full command is behind the button beside the headline
  const lines = ["claude mcp", "add saurav"];
  const total = lines.reduce((n, l) => n + l.length, 0);
  let asked = -1;
  /** Letters on the screen so far, each of which can be heard. */
  let typed = 0;
  let greeted = false;
  const type = (n: number) => {
    if (n > typed) cue("key", { stop: STOP.mcp });
    typed = n;
  };
  const draw = (elapsed: number, since: number, s: number) => {
    const c = crt.ctx;
    c.fillStyle = "#1a1720";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#262430";
    c.fillRect(6, 6, W - 12, H - 12);
    const block = (x: number, y: number) => {
      if (Math.floor(elapsed * 1.8) % 2) return;
      c.fillStyle = "#df5a24";
      c.fillRect(x, y, 18, 28);
    };
    if (asked < 0) {
      let left = Math.floor(clamp01(since / 3.2) * total);
      type(left);
      if (since > 3.6 && !greeted) cue("done", { stop: STOP.mcp, loud: 0.8 });
      greeted = since > 3.6;
      drawText(c, "$", 14, 14, 36, "#ff7a3c", "code");
      lines.forEach((l, i) => {
        drawText(c, l.slice(0, Math.max(0, left)), 48, 14 + i * 40, 36, "#f7f1df", "code");
        left -= l.length;
      });
      if (since > 3.6) drawText(c, "Connected", 14, 101, 36, "#ffc94d", "code");
      if (since > 4.4) drawText(c, "9 tools", 48, 143, 36, "#ede9d5", "code");
      block(14, 148);
    } else if (s < PLUGGED) {
      drawText(c, "No signal", 48, 76, 34, "#6b6675", "code");
    } else {
      const [question, ...answer] = ANSWERS[asked];
      const letters = Math.min(question.length, Math.max(0, Math.floor((s - PLUGGED - 0.15) * 16)));
      const written = Math.min(answer.join("").length, Math.max(0, Math.floor((s - PLUGGED - 1.3) * 22)));
      type(letters + written);
      drawText(c, ">", 14, 14, 33, "#ff7a3c", "code");
      drawText(c, question.slice(0, Math.floor((s - PLUGGED - 0.15) * 16)), 40, 14, 33, "#ffc94d", "code");
      let left = Math.floor((s - PLUGGED - 1.3) * 22);
      let y = 58;
      answer.forEach((l) => {
        if (left > 0) drawText(c, l.slice(0, left), 14, y, 33, "#f7f1df", "code");
        left -= l.length;
        y += 38;
      });
      if (left > 0) block(14, y + 2);
    }
    crt.tex.needsUpdate = true;
  };

  // The socket the spider plugs into, on a post of its own beside the desk
  const socket = new THREE.Group();
  socket.position.set(-2.55, 0, 0.75);
  socket.rotation.y = -0.15;
  socket.add(
    new Build(set)
      .box([0.4, 0.12, 0.4], "boot", [0, 0.06, 0])
      .box([0.14, 0.8, 0.14], "steel", [0, 0.45, 0])
      .box([0.36, 0.52, 0.5], "olive", [0, 1.02, 0])
      .box([0.05, 0.3, 0.3], "dark", [-0.19, 1.02, 0])
      .box([0.1, 0.08, 0.1], "gear", [0, 1.32, 0])
      .build()
  );
  // Its cable, along the ground to the desk
  const wire = new Build(set);
  ([[[0.1, 0.8, 0], [0.4, 0.06, 0]], [[0.4, 0.06, 0], [1.1, 0.05, -0.2]], [[1.1, 0.05, -0.2], [1.6, 0.4, -0.6]]] as [V3, V3][]).forEach(([p, q]) => {
    const v = new THREE.Vector3(...q).sub(new THREE.Vector3(...p));
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize()));
    wire.box([0.055, v.length() + 0.04, 0.055], "dark", [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], [e.x, e.y, e.z]);
  });
  socket.add(wire.build());
  const lampOn = new Build(set).box([0.15, 0.13, 0.15], "mint", [0, 1.41, 0]).build();
  const lampOff = new Build(set).box([0.15, 0.13, 0.15], "beacon", [0, 1.41, 0]).build();
  socket.add(lampOn, lampOff);
  root.add(socket);

  // What it will be asked next, in a bubble over the screen. A click sends it down into the machine
  const bubble = wordSheet(1.3, 0.3, 0.205, "code", 0.08);
  desk.add(bubble.mesh);
  let pointed = false;
  let offered = 0;
  let sent = false;

  /** Seconds from pulling the plug to being connected again. */
  const PLUGGED = 0.85;
  const starter = selfStarter(9, 7.5);
  const play: Play = {
    hits: [hitBox(desk, [3.6, 0.8, 1.9], [0, 0.4, 0.5]), hitBox(desk, [2.7, 2.4, 1.2], [0, 1.3, -0.3]), hitBox(socket, [0.7, 1.5, 0.7], [0, 0.75, 0])],
    hint(at) {
      pointed = at !== null;
    },
    act() {
      if (play.since < PLUGGED) return;
      sent = offered > 0.3 && !calm;
      asked = (asked + 1) % ANSWERS.length;
      play.since = calm ? PLUGGED + 5 : 0;
      starter.reset();
    },
    since: 99,
    left: reach(),
    right: reach(),
    marker: new THREE.Vector3(stopX(STOP.mcp) + 1.45, 2.95, stopZ(STOP.mcp) + 0.6),
    tap: new THREE.Vector3(stopX(STOP.mcp) + 1.75, 1.11, stopZ(STOP.mcp) + 0.04),
  };
  const at = new THREE.Vector3();
  const along = new THREE.Vector3();

  let started = -1;
  let last = -1;
  /** Which question the bubble was last written after. None yet, not even the first. */
  let written = -2;
  return {
    root,
    play,
    update(elapsed, f, light, dt) {
      const close = f > 2.7;
      const was = play.since;
      play.since += dt;
      if (was < 0.14 && play.since >= 0.14) cue("unplug", { stop: STOP.mcp });
      if (was < 0.74 && play.since >= 0.74) cue("plug", { stop: STOP.mcp });
      const night = close ? light.aurora : 0;
      lantern.intensity = night * (5 + Math.sin(elapsed * 9) * 0.25 + Math.sin(elapsed * 23) * 0.15);
      glow.intensity = night * 2.2;
      porch.intensity = night * 14;
      if (!close && last >= 0) return;
      if (f > 3.55 && started < 0) started = elapsed;
      if (f < 3.1) {
        started = -1;
        asked = -1;
      }
      if (!calm && starter.due(dt, f > 3.96)) play.act();
      const s = play.since;
      const near = smoothstep(3.8, 3.97, f);
      const out = smoothstep(0, 0.28, s) * (1 - smoothstep(0.5, PLUGGED, s));
      const connected = near > 0.9 && (s >= PLUGGED || s > 90);
      const gone = sent ? smoothstep(0, 0.34, s) : 0;
      if (sent && gone >= 1) {
        sent = false;
        offered = 0;
      }
      offered = sent ? 1 : ease(offered, pointed && s > 1.6, dt, 9);
      // The next question is written while nobody sees it
      if (offered < 0.05 && !sent && written !== asked) {
        written = asked;
        bubble.write(ANSWERS[(asked + 1) % ANSWERS.length][0]);
      }
      bubble.show(offered * (1 - gone));
      bubble.mesh.position.set(0, 2.68 - 0.3 * gone * gone, 0.42);
      lampOn.visible = connected;
      lampOff.visible = !connected;
      socket.updateWorldMatrix(true, false);
      play.left.at.copy(socket.localToWorld(at.set(-0.62 - out * 0.42, 1.02 + out * 0.08, 0)));
      play.left.dir = along.set(1, -0.02, 0).applyQuaternion(socket.quaternion);
      play.left.k = near;
      play.left.open = 0.22;
      smoke.forEach((m, i) => {
        const t = (elapsed * 0.08 + i / smoke.length) % 1;
        m.position.set(3.75 + t * 1.2 + Math.sin(i * 2.1) * 0.12, cabin.position.y + 4.1 + t * 2.4, -5.9);
        m.scale.setScalar(lerp(0.14, 0.5, t) * (1 - smoothstep(0.7, 1, t)) + 0.001);
      });
      if (elapsed - last > 0.06 || elapsed < last) {
        last = elapsed;
        draw(elapsed, started < 0 ? 0 : elapsed - started, s);
      }
    },
    dispose() {
      disposeTree(root);
      smokeMat.dispose();
      bubble.dispose();
      crt.tex.dispose();
      scrMat.dispose();
    },
  };
}

export function buildStations(scene: THREE.Scene, set: BlockSet, calm: boolean): Stations {
  const start = buildYard(scene, set, calm);
  const table = buildFlowTable(scene, set, calm);
  const quay = buildQuay(scene, set, calm);
  const yard = buildMapYard(scene, set, calm);
  const terminal = buildTerminal(scene, set, calm);
  const line = buildSpecc(scene, set, calm);
  const clinic = buildClinic(scene, set, calm);
  const all = [table, quay, line, clinic, yard, terminal];
  /** The map and the cabin count from a road that had two stops less. */
  const AFTER = STOP.robots - 3;
  return {
    roots: [start.root, ...all.map((s) => s.root), quay.pods],
    plays: [start.play, ...all.map((s) => s.play)],
    setUpright(v) {
      start.setUpright(v);
      quay.setUpright(v);
    },
    update(elapsed, f, light, dt, hands) {
      start.update(elapsed, f, dt, hands);
      all.forEach((s) => s.update(elapsed, s === yard || s === terminal ? f - AFTER : f, light, dt, hands));
    },
    dispose() {
      start.dispose();
      all.forEach((s) => s.dispose());
    },
  };
}
