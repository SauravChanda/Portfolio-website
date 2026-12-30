import * as THREE from "three";
import { makeAgent } from "@/lib/mech/agents";
import type { Station } from "@/lib/mech/stations";
import { cue, going } from "@/lib/sound/cues";
import { BlockSet, Build, type Style } from "@/lib/world/blocks";
import { drift } from "@/lib/world/drifts";
import { STOP, stopX, stopZ } from "@/lib/world/journey";
import { clamp01, drawText, ease, lerp, onSteps, popIn, screenCanvas, smoothstep } from "@/lib/world/kit";
import { groundRing } from "@/lib/world/marks";
import { hitBox, reach, selfStarter, type Play } from "@/lib/world/play";
import { groundHeight } from "@/lib/world/terrain";

/**
 * Dr.Dropin: a small clinic by the lake. The spider rings, a slot on the board is taken, and a patient drops in, by
 * parachute. In the window the doctor sees them.
 */
const INK = "#16262d";
const DOOR = { x: 0.35, z: -0.42 };
/** Where they come down if nobody has pointed anywhere. */
const PAD = { x: -0.55, z: 1.45, r: 0.78 };
const FROM = 7.2;
/** Seconds: in the air, on foot, and with the doctor. */
const FALL = 2.3;
const WALK = 1.35;
const VISIT = 3.2;
const SLOTS = 9;

export function buildClinic(scene: THREE.Scene, set: BlockSet, calm: boolean): Station {
  const root = new THREE.Group();
  root.position.set(stopX(STOP.clinic) + 1.45, 0, stopZ(STOP.clinic) - 0.75);
  scene.add(root);
  const trash: { dispose: () => void }[] = [];

  // ── The house ──
  const b = new Build(set, true);
  const [HX, HZ, W, H, D] = [1.35, -1.5, 3.5, 1.75, 2.1];
  const front = HZ + D / 2;
  b.box([W + 0.3, 0.2, D + 0.3], "concrete", [HX, 0.08, HZ]);
  b.box([W, H, D], "cream", [HX, 0.18 + H / 2, HZ], [0, 0, 0], true);
  b.box([W + 0.06, 0.3, D + 0.06], "teal", [HX, 0.36, HZ], [0, 0, 0], true);
  b.box([W + 0.5, 0.16, D + 0.5], "orange", [HX, 0.18 + H + 0.06, HZ], [0, 0, 0], true);
  b.box([W + 0.3, 0.12, D + 0.3], "cream", [HX, 0.18 + H + 0.19, HZ], [0, 0, 0], true);
  // A frame for the door, and a little roof over it
  b.box([0.98, 1.5, 0.08], "teal", [DOOR.x, 0.92, front + 0.01], [0, 0, 0], true);
  b.box([0.78, 1.32, 0.06], "dark", [DOOR.x, 0.86, front + 0.035], [0, 0, 0], true);
  b.box([1.3, 0.09, 0.62], "gold", [DOOR.x, 1.76, front + 0.3], [0.12, 0, 0], true);
  b.box([1.1, 0.1, 0.6], "concrete", [DOOR.x, 0.05, front + 0.34]);
  // A lantern on either side of it
  ([-0.68, 0.68] as const).forEach((o) => {
    b.box([0.06, 0.06, 0.2], "iron", [DOOR.x + o, 1.52, front + 0.09]);
    b.prism(0.04, 0.12, 0.08, 6, "iron", [DOOR.x + o, 1.47, front + 0.18]);
    b.prism(0.08, 0.07, 0.17, 6, "window", [DOOR.x + o, 1.35, front + 0.18]);
    b.box([0.12, 0.04, 0.12], "iron", [DOOR.x + o, 1.25, front + 0.18]);
  });
  // A frame for the screen
  b.box([1.62, 1.06, 0.1], "teal", [2.12, 1.14, front + 0.01], [0, 0, 0], true);
  // The sign on the roof
  const plus = (x: number, y: number, z: number, s: number, style: Style, deep = 0.08) => {
    b.box([s, s * 0.34, deep], style, [x, y, z], [0, 0, 0], true);
    b.box([s * 0.34, s, deep], style, [x, y, z], [0, 0, 0], true);
  };
  b.box([0.1, 0.5, 0.1], "iron", [DOOR.x, 2.3, HZ + 0.7]);
  b.box([1.02, 1.02, 0.14], "teal", [DOOR.x, 3.0, HZ + 0.7], [0, 0, 0], true);
  plus(DOOR.x, 3.0, HZ + 0.78, 0.66, "bulb");
  // A bench to wait on, and a tub with something green
  b.box([1.15, 0.09, 0.38], "wood", [2.5, 0.42, 0.62]);
  b.box([1.15, 0.3, 0.07], "wood", [2.5, 0.72, 0.44], [-0.14, 0, 0]);
  ([-0.45, 0.45] as const).forEach((x) => b.box([0.09, 0.4, 0.34], "iron", [2.5 + x, 0.2, 0.62]));
  b.box([0.42, 0.34, 0.42], "leather", [3.5, 0.2, -0.1]);
  // Where to come down
  const pad = new Build(set);
  pad.prism(PAD.r + 0.1, PAD.r + 0.16, 0.07, 14, "iron", [PAD.x, 0.05, PAD.z]);
  pad.prism(PAD.r, PAD.r, 0.05, 14, "orange", [PAD.x, 0.075, PAD.z]);
  pad.prism(PAD.r - 0.16, PAD.r - 0.16, 0.05, 14, "cream", [PAD.x, 0.085, PAD.z]);
  pad.box([0.66, 0.05, 0.22], "teal", [PAD.x, 0.095, PAD.z], [0, 0, 0], true);
  pad.box([0.22, 0.05, 0.66], "teal", [PAD.x, 0.095, PAD.z], [0, 0, 0], true);
  // The bell, on a post by the spider
  const BELL = { x: -3.05, z: 0.95 };
  b.box([0.34, 0.12, 0.34], "boot", [BELL.x, 0.06, BELL.z]);
  b.box([0.12, 1.75, 0.12], "steel", [BELL.x, 0.95, BELL.z]);
  b.box([0.56, 0.1, 0.12], "steel", [BELL.x - 0.2, 1.8, BELL.z]);
  // And the board the day is on
  const BOARD = { x: -1.5, z: -0.75 };
  ([-0.5, 0.5] as const).forEach((x) => b.box([0.1, 1.9, 0.1], "iron", [BOARD.x + x, 0.95, BOARD.z]));
  b.box([1.36, 1.24, 0.12], "teal", [BOARD.x, 1.36, BOARD.z], [0, 0, 0], true);
  root.add(b.build());
  const ground = pad.build();
  ground.children.forEach((m) => ((m as THREE.Mesh).material = set.swept));
  root.add(ground);
  // In winter
  const lie = (w: number, d: number, h: number, x: number, y: number, z: number, seed: number) => {
    const m = drift(set, w, d, h, seed);
    m.position.set(x, y, z);
    root.add(m);
    return m;
  };
  lie(W + 0.34, D + 0.34, 0.2, HX, 0.18 + H + 0.24, HZ, 3);
  lie(1.04, 0.16, 0.13, DOOR.x, 3.5, HZ + 0.7, 5);
  lie(1.24, 0.56, 0.09, DOOR.x, 1.8, front + 0.3, 6).rotation.x = 0.12;
  lie(1.38, 0.14, 0.1, BOARD.x, 1.97, BOARD.z, 8);
  lie(1.1, 0.34, 0.08, 2.5, 0.46, 0.62, 9);
  const bush = new Build(set).rock([0.32, 0.36, 0.32], "olive", [3.5, 0.6, -0.1], 1, 0.25, 4).build();
  root.add(bush);

  const door = new Build(set)
    .box([0.72, 1.26, 0.05], "leather", [0.36, 0, 0], [0, 0, 0], true)
    .box([0.44, 0.4, 0.03], "window", [0.36, 0.3, 0.03], [0, 0, 0], true)
    .box([0.06, 0.16, 0.05], "gold", [0.62, -0.1, 0.05], [0, 0, 0], true)
    .build();
  door.position.set(DOOR.x - 0.36, 0.86, front + 0.08);
  root.add(door);

  const bell = new THREE.Group();
  bell.position.set(BELL.x - 0.4, 1.74, BELL.z);
  bell.add(new Build(set).prism(0.07, 0.17, 0.24, 8, "gold", [0, -0.14, 0]).prism(0.19, 0.19, 0.04, 8, "gold", [0, -0.27, 0]).box([0.06, 0.08, 0.06], "iron", [0, -0.32, 0]).build());
  root.add(bell);
  const cord = new Build(set).box([0.03, 0.46, 0.03], "rope", [0, -0.23, 0]).box([0.1, 0.12, 0.1], "orange", [0, -0.5, 0]).build();
  root.add(cord);

  // ── The board: nine slots, and how many have been taken ──
  const board = screenCanvas(66, 60);
  const boardMat = new THREE.MeshStandardMaterial({ map: board.tex, roughness: 0.85, emissive: 0xffffff, emissiveMap: board.tex, emissiveIntensity: 0.18 });
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.12), boardMat);
  boardFace.position.set(BOARD.x, 1.36, BOARD.z + 0.07);
  root.add(boardFace);
  let taken = 3;
  let fresh = -1;
  const writeBoard = () => {
    const c = board.ctx;
    c.fillStyle = "#f4efe0";
    c.fillRect(0, 0, 66, 60);
    drawText(c, "Today", 5, 1.5, 15, INK);
    for (let i = 0; i < SLOTS; i++) {
      const [x, y] = [5 + (i % 3) * 19.4, 20.5 + Math.floor(i / 3) * 12.6];
      c.fillStyle = i === fresh ? "#df5a24" : i < taken ? "#e0a92f" : "#cfc7ad";
      c.fillRect(x, y, 17, 10);
      c.fillStyle = i < taken || i === fresh ? "#fffbe9" : "#a89f86";
      if (i < taken || i === fresh) {
        c.fillRect(x + 4, y + 5, 3, 2.4);
        c.fillRect(x + 6, y + 6.4, 2.6, 2);
        c.fillRect(x + 8, y + 3.6, 2.4, 3.4);
        c.fillRect(x + 10, y + 2.2, 2.4, 2.8);
      } else c.fillRect(x + 4, y + 4.2, 9, 1.8);
    }
    board.tex.needsUpdate = true;
  };
  writeBoard();

  // ── The doctor, on a screen ──
  const video = screenCanvas(74, 46);
  const videoMat = new THREE.MeshBasicMaterial({ map: video.tex });
  const videoFace = new THREE.Mesh(new THREE.PlaneGeometry(1.48, 0.92), videoMat);
  videoFace.position.set(2.12, 1.14, front + 0.07);
  root.add(videoFace);
  trash.push(board.tex, boardMat, video.tex, videoMat);
  let shot = "";
  const film = (elapsed: number, busy: boolean) => {
    const t = Math.floor(elapsed * 5);
    const says = busy && t % 4 !== 1;
    const blinks = t % 19 === 0;
    const nods = busy && t % 6 < 2;
    const now = `${busy} ${says} ${blinks} ${nods}`;
    if (now === shot) return;
    shot = now;
    const c = video.ctx;
    const r = (x: number, y: number, w: number, h: number, s: string) => {
      c.fillStyle = s;
      c.fillRect(x, y, w, h);
    };
    r(0, 0, 74, 46, busy ? "#2f7f86" : "#24505c");
    r(46, 5, 22, 15, busy ? "#3f97a0" : "#2d606d");
    r(50, 9, 14, 2, "#9fd6d0");
    r(50, 13, 9, 2, "#9fd6d0");
    const y = nods ? 1 : 0;
    // Hair, face, glasses, a white coat and a stethoscope
    r(16, 7 + y, 22, 22, "#4a2a1e");
    r(14, 13 + y, 4, 12, "#4a2a1e");
    r(36, 13 + y, 4, 12, "#4a2a1e");
    r(19, 12 + y, 16, 17, "#d99a6c");
    r(19, 10 + y, 16, 4, "#4a2a1e");
    if (blinks) {
      r(22, 20 + y, 3, 1, "#2a1710");
      r(29, 20 + y, 3, 1, "#2a1710");
    } else {
      r(22, 18 + y, 3, 3, "#2a1710");
      r(29, 18 + y, 3, 3, "#2a1710");
    }
    if (says) r(25, 24 + y, 4, 3, "#8a3b2a");
    else r(24, 25 + y, 6, 1, "#8a3b2a");
    r(24, 29, 6, 4, "#c58558");
    r(10, 33, 34, 13, "#fffbe9");
    r(24, 33, 6, 6, "#8fc0b8");
    r(20, 33, 2, 9, "#33454c");
    r(32, 33, 2, 7, "#33454c");
    r(19, 41, 4, 3, "#33454c");
    r(1.5, 1.5, 3, 3, busy ? "#ff7a3c" : "#5b7680");
    video.tex.needsUpdate = true;
  };

  // ── Patients: the small ones, with a bandage, each under a canopy ──
  const patients = Array.from({ length: 3 }, (_, i) => {
    const agent = makeAgent(set, i * 1.7);
    agent.root.scale.setScalar(1.15);
    agent.root.add(new Build(set).box([0.33, 0.08, 0.25], "paper", [0, 0.4, -0.02], [0, 0, i % 2 ? 0.16 : -0.16], true).box([0.1, 0.1, 0.03], "paper", [i % 2 ? 0.12 : -0.12, 0.29, 0.16], [0, 0, 0.6], true).build());
    const chute = new THREE.Group();
    const c = new Build(set);
    const colours: Style[] = [["orange", "cream"], ["teal", "cream"], ["gold", "cream"]][i] as Style[];
    for (let k = 0; k < 8; k++) {
      const part = () => new THREE.SphereGeometry(0.86, 2, 4, (k * Math.PI) / 4, Math.PI / 4, 0, Math.PI * 0.44);
      c.geo(part(), colours[k % 2], [0, 0.75, 0], [0, 0, 0], [1, 0.82, 1]);
      // And from underneath
      c.geo(part(), "leather", [0, 0.74, 0], [0, 0, 0], [-0.97, 0.79, 0.97]);
    }
    for (let k = 0; k < 4; k++) {
      const a = (k * Math.PI) / 2 + 0.4;
      const long = 1.12;
      const [x, z] = [Math.cos(a) * 0.4, Math.sin(a) * 0.4];
      const way = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(x, 0.52, z).normalize()));
      c.box([0.022, long, 0.022], "rope", [x * 0.95, 0.42, z * 0.95], [way.x, way.y, way.z], true);
    }
    chute.add(c.build());
    chute.position.y = 0.45;
    const g = new THREE.Group();
    g.add(agent.root, chute);
    g.visible = false;
    root.add(g);
    return { g, agent, chute, t: -1, x: PAD.x, z: PAD.z, landed: false, slot: -1 };
  });
  // One who is waiting already
  const early = makeAgent(set, 4.2);
  early.root.scale.setScalar(1.05);
  early.root.position.set(2.72, 0.47, 0.66);
  early.root.rotation.y = -0.35;
  early.root.add(new Build(set).box([0.33, 0.08, 0.25], "paper", [0, 0.4, -0.02], [0, 0, 0.14], true).build());
  root.add(early.root);

  const ring = groundRing(scene);
  const aim = new THREE.Vector3();
  let pointed = false;
  let offered = 0;
  const yard = (at: THREE.Vector3) => {
    // On open ground in front of the clinic, wherever that was clicked
    const x = Math.min(2.0, Math.max(-1.7, at.x - root.position.x));
    const z = Math.min(2.5, Math.max(0.95, at.z - root.position.z));
    return [x, z] as const;
  };

  const starter = selfStarter(8.5, 1.6);
  const play: Play = {
    hits: [
      hitBox(root, [W + 0.4, 2.2, D], [HX, 1.1, HZ]), hitBox(root, [1.4, 1.9, 0.3], [BOARD.x, 1.0, BOARD.z]),
      hitBox(root, [5.2, 0.06, 2.4], [0.4, 0.03, 1.4]), hitBox(root, [1.2, 1.3, 0.5], [DOOR.x, 2.9, HZ + 0.7]),
    ],
    hint(at) {
      pointed = at !== null;
      if (at) aim.copy(at);
    },
    act(at) {
      const free = patients.find((p) => p.t < 0);
      if (play.since < 0.9 || !free) return;
      play.since = 0;
      starter.reset();
      [free.x, free.z] = at ? yard(at) : [PAD.x, PAD.z];
      free.t = calm ? FALL + WALK : 0;
      free.landed = false;
      if (taken >= SLOTS) taken = 0;
      free.slot = fresh = taken;
      writeBoard();
      cue("bell", { stop: STOP.clinic });
    },
    since: 99,
    left: reach(),
    right: reach(),
    marker: new THREE.Vector3(stopX(STOP.clinic) + 0.9, 3.4, stopZ(STOP.clinic) + 0.7),
    tap: new THREE.Vector3(stopX(STOP.clinic) + 0.9, 0.1, stopZ(STOP.clinic) + 0.7),
  };

  const at = new THREE.Vector3();
  let seeing = 0;
  return {
    root,
    play,
    update(elapsed, f, _light, dt) {
      root.visible = f > 2.4 && f < 5.3;
      play.since += dt;
      if (!root.visible) {
        going.visit = false;
        ring.draw({ x: 0, z: 0, r: 1, shown: 0 });
        return;
      }
      const s = play.since;
      if (!calm && starter.due(dt, Math.abs(f - STOP.clinic) < 0.04)) play.act();

      // The cord goes down, and the bell swings
      const pull = smoothstep(0, 0.12, s) * (1 - smoothstep(0.2, 0.42, s));
      cord.position.set(BELL.x - 0.4, 1.42 - pull * 0.16, BELL.z);
      bell.rotation.z = calm ? 0 : Math.sin(s * 15) * 0.42 * Math.exp(-s * 2.2);

      seeing = Math.max(0, seeing - dt);
      going.visit = seeing > 0.3;
      let opens = 0;
      patients.forEach((p) => {
        if (p.t < 0) return;
        p.t += dt;
        const t = p.t;
        const u = clamp01(t / FALL);
        const walk = clamp01((t - FALL - 0.35) / WALK);
        // Quick at first, and then slowly down under the canopy
        const y = FROM * Math.pow(1 - u, 1.25);
        const sway = Math.sin(t * 2.6 + p.x) * 0.34 * (1 - u);
        if (u >= 1 && !p.landed) {
          p.landed = true;
          cue("patter", { stop: STOP.clinic });
        }
        const step = smoothstep(0, 1, walk);
        const [x, z] = [lerp(p.x, DOOR.x, step), lerp(p.z, DOOR.z, step)];
        const floor = groundHeight(root.position.x + x, root.position.z + z) - root.position.y;
        const onPad = Math.hypot(x - PAD.x, z - PAD.z) < PAD.r ? 0.1 : 0;
        const hop = walk > 0 && walk < 1 ? Math.abs(Math.sin(walk * Math.PI * 5)) * 0.09 : 0;
        p.g.visible = walk < 1 && t > 0.02;
        p.g.position.set(x + sway, (u < 1 ? y : 0) + Math.max(0, floor) + onPad + hop, z);
        p.g.rotation.set(0, walk > 0 ? Math.atan2(DOOR.x - p.x, DOOR.z - p.z) : 0.2, sway * 0.35);
        p.agent.move(elapsed, walk > 0 ? 1 : 0, u < 1 ? 0.6 : 0);
        p.g.scale.setScalar(walk > 0.86 ? 1 - (walk - 0.86) * 2.2 : 1);
        // The canopy opens at the top, and sinks to one side at the bottom
        const open = popIn(clamp01(t / 0.4)) * (1 - smoothstep(FALL, FALL + 0.34, t));
        p.chute.visible = open > 0.02;
        p.chute.scale.set(Math.max(0.01, open), Math.max(0.01, open * (1 - smoothstep(FALL - 0.02, FALL + 0.2, t) * 0.75)), Math.max(0.01, open));
        p.chute.rotation.z = smoothstep(FALL, FALL + 0.3, t) * 0.7;
        opens = Math.max(opens, smoothstep(0.45, 0.7, walk) * (1 - smoothstep(FALL + 0.35 + WALK + 0.15, FALL + 0.35 + WALK + 0.5, t)));
        if (t - dt < FALL + 0.35 + WALK && t >= FALL + 0.35 + WALK) {
          seeing = VISIT;
          if (fresh === p.slot) fresh = -1;
          taken = Math.max(taken, p.slot + 1);
          writeBoard();
        }
        if (t > FALL + 0.35 + WALK + VISIT * 0.7) {
          p.t = -1;
          cue("done", { stop: STOP.clinic, loud: 0.7 });
        }
      });
      door.rotation.y = -1.35 * opens;
      film(calm ? 0 : elapsed, seeing > 0);
      early.move(calm ? 1 : elapsed, 0, 0.12);
      early.root.position.y = 0.47 + (calm ? 0 : Math.max(0, Math.sin(onSteps(elapsed, 10) * 2.1)) * 0.015);

      // A ring where the next one would come down
      offered = ease(offered, pointed && s > 0.9, dt, 9);
      if (pointed) {
        const [x, z] = yard(aim);
        ring.draw({ x: root.position.x + x, z: root.position.z + z, r: 0.62, shown: offered, ripple: clamp01(s / 0.6) });
      } else ring.draw({ x: root.position.x + PAD.x, z: root.position.z + PAD.z, r: 0.62, shown: offered });

      const near = 1 - smoothstep(0.03, 0.2, Math.abs(f - STOP.clinic));
      root.updateWorldMatrix(true, false);
      play.right.at.copy(root.localToWorld(at.copy(cord.position).add({ x: 0, y: -0.5, z: 0 } as THREE.Vector3)));
      play.right.k = near;
      play.right.open = pull > 0.02 ? 0.04 : 0.22;
    },
    dispose() {
      root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      trash.forEach((t) => t.dispose());
      ring.dispose();
    },
  };
}
