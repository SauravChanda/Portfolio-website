import { cue } from "@/lib/sound/cues";
import * as THREE from "three";
import { BlockSet, Build, type Style } from "@/lib/world/blocks";
import { STOPS, stopX, stopZ } from "@/lib/world/journey";
import { clamp01, ease, lerp, onSteps, popIn, smoothstep } from "@/lib/world/kit";
import { cornerFrame, groundRing } from "@/lib/world/marks";
import { reach, selfStarter, type Hands, type Play } from "@/lib/world/play";
import { groundHeight } from "@/lib/world/terrain";

/** The small ones: agents in the spider's own image, that go off and do the work. */

export interface Agent {
  root: THREE.Group;
  /** `pace` is 0 standing and 1 running, `busy` is how hard its claws are at work. */
  move: (elapsed: number, pace: number, busy: number) => void;
}

export function makeAgent(set: BlockSet, seed = 0): Agent {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  body.add(
    new Build(set)
      .box([0.36, 0.2, 0.3], "orange", [0, 0.25, 0])
      .box([0.28, 0.06, 0.22], "leather", [0, 0.37, -0.02])
      .box([0.07, 0.13, 0.07], "orange", [-0.09, 0.42, 0.1])
      .box([0.07, 0.13, 0.07], "orange", [0.09, 0.42, 0.1])
      .box([0.075, 0.075, 0.03], "lamp", [-0.09, 0.45, 0.15])
      .box([0.075, 0.075, 0.03], "lamp", [0.09, 0.45, 0.15])
      .build()
  );
  // Legs in two sets of three, one up while the other is down
  const legs = [0, 1].map((odd) => {
    const b = new Build(set);
    [-1, 0, 1].forEach((i) => {
      const s = (i + odd + 2) % 2 ? 1 : -1;
      b.box([0.05, 0.2, 0.05], "iron", [s * 0.23, 0.1, i * 0.12], [0, 0, s * 0.35]);
    });
    const g = b.build();
    root.add(g);
    return g;
  });
  const claws = [-1, 1].map((s) => {
    const g = new THREE.Group();
    g.position.set(s * 0.2, 0.25, 0.12);
    g.add(new Build(set).box([0.06, 0.06, 0.14], "steel", [0, 0, 0.05]).box([0.12, 0.13, 0.16], "orange", [0, 0.01, 0.18]).build());
    body.add(g);
    return g;
  });
  return {
    root,
    move(elapsed, pace, busy) {
      const t = onSteps(elapsed, 14) + seed;
      const step = Math.sin(t * 26);
      legs[0].position.y = Math.max(0, step) * 0.07 * pace;
      legs[1].position.y = Math.max(0, -step) * 0.07 * pace;
      body.position.y = Math.abs(step) * 0.035 * pace + Math.sin(t * 3) * 0.008;
      claws.forEach((c, i) => (c.rotation.x = -0.25 - Math.max(0, Math.sin(t * 13 + i * Math.PI)) * 0.9 * busy));
    },
  };
}

/** What an agent builds, one part at a time, from the ground up. */
const PLANS: ((b: (style: Style, size: [number, number, number], at: [number, number, number]) => void) => void)[] = [
  // An app window
  (b) => {
    b("iron", [0.7, 0.1, 0.34], [0, 0.05, 0]);
    b("cream", [1.1, 0.8, 0.12], [0, 0.5, 0]);
    b("teal", [1.0, 0.13, 0.05], [0, 0.8, 0.07]);
    b("orange", [0.42, 0.42, 0.05], [-0.27, 0.45, 0.07]);
    b("gold", [0.4, 0.17, 0.05], [0.25, 0.575, 0.07]);
    b("steel", [0.4, 0.17, 0.05], [0.25, 0.325, 0.07]);
  },
  // A database
  (b) => {
    b("iron", [0.8, 0.08, 0.8], [0, 0.04, 0]);
    b("steel", [0.72, 0.24, 0.72], [0, 0.2, 0]);
    b("steel", [0.72, 0.24, 0.72], [0, 0.48, 0]);
    b("gold", [0.72, 0.24, 0.72], [0, 0.76, 0]);
    b("mint", [0.16, 0.1, 0.05], [0.18, 0.76, 0.37]);
  },
  // A chart
  (b) => {
    b("iron", [1.2, 0.1, 0.4], [0, 0.05, 0]);
    b("teal", [0.24, 0.34, 0.26], [-0.4, 0.27, 0]);
    b("gold", [0.24, 0.56, 0.26], [-0.02, 0.38, 0]);
    b("orange", [0.24, 0.86, 0.26], [0.36, 0.53, 0]);
  },
  // A phone
  (b) => {
    b("iron", [0.5, 0.1, 0.4], [0, 0.05, 0]);
    b("dark", [0.62, 1.04, 0.12], [0, 0.6, 0]);
    b("cream", [0.52, 0.8, 0.05], [0, 0.64, 0.06]);
    b("orange", [0.42, 0.26, 0.05], [0, 0.83, 0.09]);
    b("teal", [0.42, 0.12, 0.05], [0, 0.57, 0.09]);
    b("gold", [0.42, 0.12, 0.05], [0, 0.38, 0.09]);
  },
];

/** One at work, and one more so that the last one can leave while the next sets off. */
const CREW = 2;
/** The ring on the ground round what an agent builds. */
const SITE = { r: 0.6, small: 0.46 };
/** Where agents go when no spot was picked: clear of the words, the spider and the route bar. */
const YARD = {
  wide: [[-2.6, -1.6], [-0.6, -3.9], [-3.4, -3.2], [-1.4, -2.6]],
  phone: [[-2.6, 2.9], [-3.0, 0.4], [-1.9, 3.7], [-3.9, 1.7]],
};
const SPEED = 2.6;
const PER_PART = 0.42;

/**
 * Start: a click sends an agent out of the laptop to build something on that spot. Only one at a time, and
 * never without being asked, so that the first thing visitors see stays calm.
 */
export function buildYard(scene: THREE.Scene, set: BlockSet, calm: boolean) {
  const root = new THREE.Group();
  scene.add(root);
  const crew = Array.from({ length: CREW }, (_, i) => {
    const agent = makeAgent(set, i * 1.7);
    agent.root.visible = false;
    root.add(agent.root);
    // Everyone can build everything, so nothing has to be made on the way
    const works = PLANS.map((plan) => {
      const g = new THREE.Group();
      plan((style, size, at) => g.add(new Build(set).box(size, style, at).build()));
      g.visible = false;
      root.add(g);
      return g;
    });
    return { agent, works, ring: groundRing(root), plan: 0, t: -1, from: new THREE.Vector3(), to: new THREE.Vector3(), site: new THREE.Vector3(), walk: 1, view: 0, face: 0, left: 0, /** Parts that have been heard going up. */ heard: 0 };
  });
  let next = 0;
  let plans = 0;
  let spots = 0;
  const hands = { at: new THREE.Vector3(), body: new THREE.Vector3(), heading: 0 };
  let upright = false;

  /** The ring under the mouse, which shows where the next one would go. */
  const aim = { ring: groundRing(root), on: false, shown: 0, x: 0, z: 0, wantX: 0, wantZ: 0 };
  /** Not on top of the spider. */
  const clearOf = (x: number, z: number): [number, number] => {
    const dx = x - hands.body.x;
    const dz = z - hands.body.z;
    const d = Math.hypot(dx, dz);
    if (d >= 2.3) return [x, z];
    const out = 2.3 / Math.max(0.01, d);
    return [hands.body.x + (d < 0.01 ? -2.3 : dx * out), hands.body.z + dz * out];
  };

  const send = (x: number, z: number) => {
    const c = crew[next];
    crew.forEach((o) => o !== c && o.t >= 0 && !o.left && (o.left = 0.001));
    c.left = 0;
    next = (next + 1) % CREW;
    c.works.forEach((w) => (w.visible = false));
    c.plan = plans++ % PLANS.length;
    [x, z] = clearOf(x, z);
    c.site.set(x, groundHeight(x, z), z);
    const g = c.works[c.plan];
    g.position.copy(c.site);
    // Half turned to the camera
    const [ex, , ez] = (upright ? STOPS[0].mobile : STOPS[0]).cam;
    c.view = Math.atan2(ex - x, ez - z);
    g.rotation.y = c.view + (upright ? 0.1 : -0.25);
    // Phones show it close by, so it is made smaller there
    g.scale.setScalar(upright ? 0.72 : 1);
    c.from.copy(hands.at);
    // It works from the side it comes from, a little in front
    const sin = Math.sin(c.view);
    const cos = Math.cos(c.view);
    const side = ((c.from.x - x) * cos - (c.from.z - z) * sin > 0 ? 1 : -1) * (upright ? 0.72 : 0.95);
    c.to.set(x + cos * side + sin * 0.35, 0, z - sin * side + cos * 0.35);
    c.to.y = groundHeight(c.to.x, c.to.z);
    c.walk = Math.max(0.3, Math.hypot(c.to.x - c.from.x, c.to.z - c.from.z) / SPEED);
    c.t = calm ? 99 : 0;
    c.heard = 0;
    play.since = 0;
    cue("send", { stop: 0 });
  };
  const play: Play = {
    hits: [],
    hint(at) {
      aim.on = at !== null;
      if (at) [aim.wantX, aim.wantZ] = clearOf(at.x, at.z);
    },
    act(at) {
      if (at) return send(at.x, at.z);
      const places = upright ? YARD.phone : YARD.wide;
      const [x, z] = places[spots++ % places.length];
      send(x, z);
    },
    since: 99,
    left: reach(),
    right: reach(),
    marker: new THREE.Vector3(-2.2, 0.9, -1.2),
    tap: new THREE.Vector3(),
  };

  return {
    root,
    play,
    setUpright(v: boolean) {
      upright = v;
      const [x, z] = (v ? YARD.phone : YARD.wide)[0];
      play.marker.set(x, 0.9, z);
      play.tap?.set(x, 0, z);
    },
    update(elapsed: number, f: number, dt: number, h: Hands) {
      root.visible = f < 0.9;
      play.since += dt;
      if (!root.visible) return;
      hands.body.copy(h.body);
      hands.at.addVectors(h.left, h.right).multiplyScalar(0.5);
      hands.at.y += 0.25;
      const r0 = upright ? SITE.small : SITE.r;
      // The one under the mouse steps back where there is one already
      const taken = crew.some((c) => c.t >= 0 && !c.left && Math.hypot(aim.wantX - c.site.x, aim.wantZ - c.site.z) < r0 * 1.5);
      const catchUp = aim.shown < 0.05 ? 1 : Math.min(1, dt * 24);
      aim.x += (aim.wantX - aim.x) * catchUp;
      aim.z += (aim.wantZ - aim.z) * catchUp;
      aim.shown = ease(aim.shown, aim.on && !taken, dt, 10);
      aim.ring.draw({ x: aim.x, z: aim.z, r: r0, shown: aim.shown * 0.85 });
      crew.forEach((c) => {
        // The circle stays where it was put. The agent comes up to it, and it fills as the work gets done
        const done = (c.t - c.walk) / (c.works[c.plan].children.length * PER_PART);
        const over = Math.max(smoothstep(1.05, 1.5, done), c.left ? smoothstep(0, 0.3, c.left) : 0);
        c.ring.draw({ x: c.site.x, z: c.site.z, r: r0, shown: c.t < 0 ? 0 : 1 - over, share: clamp01(done), ripple: calm ? 0 : clamp01(c.t / 0.55) });
        const { root: r, move } = c.agent;
        r.visible = c.t >= 0;
        if (c.t < 0) return;
        c.t += dt;
        if (c.left) c.left += dt;
        // It takes its work along when the next one sets off
        const stay = c.left ? 1 - smoothstep(0, 0.35, c.left) : 1;
        if (stay <= 0) {
          c.t = -1;
          r.visible = false;
          c.works.forEach((w) => (w.visible = false));
          return;
        }
        const u = clamp01(c.t / c.walk);
        r.position.lerpVectors(c.from, c.to, u);
        const floor = groundHeight(r.position.x, r.position.z);
        // Off the lid in one jump, then on foot
        const hop = clamp01((u * c.walk) / 0.38);
        r.position.y = lerp(c.from.y, floor, hop * hop) + Math.sin(hop * Math.PI) * 0.25;
        r.scale.setScalar(Math.max(0.001, popIn(c.t / 0.25) * (upright ? 0.8 : 1) * stay));
        const works = c.works[c.plan];
        const parts = works.children;
        const built = (c.t - c.walk) / PER_PART;
        const working = u >= 1 && built < parts.length + 0.4;
        const want = u < 1 ? Math.atan2(c.to.x - c.from.x, c.to.z - c.from.z) : working ? Math.atan2(c.site.x - r.position.x, c.site.z - r.position.z) : c.view + 0.1;
        let turn = want - c.face;
        turn -= Math.round(turn / (Math.PI * 2)) * Math.PI * 2;
        c.face += turn * (c.t < 0.05 ? 1 : Math.min(1, dt * 9));
        r.rotation.y = c.face;
        // Two jumps for joy when it is done
        if (u < 1 && hop >= 1) cue("patter", { stop: 0 });
        if (!calm && c.heard < parts.length && built > c.heard + 0.1) cue("part", { stop: 0, nth: c.heard++ });
        const joy = c.t - c.walk - (parts.length + 0.6) * PER_PART;
        if (joy > 0 && c.heard === parts.length) {
          c.heard++;
          if (!calm) cue("done", { stop: 0 });
        }
        if (joy > 0 && joy < 0.9) r.position.y += Math.abs(Math.sin((joy / 0.45) * Math.PI)) * 0.22;
        move(elapsed, u < 1 ? 1 : 0, working ? 1 : 0.12);
        works.visible = built > 0;
        parts.forEach((part, i) => {
          const s = popIn((built - i) / 0.7) * stay;
          part.visible = s > 0;
          part.scale.setScalar(Math.max(0.001, s));
        });
      });
    },
    dispose() {
      [aim.ring, ...crew.map((c) => c.ring)].forEach((k) => k.dispose());
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}

const PODS = 6;
/** How many throws may be waiting. */
const MOST = 3;
const FLIGHT = 1.15;

/** Agents: the spider throws them up, each in a sandbox of its own, and a cloud takes hold. */
export function buildPods(scene: THREE.Scene, set: BlockSet, cloud: THREE.Group, sign: (n: number) => void, calm: boolean) {
  const root = new THREE.Group();
  scene.add(root);
  const X = stopX(2);
  const Z = stopZ(2);
  const pods = Array.from({ length: PODS }, (_, i) => {
    const g = new THREE.Group();
    const b = new Build(set);
    // A box with an open front, so that the agent inside can be seen at work
    b.box([0.98, 0.08, 0.72], "boxCream", [0, -0.3, 0]);
    b.box([0.98, 0.08, 0.72], "boxCream", [0, 0.34, 0]);
    b.box([0.98, 0.6, 0.07], "dark", [0, 0.02, -0.33]);
    ([-1, 1] as const).forEach((s) => {
      b.box([0.08, 0.6, 0.72], "boxCream", [s * 0.45, 0.02, 0]);
      ([-1, 1] as const).forEach((y) => b.box([0.12, 0.12, 0.12], "iron", [s * 0.45, 0.02 + y * 0.32, 0.32]));
    });
    b.box([0.4, 0.05, 0.16], "steel", [0, -0.02, 0.27]);
    b.box([0.34, 0.2, 0.03], "mint", [0, 0.08, 0.33], [0.15, 0, 0]);
    g.add(b.build());
    const agent = makeAgent(set, i * 2.3);
    agent.root.position.set(0, -0.26, -0.05);
    agent.root.scale.setScalar(0.95);
    g.add(agent.root);
    const puff = cloud.clone();
    puff.position.y = 1.0;
    g.add(puff);
    const ropes = new Build(set);
    ([-1, 1] as const).forEach((s) => ropes.box([0.03, 0.56, 0.03], "rope", [s * 0.3, 0.64, 0], [0, 0, s * 0.35]));
    const rope = ropes.build();
    g.add(rope);
    g.visible = false;
    root.add(g);
    return { g, agent, puff, rope, t: -1, slot: 0, from: new THREE.Vector3(), order: 0 };
  });
  // Round the containers, and clear of the headline
  const wide = [[0.9, 3.5, 1.2], [2.6, 3.3, 1.4], [4.7, 2.8, 0.9], [2.2, 5.0, 0.2], [3.9, 4.0, 0.2]] as const;
  const tall = [[-0.6, 2.9, 0.4], [2.4, 3.2, 0.6], [0.95, 3.8, 0.2], [-1.6, 3.7, -0.6], [2.9, 4.1, -0.6]] as const;
  let upright = false;
  let held = 0;
  let thrown = 0;
  /** Seconds until a new one is picked up. */
  let pick = 0;
  let waiting = 0;
  const starter = selfStarter(7, 1.8);
  const to = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const play: Play = {
    hits: [],
    hint(at) {
      pointed = at !== null;
    },
    act() {
      starter.reset();
      if (waiting >= MOST) return;
      asked.push(upNext());
      // Clicks that come while its claws are empty are remembered
      if (play.since < 1.5) waiting++;
      else begin();
    },
    since: 99,
    left: reach(),
    right: reach(),
    marker: new THREE.Vector3(X + 1.6, 3.0, Z + 1.2),
    tap: new THREE.Vector3(X + 1.15, 0.85, Z + 0.4),
  };
  let flying = false;
  /** Corners in the air, round where the next ones will hang. */
  const frames = wide.map(() => {
    const f = cornerFrame(1.06, 0.86, 0.2);
    f.mesh.rotation.y = -0.15;
    root.add(f.mesh);
    return { ...f, shown: 0 };
  });
  let pointed = false;
  /** The ones that a visitor asked for and that are not up yet, by their number. */
  let asked: number[] = [];
  const upNext = () => thrown + (!flying && play.since < 1 ? 1 : 0) + waiting + 1;
  const begin = () => {
    play.since = 0;
    flying = false;
  };
  return {
    root,
    play,
    setUpright(v: boolean) {
      upright = v;
    },
    update(elapsed: number, f: number, dt: number, h: Hands) {
      root.visible = f > 1.25 && f < 2.75;
      play.since += dt;
      if (!root.visible) return;
      const here = Math.abs(f - 2) < 0.04;
      // On its own it shows no brackets: those are for whoever is pointing
      if (!calm && starter.due(dt, here) && play.since > 1.5 && !waiting) begin();
      if (waiting > 0 && play.since > 1.5) {
        waiting--;
        begin();
      }
      mid.addVectors(h.left, h.right).multiplyScalar(0.5);
      const p = pods[held];
      if (!flying && play.since >= 0.42 && play.since < 1) {
        // Let go
        flying = true;
        p.t = calm ? FLIGHT : 0;
        p.from.copy(mid);
        p.slot = thrown % wide.length;
        p.order = ++thrown;
        sign(thrown + 1);
        cue("throw", { stop: 2 });
        held = (held + 1) % PODS;
        pick = 0.75;
        pods[held].t = -1;
      }
      pick -= dt;
      const slots = upright ? tall : wide;
      asked = asked.filter((n) => n > thrown || pods.some((q) => q.order === n && q.t >= 0 && q.t < FLIGHT * 0.9));
      const next = here && pointed && waiting < MOST ? upNext() : -1;
      frames.forEach((k, i) => {
        const mine = (n: number) => (n - 1) % slots.length === i;
        const taken = asked.some(mine);
        k.shown = ease(k.shown, taken || (next > 0 && mine(next)), dt, 10);
        k.show(k.shown);
        // It leaves in the colour it had
        if (taken) k.u.uSet.value = 1;
        else if (k.shown < 0.05) k.u.uSet.value = 0;
        const [x, y, z] = slots[i];
        k.mesh.position.set(X + x, y, Z + z + 0.4);
      });
      pods.forEach((q, i) => {
        q.agent.move(elapsed, 0, 1);
        if (i === held) {
          const s = popIn((0.35 - pick) / 0.35) * clamp01(1 - Math.abs(f - 2) * 4);
          q.g.visible = s > 0.01;
          q.g.scale.setScalar(Math.max(0.001, s));
          q.g.position.copy(mid);
          q.g.rotation.set(0, h.heading, 0);
          q.puff.visible = q.rope.visible = false;
          return;
        }
        q.g.visible = q.t >= 0;
        if (q.t < 0) return;
        const caught = FLIGHT * 0.66;
        if (q.t < caught && q.t + dt >= caught) cue("cloud", { stop: 2, nth: q.order });
        q.t += dt;
        const u = clamp01(q.t / FLIGHT);
        const [x, y, z] = slots[q.slot];
        // Room is made for new ones by the oldest, which go on up
        const age = thrown - q.order;
        const old = age >= PODS - 2 ? 1 : 0;
        to.set(X + x, y, Z + z);
        // Out first and then up, which keeps it off the headline
        q.g.position.lerpVectors(q.from, to, 1 - (1 - u) * (1 - u));
        q.g.position.y = lerp(q.from.y, to.y, u * u * (3 - 2 * u)) + Math.sin(u * Math.PI) * 0.35;
        const float = clamp01((q.t - FLIGHT) / 0.6);
        const beat = onSteps(elapsed);
        q.g.position.y += Math.sin(beat * 1.1 + i) * 0.06 * float;
        q.g.position.x += Math.sin(beat * 0.7 + i * 2) * 0.05 * float;
        if (old) q.from.y += dt * 1.6;
        if (old) q.g.position.y += Math.max(0, q.from.y - 1);
        // One turn in the air, and it ends up facing the visitor
        q.g.rotation.set(0, lerp(h.heading - Math.PI * 2, -0.15, 1 - (1 - u) * (1 - u)), Math.sin(u * Math.PI) * 0.3);
        q.g.scale.setScalar(1);
        const puffed = popIn((q.t - FLIGHT * 0.62) / 0.35);
        q.puff.visible = puffed > 0;
        q.puff.scale.setScalar(0.62 * Math.max(0.001, puffed));
        q.rope.visible = puffed > 0.7;
      });
    },
    dispose() {
      frames.forEach((k) => k.dispose());
      root.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
    },
  };
}
