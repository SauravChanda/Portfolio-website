import * as THREE from "three";
import { makeDrops, makeHose, type Hold } from "@/lib/mech/hose";
import type { Station } from "@/lib/mech/stations";
import { tankWater } from "@/lib/mech/water-look";
import { cue, going } from "@/lib/sound/cues";
import { BlockSet, Build, type Style } from "@/lib/world/blocks";
import { STOP, stopX, stopZ } from "@/lib/world/journey";
import { clamp01, drawText, ease, lerp, screenCanvas, smoothstep } from "@/lib/world/kit";
import { cornerFrame } from "@/lib/world/marks";
import { elements } from "@/lib/world/elements";
import { softEdges } from "@/lib/world/pixel-renderer";
import { hitBox, reach, selfStarter, type Play } from "@/lib/world/play";
import { groundHeight } from "@/lib/world/terrain";

/**
 * Specc: two machines and the hoses between them. The spider presses the button, and what is in the one goes over to the
 * other, through every hose that is hooked up at both ends. What is not hooked up spills. The ends can be
 * pulled off and put on again, wherever there is room.
 */
const INK = "#16262d";
/** The middle of either machine, and its front. */
const [AX, BX, FRONT] = [-0.8, 2.75, -0.3];
/** The sockets: five to a machine, at the front, three over two. */
const APART = 0.46;
const PORTS = [0, 1, 2, 3, 4] as const;
const PORT = { y: 0.69, low: 0.41, z: FRONT + 0.16 };
const portAt = (end: 0 | 1, i: number) => new THREE.Vector3((end ? BX : AX) + (i < 3 ? i - 1 : i - 3.5) * APART, i < 3 ? PORT.y : PORT.low, PORT.z);
const OUT = new THREE.Vector3(0, -0.12, 0.99).normalize();
const HOSES = [
  { style: "orange", colour: 0xdf5a24 },
  { style: "gold", colour: 0xe0ac3c },
  { style: "cream", colour: 0xe6dfc8 },
  { style: "teal", colour: 0x2d5563 },
  { style: "steel", colour: 0x9a9ea8 },
] as const satisfies readonly { style: Style; colour: number }[];
const LONG = 4.35;
const THICK = 0.075;
/** The glass, and how full it is to begin with. */
const TANK = { y: 1.32, h: 1.0, r: 0.52 };
const BUTTON = new THREE.Vector3(-2.72, 0.86, 0.62);
/** Seconds the pump runs, how fast the water gets through, and how much goes over in a second. */
const RUN = 6.5;
const THROUGH = 0.85;
const RATE = 0.021;

export function buildSpecc(scene: THREE.Scene, set: BlockSet, calm: boolean): Station {
  const root = new THREE.Group();
  root.position.set(stopX(STOP.specc) + 1.5, 0, stopZ(STOP.specc) - 0.45);
  root.rotation.y = 0.06;
  scene.add(root);
  root.updateWorldMatrix(true, false);
  const trash: { dispose: () => void }[] = [];
  const spot = new THREE.Vector3();
  // Asked for hundreds of times a frame, so it is measured once
  const [X, Z, CELL, NX, NZ] = [-5, -8, 0.25, 48, 56];
  const heights = Float32Array.from({ length: NX * NZ }, (_, i) => {
    root.localToWorld(spot.set(X + (i % NX) * CELL, 0, Z + Math.floor(i / NX) * CELL));
    return groundHeight(spot.x, spot.z);
  });
  const floor = (x: number, z: number) => {
    const u = Math.max(0, Math.min(NX - 1.01, (x - X) / CELL));
    const v = Math.max(0, Math.min(NZ - 1.01, (z - Z) / CELL));
    const [i, k] = [Math.floor(u), Math.floor(v)];
    const h = (a: number, c: number) => heights[(k + c) * NX + i + a];
    return lerp(lerp(h(0, 0), h(1, 0), u - i), lerp(h(0, 1), h(1, 1), u - i), v - k);
  };

  // ── The machines ──
  const b = new Build(set, true);
  const machine = (x: number, trim: Style) => {
    const z = FRONT - 0.52;
    ([-0.62, 0.62] as const).forEach((o) => ([-0.34, 0.34] as const).forEach((q) => b.box([0.2, 0.22, 0.2], "iron", [x + o, 0.1, z + q])));
    b.box([1.62, 0.92, 1.04], "cream", [x, 0.66, z], [0, 0, 0], true);
    b.box([1.68, 0.14, 1.1], trim, [x, 0.24, z], [0, 0, 0], true);
    b.box([1.72, 0.12, 1.14], trim, [x, 1.16, z], [0, 0, 0], true);
    // Rivets, and a row of vents down the side
    ([-0.72, 0.72] as const).forEach((o) => ([0.44, 0.94] as const).forEach((y) => b.box([0.07, 0.07, 0.04], "gear", [x + o, y, FRONT + 0.01])));
    ([-0.2, 0, 0.2] as const).forEach((o) => b.box([0.05, 0.42, 0.1], "teal", [x + 0.82, 0.7, z + o], [0, 0, 0], true));
    // The tank stands in a ring, with straps up the glass and a lid
    b.prism(TANK.r + 0.08, TANK.r + 0.12, 0.12, 14, "steel", [x, TANK.y - 0.05, z]);
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      b.box([0.07, TANK.h + 0.06, 0.07], "steel", [x + Math.sin(a) * (TANK.r + 0.02), TANK.y + TANK.h / 2, z + Math.cos(a) * (TANK.r + 0.02)], [0, a, 0], true);
    }
    b.prism(TANK.r + 0.06, TANK.r + 0.1, 0.12, 14, trim, [x, TANK.y + TANK.h + 0.05, z]);
    b.prism(0.16, 0.24, 0.16, 10, "steel", [x, TANK.y + TANK.h + 0.18, z]);
    // A lamp on an arm, over the name
    b.box([0.05, 0.05, 0.34], "iron", [x, 1.56, FRONT + 0.14]);
    b.box([0.05, 0.38, 0.05], "iron", [x, 1.38, FRONT - 0.02]);
    b.prism(0.05, 0.13, 0.07, 10, "iron", [x, 1.53, FRONT + 0.32]);
    b.prism(0.1, 0.075, 0.15, 10, "bulb", [x, 1.425, FRONT + 0.32]);
    // Sockets, each with a ring
    for (const i of PORTS) {
      const at = portAt(x === AX ? 0 : 1, i);
      b.prism(0.135, 0.15, 0.1, 10, "iron", [at.x, at.y, FRONT + 0.04], [Math.PI / 2, 0, 0]);
      b.prism(0.1, 0.1, 0.14, 10, "gear", [at.x, at.y, FRONT + 0.09], [Math.PI / 2, 0, 0]);
    }
  };
  machine(AX, "orange");
  machine(BX, "gold");
  // The first one draws from the lake, and the second one sends it on to where it is needed
  const zBack = FRONT - 1.04;
  ([[-0.35, 0.2], [-1.4, 0.02], [-2.5, -0.1]] as const).forEach(([z, y], i) => b.prism(0.09, 0.09, 1.16, 8, "steel", [AX - 0.35 - i * 0.05, y + 0.12, zBack + z], [Math.PI / 2 - 0.08, 0, 0]));
  b.prism(0.13, 0.13, 0.12, 8, "iron", [AX - 0.35, 0.36, zBack + 0.08], [Math.PI / 2, 0, 0]);
  // The desk with the button
  b.box([0.34, 0.08, 0.34], "iron", [BUTTON.x, 0.04, BUTTON.z]);
  b.box([0.14, 0.66, 0.14], "steel", [BUTTON.x, 0.4, BUTTON.z]);
  b.box([0.5, 0.14, 0.42], "olive", [BUTTON.x, 0.74, BUTTON.z], [0, 0, 0], true);
  b.prism(0.17, 0.19, 0.05, 12, "iron", [BUTTON.x, 0.83, BUTTON.z]);
  root.add(b.build());
  const button = new Build(set).prism(0.13, 0.145, 0.1, 12, "beacon", [0, 0, 0]).build();
  root.add(button);

  ([["Shop", AX], ["Stock", BX]] as const).forEach(([word, x]) => {
    const s = screenCanvas(66, 17);
    s.ctx.fillStyle = "#24414b";
    s.ctx.fillRect(0, 0, 66, 17);
    drawText(s.ctx, word, word.length > 4 ? 13 : 16, 1.2, 14.5, "#f4efe0");
    const m = new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.85 });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.26), m);
    plate.position.set(x, 0.96, FRONT + 0.012);
    root.add(plate);
    trash.push(s.tex, m);
  });

  /** Water has the colours of the lake, whatever they are at that hour. */
  const wet = { uTime: { value: 0 }, uDim: { value: 1 }, uGlow: { value: 0 } };
  const dropLook = new THREE.MeshBasicMaterial({ color: 0x9fd0da });
  softEdges(dropLook, "far");
  const dropColour = dropLook.color.clone();
  trash.push(dropLook);
  const fill = [AX, BX].map((x) => {
    const w = tankWater(TANK.r, TANK.h, wet);
    w.group.position.set(x, TANK.y, FRONT - 0.52);
    root.add(w.group);
    trash.push(w);
    return w;
  });
  const level = [0.84, 0.2];

  // A light over each socket, on while something is going through
  const lights = ([0, 1] as const).map((end) =>
    PORTS.map((i) => {
      const at = portAt(end, i);
      const put = (style: Style) => {
        const g = new Build(set).box([0.05, 0.12, 0.05], style, [at.x + 0.2, at.y, FRONT + 0.03], [0, 0, 0], true).build(false);
        root.add(g);
        return g;
      };
      return { on: put("lamp"), off: put("gear") };
    })
  );

  // ── The hoses ──
  const hoses = HOSES.map(({ style, colour }, i) => {
    const hose = makeHose(LONG - (i > 2 ? 0.35 : 0) + (i % 2) * 0.12, THICK, colour, set.base, floor);
    root.add(hose.mesh);
    const caps = ([0, 1] as const).map(() => {
      const g = new Build(set).prism(0.115, 0.115, 0.17, 10, "steel", [0, 0, 0]).prism(0.135, 0.135, 0.06, 10, style, [0, -0.05, 0]).prism(0.09, 0.09, 0.08, 10, "iron", [0, 0.1, 0]).build();
      root.add(g);
      return g;
    });
    trash.push(hose);
    return {
      hose,
      caps,
      /** Which socket either end is in, or none. */
      ports: [i, i] as [number, number],
      /** How far the water has got, 0 to 1, and what is still in there after it was pulled off. */
      wet: 0,
      left: 0,
      held: [null, null] as [Hold | null, Hold | null],
      /** An end on its way to a socket by itself. */
      flight: null as null | { end: 0 | 1; to: number; from: THREE.Vector3; t: number },
    };
  });
  // Somebody has not quite finished
  if (!calm) hoses[2].ports[1] = -1;
  const holdOf = (h: (typeof hoses)[number], end: 0 | 1): Hold | null => h.held[end] ?? (h.ports[end] >= 0 ? { at: portAt(end, h.ports[end]), out: OUT } : null);
  hoses.forEach((h, i) => {
    h.hose.lay(portAt(0, i), h.ports[1] >= 0 ? portAt(1, i) : new THREE.Vector3(1.75, 0.3, 0.6));
    for (let k = 0; k < 40; k++) h.hose.step(0.1, holdOf(h, 0), holdOf(h, 1));
  });
  const taken = (end: 0 | 1, i: number) => hoses.some((h) => h.ports[end] === i || (h.flight?.end === end && h.flight.to === i));
  /** The socket an end belongs in: its own if that is free, or else the first that is. */
  const bestFor = (k: number, end: 0 | 1) => [k, ...PORTS].find((i) => !taken(end, i)) ?? -1;

  // ── Water that is spilt ──
  const drops = makeDrops(460, 0.034, dropLook, floor);
  root.add(drops.mesh);

  // ── What can be taken hold of ──
  const frames = Array.from({ length: 6 }, () => {
    const f = cornerFrame(0.38, 0.38, 0.12);
    root.add(f.mesh);
    return { ...f, k: 0 };
  });
  let over = -1;
  let taking: null | { k: number; end: 0 | 1; at: THREE.Vector3; near: number; was: boolean } = null;
  /** The visitor has laid hands on it, so nothing mends itself any more. */
  let theirs = false;
  const handleAt = (id: number, out: THREE.Vector3) => out.copy(hoses[id >> 1].hose.points[id & 1 ? hoses[id >> 1].hose.points.length - 1 : 0]);
  const plug = (k: number, end: 0 | 1, i: number) => {
    hoses[k].ports[end] = i;
    hoses[k].held[end] = null;
    cue("plug", { stop: STOP.specc });
  };
  const pull = (k: number, end: 0 | 1) => {
    const h = hoses[k];
    if (h.ports[end] < 0) return;
    h.ports[end] = -1;
    // What was in it comes out
    h.left = Math.max(h.left, Math.min(1, h.wet + 0.25));
    cue("unplug", { stop: STOP.specc });
  };
  const flyTo = (k: number, end: 0 | 1, to: number) => {
    hoses[k].flight = { end, to, from: handleAt(k * 2 + end, new THREE.Vector3()), t: 0 };
  };
  const flat = new THREE.Plane();
  const turned = new THREE.Vector3();

  let running = 0;
  let power = 0;
  /** Seconds until a loose end is put right. */
  let mend = 0;
  const starter = selfStarter(12, 1.8);
  const play: Play = {
    hits: [hitBox(root, [1.9, 2.5, 1.3], [AX, 1.25, FRONT - 0.5]), hitBox(root, [1.9, 2.5, 1.3], [BX, 1.25, FRONT - 0.5]), hitBox(root, [0.8, 1.2, 0.8], [BUTTON.x, 0.6, BUTTON.z])],
    hint(at) {
      pointed = at !== null;
    },
    act() {
      if (play.since < 0.8) return;
      starter.reset();
      play.since = 0;
      cue("press", { stop: STOP.specc });
      if (calm) {
        level[1] = level[1] > 0.7 ? 0.2 : level[1] + 0.2;
        level[0] = 1.04 - level[1];
      } else running = RUN;
    },
    handles: {
      count: 10,
      mend() {
        const loose = hoses.flatMap((h, k) => ([0, 1] as const).filter((end) => h.ports[end] < 0 && !h.flight).map((end) => [k, end] as const));
        if (loose.length === 0 || taking) return false;
        theirs = true;
        starter.reset();
        loose.forEach(([k, end]) => flyTo(k, end, bestFor(k, end)));
        return true;
      },
      at: (id, out) => root.localToWorld(handleAt(id, out)),
      over(id) {
        over = id;
      },
      take(id) {
        theirs = true;
        starter.reset();
        const [k, end] = [id >> 1, (id & 1) as 0 | 1];
        const was = hoses[k].ports[end] >= 0;
        hoses[k].flight = null;
        pull(k, end);
        taking = { k, end, at: handleAt(id, new THREE.Vector3()), near: -1, was };
        return true;
      },
      carry(ray) {
        if (!taking) return;
        // In an upright plane, a little in front of the sockets
        turned.set(0, 0, 1).applyQuaternion(root.quaternion);
        flat.setFromNormalAndCoplanarPoint(turned, root.localToWorld(spot.set(0, 0, PORT.z + 0.3)));
        if (!ray.intersectPlane(flat, spot)) return;
        root.worldToLocal(spot);
        spot.set(Math.max(-2.2, Math.min(4.4, spot.x)), Math.max(floor(spot.x, spot.z) + THICK, Math.min(2.3, spot.y)), spot.z);
        // No further than it reaches
        const h = hoses[taking.k];
        const other = h.hose.points[taking.end ? 0 : h.hose.points.length - 1];
        if (h.ports[taking.end ? 0 : 1] >= 0 && spot.distanceTo(other) > LONG * 0.97) spot.sub(other).setLength(LONG * 0.97).add(other);
        taking.at.copy(spot);
        // A socket draws it in
        taking.near = -1;
        let best = 0.36;
        for (const i of PORTS) {
          if (taken(taking.end, i)) continue;
          const at = portAt(taking.end, i);
          const far = Math.hypot(at.x - spot.x, at.y - spot.y);
          if (far < best) [best, taking.near] = [far, i];
        }
        if (taking.near >= 0) taking.at.lerp(portAt(taking.end, taking.near).addScaledVector(OUT, 0.1), 0.85);
      },
      drop(moved) {
        if (!taking) return;
        const { k, end, near, was } = taking;
        taking = null;
        hoses[k].held[end] = null;
        if (near >= 0 && moved) plug(k, end, near);
        // A tap on a loose end sends it home
        else if (!moved && !was) flyTo(k, end, bestFor(k, end));
      },
    },
    since: 99,
    left: reach(),
    right: reach(),
    marker: new THREE.Vector3(stopX(STOP.specc) + 4.2, 1.9, stopZ(STOP.specc) - 0.9),
    tap: new THREE.Vector3(stopX(STOP.specc) + 3.2, 0.2, stopZ(STOP.specc) + 0.6),
  };
  let pointed = false;
  let asks = 0;

  const [at, dir, kick] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const yUp = new THREE.Vector3(0, 1, 0);
  let trickle = 0;
  const [pours, stirs] = [[0, 0], [0, 0]];
  const mark = (f: (typeof frames)[number], on: boolean, where: THREE.Vector3, gold: boolean, dt: number) => {
    f.k = ease(f.k, on, dt, 12);
    if (on) f.mesh.position.copy(where).add(kick.set(0, 0, 0.16));
    f.u.uSet.value = gold ? 1 : 0;
    f.show(f.k);
  };

  return {
    root,
    play,
    update(elapsed, f, light, dt) {
      root.visible = f > 1.4 && f < 4.4;
      play.since += dt;
      if (!root.visible) {
        going.flow = going.leak = 0;
        return;
      }
      const s = play.since;
      const here = Math.abs(f - STOP.specc);
      if (!calm && !taking && starter.due(dt, here < 0.04)) play.act();
      const was = running;
      running = Math.max(0, running - dt);
      if (was > 0 && running === 0 && !theirs) mend = 3.2;
      // Left to itself, a loose end shows for a moment where it belongs, and then goes there
      if (mend > 0 && !theirs && (mend -= dt) <= 0) {
        hoses.forEach((h, k) => ([0, 1] as const).forEach((end) => h.ports[end] < 0 && flyTo(k, end, bestFor(k, end))));
      }
      power = ease(power, running > 0, dt, running > 0 ? 3 : 2);

      // ── What goes where ──
      const flows = [0, 0];
      let spills = 0;
      const lit = [PORTS.map(() => false), PORTS.map(() => false)];
      const onDry = level[0] > 0.04 ? power : 0;
      hoses.forEach((h, k) => {
        if (h.flight) {
          const g = h.flight;
          g.t += dt / 0.9;
          const u = smoothstep(0, 1, g.t);
          at.lerpVectors(g.from, portAt(g.end, g.to).addScaledVector(OUT, 0.12 * (1 - u)), u);
          at.y += Math.sin(u * Math.PI) * 0.5;
          at.z += Math.sin(u * Math.PI) * 0.35;
          h.held[g.end] = { at: at.clone(), out: u > 0.75 ? OUT : undefined };
          if (g.t >= 1) {
            h.flight = null;
            if (g.to >= 0) plug(k, g.end, g.to);
            else h.held[g.end] = null;
          }
        }
        if (taking?.k === k) h.held[taking.end] = { at: taking.at.clone(), out: taking.near >= 0 ? OUT : undefined };
        const [a, z] = h.ports;
        const fed = a >= 0 ? onDry : 0;
        h.wet = fed > 0.1 ? Math.min(1, h.wet + dt * THROUGH * fed) : Math.max(0, h.wet - dt * 0.7);
        h.left = Math.max(0, h.left - dt * 1.3);
        const arrives = h.wet > 0.97 ? fed : 0;
        if (fed > 0.2) lit[0][a] = true;
        flows[0] += fed;
        if (z >= 0 && arrives > 0) {
          flows[1] += arrives;
          if (arrives > 0.2) lit[1][z] = true;
        }
        // Out of whatever end is open. Under pressure it kicks
        const force = z < 0 ? arrives : 0;
        h.hose.push[0].set(0, 0, 0);
        h.hose.push[1].set(0, 0, 0);
        if (force > 0.05) {
          h.hose.way(1, dir);
          at.copy(h.hose.points[h.hose.points.length - 1]);
          h.hose.push[1].copy(dir).multiplyScalar(-9 * force);
          // It rears up, sinks and rears up again
          h.hose.push[1].y += (19 + Math.sin(elapsed * 3.1 + k) * 7) * force * smoothstep(0.75, 0.35, at.y);
          h.hose.push[1].x += Math.sin(elapsed * 6.3 + k * 2) * 8 * force;
          // It does not get far from the machines
          h.hose.push[1].z -= Math.max(0, at.z - 0.85) * 14;
          kick.copy(dir).multiplyScalar(2.9 * force).add(turned.set(0, 0.75, 0));
          for (let i = 0; i < 2; i++) if (Math.random() < dt * 95) drops.spray(at, kick, 0.5, 1.12);
          spills += force;
        } else if (h.left > 0.02) {
          const end = a < 0 ? 0 : 1;
          at.copy(h.hose.points[end ? h.hose.points.length - 1 : 0]);
          if (Math.random() < dt * 34 * h.left) drops.spray(at, h.hose.way(end, kick).multiplyScalar(0.8), 0.6);
          spills += h.left * 0.3;
        }
        h.hose.step(dt, holdOf(h, 0), holdOf(h, 1));
        // What goes through can be seen from outside: gulp after gulp
        const swell = (u: number) => (u < h.wet ? fed * 0.42 * Math.pow(Math.max(0, Math.sin((u * 3.2 - elapsed * 1.7 + k * 0.33) * Math.PI * 2)), 3) : 0);
        h.hose.draw(calm ? () => 0 : swell);
        h.caps.forEach((g, e) => {
          const end = e as 0 | 1;
          g.position.copy(h.hose.points[end ? h.hose.points.length - 1 : 0]);
          g.quaternion.setFromUnitVectors(yUp, h.hose.way(end, dir));
        });
      });
      // A socket with nothing in it gushes by itself
      for (const i of PORTS)
        if (onDry > 0.05 && !hoses.some((h) => h.ports[0] === i)) {
          at.copy(portAt(0, i));
          if (Math.random() < dt * 55) drops.spray(at, kick.set(0, 0.25, 2.1 * onDry), 0.5, 1.1);
          lit[0][i] = true;
          flows[0] += onDry;
          spills += onDry * 0.8;
        }

      // The first fills up again from the lake, and the second is used from
      level[0] = clamp01(level[0] - flows[0] * RATE * dt + (running > 0 ? 0 : dt * 0.135 * (level[0] < 0.84 ? 1 : 0)));
      const before = level[1];
      level[1] = clamp01(Math.min(0.95, level[1] + flows[1] * RATE * dt) - (running > 0 ? 0 : dt * 0.13 * (level[1] > 0.2 ? 1 : 0)));
      if (before < 0.8 && level[1] >= 0.8) cue("done", { stop: STOP.specc });
      const draws = running <= 0 && level[0] < 0.83 ? 0.55 : 0;
      pours[0] = lerp(pours[0], draws, Math.min(1, dt * 4));
      pours[1] = lerp(pours[1], Math.min(1, flows[1] / 3), Math.min(1, dt * 5));
      stirs[0] = lerp(stirs[0], Math.max(power * 0.6, draws), Math.min(1, dt * 2.5));
      stirs[1] = lerp(stirs[1], Math.min(1, flows[1] / 3), Math.min(1, dt * 2.5));
      fill.forEach((w, i) => w.set(level[i], stirs[i], pours[i]));
      lights.forEach((row, e) => row.forEach((l, i) => ((l.on.visible = lit[e][i]), (l.off.visible = !lit[e][i]))));

      drops.update(dt);
      // By night it does not shine of itself, but there is a light in the foot of each tank
      wet.uTime.value = calm ? 0 : elapsed;
      wet.uDim.value = lerp(1, 0.3, light.stars);
      wet.uGlow.value = elements.uLit.value;
      dropLook.color.copy(dropColour).multiplyScalar(lerp(wet.uDim.value, 1, wet.uGlow.value));
      trickle = lerp(trickle, Math.min(1, spills), Math.min(1, dt * 5));
      going.flow = Math.min(1, flows[1] / 3) * power;
      going.leak = calm ? 0 : trickle;

      // ── Marks ──
      const near = 1 - smoothstep(0.03, 0.2, here);
      const busy = taking !== null;
      if (busy && taking) {
        for (const i of PORTS) mark(frames[i], !taken(taking.end, i), portAt(taking.end, i), i === bestFor(taking.k, taking.end), dt);
        mark(frames[5], false, at, false, dt);
      } else {
        for (const i of PORTS) mark(frames[i], false, at, false, dt);
        const loose = theirs || near < 0.9 ? -1 : hoses.findIndex((h) => h.ports[1] < 0 && !h.flight);
        const id = over >= 0 ? over : loose >= 0 ? loose * 2 + 1 : -1;
        if (id >= 0) handleAt(id, at);
        mark(frames[5], id >= 0, at, id >= 0 && hoses[id >> 1].ports[id & 1] < 0, dt);
      }
      asks = ease(asks, pointed && over < 0 && !busy, dt, 9);
      const press = smoothstep(0, 0.12, s) * (1 - smoothstep(0.3, 0.6, s));
      button.position.set(BUTTON.x, BUTTON.y + 0.03 - press * 0.06, BUTTON.z);
      button.scale.setScalar(1 + asks * 0.22);

      play.right.at.copy(root.localToWorld(at.set(BUTTON.x, BUTTON.y + 0.2 - press * 0.13, BUTTON.z)));
      play.right.k = near;
      play.right.open = 0.03;
    },
    dispose() {
      root.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
      trash.forEach((t) => t.dispose());
      drops.dispose();
      frames.forEach((m) => m.dispose());
    },
  };
}
