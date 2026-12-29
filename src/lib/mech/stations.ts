import * as THREE from "three";
import { BlockSet, Build, type Style } from "@/lib/world/blocks";
import { stopX, type Light } from "@/lib/world/journey";
import {
  clamp01,
  drawText,
  lerp,
  onSteps,
  popIn,
  screenCanvas,
  seeded,
  SIGN_FONT,
  smoothstep,
} from "@/lib/world/kit";
import { paintTexture } from "@/lib/mech/pixel-textures";
import { buildCabin, cloudParts, groundHeight, WATER_Y } from "@/lib/world/terrain";

/** The four project scenes, built from the low-poly kit in the spider's own colours. */

export interface Stations {
  roots: THREE.Object3D[];
  mapHitMesh: THREE.Mesh;
  addMapWaypoint: (u: number, v: number) => void;
  /** `f` is the journey position: 0 at the first stop, 4 at the last. */
  update: (elapsed: number, f: number, light: Light) => void;
  dispose: () => void;
}

type V3 = [number, number, number];
type Station = { root: THREE.Object3D; update: (elapsed: number, f: number, light: Light) => void; dispose: () => void };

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
function buildFlowTable(scene: THREE.Scene, set: BlockSet): Station {
  const root = new THREE.Group();
  root.position.set(stopX(1) + 1.75, 0, -0.35);
  root.rotation.y = -0.1;
  scene.add(root);

  const base = new Build(set, true);
  base.box([4.9, 0.22, 2.2], "olive", [0, 0.62, 0]);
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
  {
    const g = new THREE.Group();
    const b = new Build(set);
    b.box([0.98, 1.16, 0.08], "woodPale", [0, 0.66, -0.03], [-0.14, 0, 0]);
    b.box([0.82, 0.98, 0.03], "paper", [0, 0.64, 0.03], [-0.14, 0, 0]);
    b.box([0.34, 0.12, 0.08], "steel", [0, 1.19, -0.02], [-0.14, 0, 0]);
    b.box([1.02, 0.09, 0.24], "steel", [0, 0.05, 0.02]);
    b.box([0.08, 0.95, 0.08], "bark", [0, 0.45, -0.28], [0.3, 0, 0]);
    g.add(b.build());
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(0.82, 0.98),
      sign(44, 52, (c) => {
        drawText(c, "Brief", 4, 2, 18, INK);
        c.fillStyle = "#df5a24";
        c.fillRect(5, 19, 14, 3);
        c.fillStyle = "#857b5e";
        [33, 26, 30, 18].forEach((w, i) => c.fillRect(5, 26 + i * 6, w, 2.6));
      })
    );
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
    if (p > 0.12) drawText(c, "Bookings", 44, 17, 32, INK);
    ["#e0a92f", "#df5a24", "#24414b"].forEach((k, i) => {
      const q = clamp01((p - 0.25 - i * 0.1) / 0.18);
      const x = 44 + i * 54;
      c.strokeStyle = "#b9ae8d";
      c.lineWidth = 2;
      c.strokeRect(x + 1, 53, 47, 41);
      if (q > 0) {
        c.fillStyle = k;
        c.fillRect(x, 52 + Math.round(43 * (1 - q)), 49, Math.round(43 * q));
      }
      if (q >= 1) drawText(c, String([48, 12, 31][i]), x + 5, 55, 38, "#fffdf4");
    });
    for (let i = 0; i < 2; i++) {
      const q = clamp01((p - 0.5 - i * 0.14) / 0.2);
      const y = 101 + i * 18;
      c.fillStyle = "#e0d7bf";
      c.fillRect(44, y, Math.round(157 * Math.max(0.12, q)), 15);
      if (q < 1) continue;
      c.fillStyle = ["#df5a24", "#24414b"][i];
      c.fillRect(48, y + 4, 8, 8);
      c.fillStyle = "#857b5e";
      c.fillRect(62, y + 5, [66, 84][i], 5);
      c.fillStyle = Math.floor(t * 0.7) % 2 === i ? "#24414b" : "#c2b795";
      c.fillRect(176, y + 4, 20, 7);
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

  let last = -1;
  return {
    root,
    update(elapsed, f) {
      root.visible = f > -0.2 && f < 2.1;
      if (!root.visible) return;
      const p = smoothstep(0.42, 1.12, f) * 1.12;
      nodes.forEach((n) => n.obj.scale.setScalar(Math.max(0.0001, popIn((p - n.at) / 0.24))));
      pipes.forEach((k, i) => {
        const q = (p - k.at) / 0.16;
        k.segs.forEach((s) => (s.g.visible = q >= s.end));
        k.bead.visible = q > 1;
        k.along((elapsed * 0.4 + i * 0.23) % 1, k.bead.position);
      });
      if (elapsed - last > 0.09 || elapsed < last) {
        last = elapsed;
        drawApp(clamp01((p - 0.66) / 0.42), elapsed);
      }
    },
    dispose() {
      disposeTree(root);
      trash.forEach((t) => t.dispose());
    },
  };
}

// ── Cloud: sixteen containers on a quay. Clouds carry twelve of them off ────
function buildQuay(scene: THREE.Scene, set: BlockSet): Station {
  const root = new THREE.Group();
  root.position.set(stopX(2) + 1.6, 0, -0.5);
  scene.add(root);

  const q = new Build(set);
  q.box([7.6, 0.5, 4.3], "concrete", [0, -0.17, -0.55]);
  for (let i = 0; i < 6; i++) q.box([1.2, 0.06, 4.1], i % 2 ? "wood" : "woodPale", [-3.15 + i * 1.26, 0.1, -0.55]);
  q.box([7.64, 0.14, 0.2], "steel", [0, 0.12, -2.62]);
  for (let i = 0; i < 7; i++) q.prism(0.12, 0.14, 1.4, 7, "bark", [-3.5 + i * 1.16, -0.7, -2.8]);
  ([-3.3, 3.3] as const).forEach((x) => {
    q.prism(0.09, 0.13, 0.28, 8, "iron", [x, 0.26, -2.2]);
    q.prism(0.12, 0.18, 0.1, 8, "gear", [x, 0.43, -2.2]);
  });
  // The four that stay are the point of the stop, so only they are orange. Crates and a coil of rope
  q.box([0.5, 0.42, 0.5], "wood", [-3.2, 0.34, -1.35], [0, 0.2, 0]);
  q.box([0.38, 0.32, 0.38], "wood", [-3.15, 0.71, -1.35], [0, -0.1, 0]);
  q.box([0.46, 0.38, 0.4], "wood", [3.25, 0.32, 0.9], [0, 0.3, 0]);
  root.add(q.build());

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
  stack.position.set(0.35, 0.13, -0.55);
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
    update(elapsed, f, light) {
      root.visible = f > 0.9 && f < 3.1;
      boat.visible = f > 0.9 && f < 2.72;
      if (!root.visible) return;
      boat.position.set(stopX(2) + 9 - ((elapsed * 0.22) % 26), WATER_Y + 0.2 + Math.sin(elapsed * 1.1) * 0.03, -13.5);
      boat.rotation.set(0, Math.PI, Math.sin(elapsed * 0.9) * 0.015);
      cloudMat.color.setHex(0xffffff).lerp(light.horizon, 0.14);
      // Lifting starts as the quay comes into view and carries on while you read
      const p = smoothstep(1.72, 2.62, f) * 1.55;
      const beat = onSteps(elapsed);
      lifts.forEach((l) => {
        const t = Math.max(0, p - l.order * 0.13);
        const up = Math.pow(t, 1.7) * 7.2;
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
      [stay, ...go, ...cloudProto].forEach(disposeTree);
      ropeGeo.dispose();
      cloudMat.dispose();
      trash.forEach((t) => t.dispose());
    },
  };
}

// ── ATI Motors: a live site map the mech can be steered across ───────────────
function buildMapYard(scene: THREE.Scene, set: BlockSet) {
  const W = 288;
  const H = 200;
  const PW = 5.3;
  const PD = 3.68;
  const root = new THREE.Group();
  root.position.set(stopX(3) + 0.95, 0, -0.15);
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
      b.prism(0.1, 0.07, 0.17, 6, "lamp", [x, 0.79, z]);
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
  const shadeMat = new THREE.ShadowMaterial({ opacity: 0.4, color: 0x0d0d08 });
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
  const clicks: { x: number; y: number; born: number; pin: THREE.Group }[] = [];
  let now = 0;
  let last = -1;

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

    if (clicks.length) {
      c.fillStyle = "#ff7a3c";
      for (let i = 1; i < clicks.length; i++) {
        const a = clicks[i - 1];
        const d = clicks[i];
        const m = Math.ceil(Math.hypot(d.x - a.x, d.y - a.y) / 4);
        for (let k = 0; k <= m; k++) c.fillRect(Math.round(lerp(a.x, d.x, k / m)) - 1, Math.round(lerp(a.y, d.y, k / m)) - 1, 2, 2);
      }
      const w = clicks[clicks.length - 1];
      const pulse = ((elapsed - w.born) * 0.9) % 1;
      const r = Math.round(4 + pulse * 14);
      c.globalAlpha = 1 - pulse;
      c.strokeStyle = "#ff7a3c";
      c.lineWidth = 2;
      c.strokeRect(Math.round(w.x) - r, Math.round(w.y) - r, r * 2, r * 2);
      c.globalAlpha = 1;
    }
    map.tex.needsUpdate = true;
  };

  return {
    root,
    mapHitMesh,
    addWaypoint(u: number, v: number) {
      const x = Math.max(10, Math.min(W - 10, u * W));
      const y = Math.max(10, Math.min(H - 10, (1 - v) * H));
      const pin = pinProto.clone();
      pin.position.set(toX(x), TOP, toZ(y));
      root.add(pin);
      clicks.push({ x, y, born: now, pin });
      if (clicks.length > 5) root.remove(clicks.shift()!.pin);
    },
    update(elapsed: number, f: number) {
      now = elapsed;
      root.visible = f > 1.9 && f < 4;
      if (!root.visible) return;
      tugs.forEach(({ obj, off }) => {
        const u = (elapsed * 0.026 + off) % 1;
        loop.getPointAt(u, obj.position);
        loop.getTangentAt(u, tan);
        obj.rotation.y = Math.atan2(tan.x, tan.z);
      });
      clicks.forEach((k) => k.pin.scale.setScalar(Math.max(0.001, popIn((elapsed - k.born) / 0.45))));
      if (elapsed - last > 0.11 || elapsed < last) {
        last = elapsed;
        draw(elapsed, smoothstep(2.3, 2.95, f));
      }
    },
    dispose() {
      disposeTree(root);
      disposeTree(pinProto);
      map.tex.dispose();
      mapMat.dispose();
      shadeMat.dispose();
    },
  };
}

// ── MCP: a field computer left running in the snow ───────────────────────────
function buildTerminal(scene: THREE.Scene, set: BlockSet): Station {
  const root = new THREE.Group();
  root.position.set(stopX(4) + 1.55, 0, -0.35);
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
  b.box([2.2, 0.12, 0.14], "steel", [0, 2.32, 0.24]);
  b.box([2.0, 1.4, 0.1], "iron", [0, 1.5, 0.27]);
  b.box([1.84, 1.24, 0.06], "dark", [0, 1.5, 0.31]);
  b.box([0.15, 0.13, 0.08], "orange", [0.84, 0.64, 0.29]);
  b.box([0.1, 0.08, 0.06], "mint", [0.62, 0.64, 0.28]);
  for (let i = 0; i < 6; i++) b.box([0.045, 0.14, 0.04], "dark", [-0.92 + i * 0.1, 0.64, 0.265]);
  b.prism(0.015, 0.03, 1.0, 6, "bark", [-0.95, 2.76, -0.6]);
  b.box([0.18, 0.14, 0.18], "gear", [-0.95, 2.32, -0.6]);
  b.rock([0.075, 0.075, 0.075], "beacon", [-0.95, 3.3, -0.6], 0, 0);
  b.rock([1.16, 0.2, 0.52], "snow", [0.04, 2.34, -0.42], 2, 0.08, 2);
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
  b.prism(0.09, 0.11, 0.24, 6, "lamp", [-1.5, 0.4, 0.72]);
  b.prism(0.04, 0.15, 0.1, 6, "iron", [-1.5, 0.57, 0.72]);
  b.geo(new THREE.TorusGeometry(0.09, 0.012, 4, 8, Math.PI), "steel", [-1.5, 0.61, 0.72]);
  desk.add(b.build());

  const W = 288;
  const H = 194;
  const crt = screenCanvas(W, H);
  const scrMat = new THREE.MeshBasicMaterial({ map: crt.tex });
  const scrGeo = new THREE.PlaneGeometry(1.74, 1.172);
  const scr = new THREE.Mesh(scrGeo, scrMat);
  scr.position.set(0, 1.5, 0.342);
  desk.add(scr);

  const cb = new Build(set);
  buildCabin(cb, true);
  const cabin = cb.build();
  cabin.position.set(3.1, groundHeight(stopX(4) + 4.6, -5.6) - 0.05, -5.4);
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
  root.add(lantern, glow, porch);

  // Slow snowfall around the last stop
  const N = 420;
  const flakes = new Float32Array(N * 3);
  const rnd = seeded(31);
  for (let i = 0; i < N; i++) {
    flakes[i * 3] = stopX(4) - 9 + rnd() * 18;
    flakes[i * 3 + 1] = rnd() * 7;
    flakes[i * 3 + 2] = -7 + rnd() * 13;
  }
  const fall = new THREE.BufferGeometry();
  fall.setAttribute("position", new THREE.BufferAttribute(flakes, 3));
  const flake = screenCanvas(16, 16, 2);
  flake.ctx.fillStyle = "#fff";
  flake.ctx.beginPath();
  flake.ctx.arc(8, 8, 7, 0, 7);
  flake.ctx.fill();
  const fallMat = new THREE.PointsMaterial({ map: flake.tex, color: 0xf2f7ff, size: 0.06, transparent: true, depthWrite: false, opacity: 0 });
  const snow = new THREE.Points(fall, fallMat);
  snow.frustumCulled = false;
  scene.add(snow);

  // Short and large: the full command is behind the button beside the headline
  const lines = ["claude mcp", "add saurav"];
  const total = lines.reduce((s, l) => s + l.length, 0);
  const draw = (elapsed: number, since: number) => {
    const c = crt.ctx;
    c.fillStyle = "#1a1720";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#262430";
    c.fillRect(6, 6, W - 12, H - 12);
    let left = Math.floor(clamp01(since / 3.2) * total);
    drawText(c, "$", 14, 14, 36, "#ff7a3c", "code");
    lines.forEach((l, i) => {
      drawText(c, l.slice(0, Math.max(0, left)), 48, 14 + i * 40, 36, "#f7f1df", "code");
      left -= l.length;
    });
    if (since > 3.6) drawText(c, "Connected", 14, 101, 36, "#ffc94d", "code");
    if (since > 4.4) drawText(c, "9 tools", 48, 143, 36, "#ede9d5", "code");
    if (Math.floor(elapsed * 1.8) % 2 === 0) {
      c.fillStyle = "#df5a24";
      c.fillRect(14, 148, 20, 30);
    }
    crt.tex.needsUpdate = true;
  };

  let started = -1;
  let last = -1;
  return {
    root,
    update(elapsed, f, light) {
      root.visible = f > 2.7;
      const night = light.aurora;
      snow.visible = light.flurries > 0.05;
      fallMat.opacity = light.flurries * 0.85;
      lantern.intensity = night * (5 + Math.sin(elapsed * 9) * 0.25 + Math.sin(elapsed * 23) * 0.15);
      glow.intensity = night * 2.2;
      porch.intensity = night * 14;
      if (!root.visible) return;
      if (f > 3.55 && started < 0) started = elapsed;
      if (f < 3.1) started = -1;
      if (snow.visible) {
        const p = fall.attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < N; i++) {
          let y = p.getY(i) - 0.006 - (i % 5) * 0.0011;
          if (y < 0) y = 7;
          p.setY(i, y);
          p.setX(i, p.getX(i) + Math.sin(elapsed * 0.6 + i) * 0.0013);
        }
        p.needsUpdate = true;
      }
      smoke.forEach((m, i) => {
        const t = (elapsed * 0.08 + i / smoke.length) % 1;
        m.position.set(3.75 + t * 1.2 + Math.sin(i * 2.1) * 0.12, cabin.position.y + 4.1 + t * 2.4, -5.9);
        m.scale.setScalar(lerp(0.14, 0.5, t) * (1 - smoothstep(0.7, 1, t)) + 0.001);
      });
      if (elapsed - last > 0.06 || elapsed < last) {
        last = elapsed;
        draw(elapsed, started < 0 ? 0 : elapsed - started);
      }
    },
    dispose() {
      disposeTree(root);
      smokeMat.dispose();
      crt.tex.dispose();
      scrMat.dispose();
      flake.tex.dispose();
      fall.dispose();
      fallMat.dispose();
    },
  };
}

export function buildStations(scene: THREE.Scene, set: BlockSet): Stations {
  const yard = buildMapYard(scene, set);
  const all = [buildFlowTable(scene, set), buildQuay(scene, set), yard, buildTerminal(scene, set)];
  return {
    roots: all.map((s) => s.root),
    mapHitMesh: yard.mapHitMesh,
    addMapWaypoint: yard.addWaypoint,
    update: (elapsed, f, light) => all.forEach((s) => s.update(elapsed, f, light)),
    dispose: () => all.forEach((s) => s.dispose()),
  };
}
