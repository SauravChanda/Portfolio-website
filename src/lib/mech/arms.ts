import { STOP } from "@/lib/world/journey";
import * as THREE from "three";
import { paintTexture } from "@/lib/mech/pixel-textures";
import { drawText, hash2, lerp, onSteps, popIn, screenCanvas, smoothstep } from "@/lib/world/kit";
import { softEdges } from "@/lib/world/pixel-renderer";
import type { Reach } from "@/lib/world/play";

/**
 * The spider's two arms: a shoulder, an elbow and a crab's claw each. The pilot works them from the
 * cab, and they are a developer's: they type, hold up code, plug things in and carry the coffee.
 *
 * Everything here is measured from the middle of the hull, with +Z forward, so the arms ride along
 * with the body. They keep between the front legs, and below the windscreen.
 */

type V3 = [number, number, number];

export interface ArmMaterials {
  steel: THREE.Material;
  gear: THREE.Material;
  shield: THREE.Material;
}

export interface Arms {
  group: THREE.Group;
  /** Where each claw has hold, from the hull: left, then right. */
  grips: readonly [THREE.Vector3, THREE.Vector3];
  /** How each arm is moving, from -1 to 1, so that the levers and the pilot's hands can go with it: left, then right. */
  pull: [number, number];
  update: (p: {
    dt: number;
    elapsed: number;
    /** Which stop it is at or nearest to, and how much it is there, 0 to 1. */
    stop: number;
    there: number;
    /** 0 standing, 1 at a run. */
    effort: number;
    airborne: boolean;
    /** Seconds since the last time something was set off at this stop. */
    since: number;
    /** Places for the claws to be, measured from the hull like everything here: left, then right. */
    reach: readonly [Reach | null, Reach | null];
    /** 0 to 1: out of the way, for a clear look at the pilot. */
    aside: number;
  }) => void;
  dispose: () => void;
}

const UPPER = 0.44;
const FORE = 0.46;
/** How far in front of the wrist the claw takes hold. */
const GRIP = 0.45;
/** Claws are drawn a little large and brought down to this. */
const CLAW = 0.86;

/** One arm's pose. `x` is outwards, `dir` is where the claw points, `open` how far the jaw is up. */
interface Pose {
  at: V3;
  dir: V3;
  roll: number;
  open: number;
}
const TUCKED: Pose = { at: [0.48, -0.06, 1.04], dir: [-0.15, 0.4, 1], roll: 0.3, open: 0.26 };
const FLUNG: Pose = { at: [0.72, 0.34, 1.16], dir: [0.35, 0.75, 1], roll: 0.4, open: 0.55 };
const LOW: Pose = { at: [0.66, -0.2, 1.06], dir: [0.1, -0.35, 1], roll: 0.3, open: 0.15 };

/** `calm` holds them still, for visitors who ask for less motion. */
export function createArms(mats: ArmMaterials, calm = false): Arms {
  const group = new THREE.Group();
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(x: T) => {
    trash.push(x);
    return x;
  };

  // ── Paint ─────────────────────────────────────────────────────────────────
  const shellTex = keep(
    paintTexture(32, 20, (c, w, h) => {
      c.fillStyle = "#df5a24";
      c.fillRect(0, 0, w, h);
      c.fillStyle = "#ff9159";
      c.fillRect(0, 0, w, 4);
      c.fillStyle = "#8e3310";
      c.fillRect(0, h - 4, w, 4);
      c.fillStyle = "#fff3dc";
      c.fillRect(6, 8, 6, 2);
      c.fillRect(6, 11.5, 4, 2);
    })
  );
  const shell = keep(new THREE.MeshStandardMaterial({ map: shellTex, roughness: 0.8, metalness: 0.05 }));
  const paint = (color: number) => keep(new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.05 }));
  const bone = paint(0xf4efe0);
  const dark = paint(0x2f2e24);

  const box = (parent: THREE.Object3D, size: V3, mat: THREE.Material, at: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]) => {
    const m = new THREE.Mesh(keep(new THREE.BoxGeometry(...size)), mat);
    m.position.set(...at);
    m.rotation.set(...rot);
    parent.add(m);
    return m;
  };
  /** A plate cut from an outline drawn from the side: forward along the first number, up along the second. */
  const cut = (outline: [number, number][], thick: number, long: number, tall: number) => {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y))), {
      depth: thick - 0.05,
      bevelEnabled: true,
      bevelThickness: 0.025,
      bevelSize: 0.02,
      bevelSegments: 1,
    });
    g.translate(0, 0, -(thick - 0.05) / 2);
    // The paint is stretched over the whole plate
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / long, 0.5 + p.getY(i) / tall);
    g.rotateY(-Math.PI / 2);
    return keep(g);
  };

  // ── Claws ─────────────────────────────────────────────────────────────────
  // A swollen palm that runs out into the lower finger, and a finger that closes on it from above
  const palmGeo = cut(
    [[0, -0.1], [0.05, -0.18], [0.2, -0.23], [0.38, -0.21], [0.54, -0.14], [0.66, -0.01], [0.68, 0.06], [0.57, 0.0], [0.45, -0.04], [0.33, -0.03], [0.27, 0.05], [0.24, 0.15], [0.12, 0.18], [0.02, 0.11]],
    0.25,
    0.68,
    0.44
  );
  const fingerGeo = cut(
    [[-0.05, -0.04], [-0.05, 0.07], [0.06, 0.15], [0.22, 0.15], [0.37, 0.07], [0.46, -0.06], [0.46, -0.11], [0.35, -0.03], [0.22, 0.01], [0.09, -0.03]],
    0.2,
    0.46,
    0.34
  );
  const toothGeo = keep(new THREE.ConeGeometry(0.032, 0.06, 4));
  const teeth = (parent: THREE.Object3D, at: [number, number][], down: boolean) =>
    at.forEach(([z, y]) => {
      const t = new THREE.Mesh(toothGeo, bone);
      t.position.set(0, y, z);
      if (down) t.rotation.x = Math.PI;
      parent.add(t);
    });

  const arms = ([-1, 1] as const).map((side) => {
    const shoulder = box(group, [0.24, 0.24, 0.24], mats.gear);
    const upper = box(group, [0.14, UPPER, 0.15], mats.steel);
    const elbow = box(group, [0.21, 0.21, 0.21], mats.gear);
    const fore = new THREE.Group();
    group.add(fore);
    box(fore, [0.12, FORE, 0.13], mats.steel);
    box(fore, [0.24, FORE * 0.66, 0.1], mats.shield, [0, 0, 0.09]);
    const claw = new THREE.Group();
    claw.scale.setScalar(CLAW);
    group.add(claw);
    box(claw, [0.19, 0.19, 0.17], mats.gear, [0, 0, -0.02]);
    claw.add(new THREE.Mesh(palmGeo, shell));
    teeth(claw, [[0.4, -0.015], [0.5, 0.0]], false);
    const jaw = new THREE.Group();
    jaw.position.set(0, 0.12, 0.24);
    jaw.add(new THREE.Mesh(fingerGeo, shell));
    teeth(jaw, [[0.17, -0.02], [0.28, -0.03]], true);
    box(jaw, [0.29, 0.1, 0.1], mats.gear);
    claw.add(jaw);
    return {
      side,
      shoulder: new THREE.Vector3(side * 0.42, 0.16, 0.68),
      parts: { shoulder, upper, elbow, fore, claw, jaw },
      at: new THREE.Vector3(side * TUCKED.at[0], TUCKED.at[1], TUCKED.at[2]),
      dir: new THREE.Vector3(0, 0, 1),
      roll: TUCKED.roll,
      open: 0.1,
      /** How closely it follows a place in the world. */
      follows: 0,
      want: { at: [...TUCKED.at] as V3, dir: [...TUCKED.dir] as V3, roll: 0, open: 0 },
    };
  });
  const [left, right] = arms;
  const pull: [number, number] = [0, 0];

  // ── What it holds, one thing or pair for each stop ────────────────────────
  const held: { obj: THREE.Object3D; stop: number }[] = [];
  const hold = (stop: number, parent: THREE.Object3D, at: V3 = [0, 0, 0]) => {
    // Two groups: the outer one pops in and out, the inner one is free to turn
    const outer = new THREE.Group();
    outer.position.set(...at);
    const obj = new THREE.Group();
    outer.add(obj);
    parent.add(outer);
    held.push({ obj: outer, stop });
    return obj;
  };
  const teal = paint(0x24414b);

  /** A face with a picture on it. `lit` ones are screens and shine on their own. */
  const picture = (parent: THREE.Object3D, w: number, h: number, draw: (c: CanvasRenderingContext2D) => void, lit: boolean, at: V3, rot: V3 = [0, 0, 0]) => {
    const { ctx, tex } = screenCanvas(Math.round(w * 100), Math.round(h * 100));
    draw(ctx);
    keep(tex);
    const skin = keep(lit ? new THREE.MeshBasicMaterial({ map: tex }) : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 }));
    if (lit) softEdges(skin, "lit");
    const m = new THREE.Mesh(keep(new THREE.PlaneGeometry(w, h)), skin);
    m.position.set(...at);
    m.rotation.set(...rot);
    parent.add(m);
    return m;
  };
  /** Lines of code: how far in, how long, which colour. Few and thick, because they are seen small. */
  const code = (c: CanvasRenderingContext2D, w: number, top: number, step: number, thick: number) =>
    ([[0, 0.4, "#ff7a3c"], [0.12, 0.6, "#f4efe0"], [0.12, 0.38, "#ffc94d"], [0.24, 0.5, "#6ee7b7"], [0, 0.2, "#ff7a3c"]] as const).forEach(([x, long, color], i) => {
      c.fillStyle = color;
      c.fillRect(6 + x * w, top + i * step, long * w, thick);
    });

  // Start: a laptop on a bracket, open towards the pilot
  const laptop = (() => {
    const g = hold(0, group, [0, -0.36, 1.22]);
    box(g, [0.09, 0.09, 0.62], mats.steel, [0, 0.0, -0.36], [0.35, 0, 0]);
    box(g, [0.7, 0.06, 0.46], bone, [0, 0, 0]);
    picture(
      g,
      0.68,
      0.42,
      (c) => {
        c.fillStyle = "#16262d";
        c.fillRect(0, 0, 72, 42);
        for (let row = 0; row < 3; row++)
          for (let k = 0; k < 8; k++) {
            c.fillStyle = row === 0 && k === 0 ? "#ff7a3c" : row === 2 && k === 7 ? "#ffc94d" : "#e6dfc8";
            c.fillRect(3 + k * 8.4, 3 + row * 9, 6.6, 7);
          }
        c.fillStyle = "#e6dfc8";
        c.fillRect(19, 31, 34, 7);
      },
      false,
      [0, 0.032, 0],
      [-Math.PI / 2, 0, Math.PI]
    );
    const lid = new THREE.Group();
    lid.position.set(0, 0.03, 0.23);
    g.add(lid);
    box(lid, [0.7, 0.46, 0.045], bone, [0, 0.23, 0]);
    picture(
      lid,
      0.62,
      0.38,
      (c) => {
        c.fillStyle = "#1a1720";
        c.fillRect(0, 0, 62, 38);
        code(c, 52, 4, 6.6, 3.6);
      },
      true,
      [0, 0.23, -0.024],
      [0, Math.PI, 0]
    );
    picture(
      lid,
      0.66,
      0.42,
      (c) => {
        c.fillStyle = "#f4efe0";
        c.fillRect(0, 0, 66, 42);
        // Drawn over itself a few times, to be heavy enough at a distance
        [0, 1, 2].forEach((x) => [0, 1].forEach((y) => drawText(c, "</>", 3 + x, 5.5 + y, 33, "#24414b", "code")));
      },
      false,
      [0, 0.23, 0.024]
    );
    return lid;
  })();

  // JboxAI: the next brief
  const card = hold(1, right.parts.claw, [0, 0.02, GRIP + 0.22]);
  ([1, -1] as const).forEach((side) =>
    picture(
      card,
      0.46,
      0.56,
      (c) => {
        c.fillStyle = "#f4efe0";
        c.fillRect(0, 0, 46, 56);
        c.fillStyle = "#df5a24";
        c.fillRect(6, 6, 26, 7);
        c.fillStyle = "#857b5e";
        [34, 24, 31, 18].forEach((w, i) => c.fillRect(6, 20 + i * 8, w, 4));
      },
      false,
      [side * 0.012, 0, 0],
      [0, (side * Math.PI) / 2, 0]
    )
  );
  box(card, [0.02, 0.57, 0.47], bone);

  // Robots: a pencil as long as an arm
  const pencil = hold(STOP.robots, right.parts.claw, [0, 0, GRIP]);
  const stick = (r0: number, r1: number, long: number, z: number, mat: THREE.Material) => {
    const m = new THREE.Mesh(keep(new THREE.CylinderGeometry(r0, r1, long, 6)), mat);
    m.rotation.x = Math.PI / 2;
    m.position.z = z;
    pencil.add(m);
  };
  stick(0.075, 0.075, 1.0, 0.14, paint(0xe0ac3c));
  stick(0.025, 0.075, 0.2, 0.74, paint(0xe2c594));
  stick(0.004, 0.025, 0.09, 0.88, dark);
  stick(0.078, 0.078, 0.07, -0.38, mats.steel);
  stick(0.07, 0.07, 0.12, -0.47, shell);

  // MCP: a plug to connect with, and a coffee in the other hand
  const plug = hold(STOP.mcp, left.parts.claw, [0, 0, GRIP + 0.12]);
  box(plug, [0.24, 0.24, 0.26], bone, [0, 0, 0.08]);
  box(plug, [0.27, 0.27, 0.06], shell, [0, 0, 0.2]);
  ([-1, 1] as const).forEach((s) => box(plug, [0.05, 0.05, 0.16], mats.steel, [s * 0.065, 0, 0.3]));
  const mug = hold(STOP.mcp, right.parts.claw, [0, 0.06, GRIP + 0.33]);
  const cup = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.18, 0.16, 0.36, 8)), teal);
  const coffee = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 8)), dark);
  coffee.position.y = 0.176;
  mug.add(cup, coffee);
  // The claw has it by the handle
  ([-0.09, 0.09] as const).forEach((y) => box(mug, [0.07, 0.06, 0.2], teal, [0, y, -0.24]));
  box(mug, [0.07, 0.24, 0.06], teal, [0, 0, -0.32]);
  const band = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.182, 0.176, 0.09, 8)), bone);
  mug.add(band);
  // The cable, which hangs between the plug and the hull
  const cable = Array.from({ length: 7 }, () => box(group, [0.055, 1, 0.055], dark));
  const from = new THREE.Vector3(-0.16, -0.12, 0.6);

  group.traverse((o) => {
    if (o instanceof THREE.Mesh) o.castShadow = o.receiveShadow = true;
  });

  // ── Moving ────────────────────────────────────────────────────────────────
  const UP = new THREE.Vector3(0, 1, 0);
  const way = new THREE.Vector3();
  const out = new THREE.Vector3();
  const mid = new THREE.Vector3();
  const goal = new THREE.Vector3();
  const xAxis = new THREE.Vector3();
  const turn = new THREE.Matrix4();
  const spin = new THREE.Quaternion();
  const FORWARD = new THREE.Vector3(0, 0, 1);

  const pose = (arm: (typeof arms)[number]) => {
    const { shoulder, at, dir, side, parts } = arm;
    parts.shoulder.position.copy(shoulder);
    way.subVectors(at, shoulder);
    const reach = Math.min(way.length(), UPPER + FORE - 0.02);
    way.normalize();
    at.copy(shoulder).addScaledVector(way, reach);
    const half = (UPPER ** 2 - FORE ** 2 + reach ** 2) / (2 * reach);
    // Elbows out and down, as a crab carries them
    out.set(side * 0.9, -0.75, 0.1);
    out.addScaledVector(way, -out.dot(way)).normalize();
    mid.copy(shoulder).addScaledVector(way, half).addScaledVector(out, Math.sqrt(Math.max(0, UPPER ** 2 - half ** 2)));
    parts.elbow.position.copy(mid);

    way.subVectors(mid, shoulder).normalize();
    parts.upper.position.copy(shoulder).add(mid).multiplyScalar(0.5);
    parts.upper.quaternion.setFromUnitVectors(UP, way);
    parts.elbow.quaternion.copy(parts.upper.quaternion);
    // The forearm, with its plate to the outside
    way.subVectors(at, mid).normalize();
    parts.fore.position.copy(at).add(mid).multiplyScalar(0.5);
    out.set(side, 0.55, 0.2).addScaledVector(way, -way.dot(out)).normalize();
    parts.fore.quaternion.setFromRotationMatrix(turn.makeBasis(xAxis.crossVectors(way, out), way, out));

    parts.claw.position.copy(at);
    way.copy(dir).normalize();
    out.copy(UP).addScaledVector(way, -way.y).normalize();
    parts.claw.quaternion.setFromRotationMatrix(turn.makeBasis(xAxis.crossVectors(out, way), out, way));
    parts.claw.quaternion.multiply(spin.setFromAxisAngle(FORWARD, -side * arm.roll));
    parts.jaw.rotation.x = -arm.open;
  };

  const set = (arm: (typeof arms)[number], at: V3, dir: V3, roll: number, open: number) => {
    arm.want.at = at;
    arm.want.dir = dir;
    arm.want.roll = roll;
    arm.want.open = open;
  };
  const toward = (arm: (typeof arms)[number], p: Pose, k: number) => {
    if (k <= 0) return;
    const w = arm.want;
    for (let i = 0; i < 3; i++) {
      w.at[i] = lerp(w.at[i], p.at[i], k);
      w.dir[i] = lerp(w.dir[i], p.dir[i], k);
    }
    w.roll = lerp(w.roll, p.roll, k);
    w.open = lerp(w.open, p.open, k);
  };
  /** Two quick snaps every `every` seconds. */
  const snap = (t: number, every: number) => {
    const u = t % every;
    return u < 0.7 ? Math.abs(Math.sin((u / 0.7) * Math.PI * 2)) : 0;
  };

  const grips = [new THREE.Vector3(), new THREE.Vector3()] as const;
  let first = true;
  return {
    group,
    grips,
    pull,
    update({ dt, elapsed, stop, there, since, reach, effort, airborne, aside }) {
      const t = calm ? 1.6 : onSteps(elapsed, 12);
      const sway = Math.sin(t * 1.7) * 0.02;
      // What the job at hand asks of each arm
      if (stop === 0) {
        // Type in bursts, one key at a time, and stop to think in between. An agent goes out on the enter key
        const u = (t % 6) / 6;
        const busy = u < 0.7;
        const enter = smoothstep(0, 0.14, since) * (1 - smoothstep(0.2, 0.28, since));
        arms.forEach((a) => {
          const beat = t * 1.7 + (a.side > 0 ? 0.5 : 0);
          const down = busy ? Math.max(0, Math.sin(beat * Math.PI * 2)) : 0;
          const key = busy ? hash2(Math.floor(beat), a.side) - 0.5 : 0;
          const ponder = !busy && a.side > 0 ? 1 : 0;
          const up = a.side > 0 ? enter : 0;
          set(a, [0.66 + key * 0.08, -0.02 - down * 0.16 + ponder * 0.08 + up * 0.42, 0.9 + key * 0.08], [-0.72, -0.4 + ponder * 0.5 + up * 0.5, 1], 0.25, ponder * snap(t, 1.5) * 0.4);
        });
      } else if (stop === 1) {
        // Read the next brief while the other claw keeps cranking
        const spin = t * 2.2;
        set(right, [0.5, 0.52 + sway, 0.98], [-0.1, 0.35 + Math.sin(t * 0.9) * 0.1, 1], -0.2 + Math.sin(t * 1.4) * 0.12, 0.12);
        set(left, [0.6, -0.05 + Math.sin(spin) * 0.12, 1.1 + Math.cos(spin) * 0.12], [0, 0, 1], 0, 0.1);
      } else if (stop === 2) {
        // Bend, throw, and catch one's breath before the next
        const dip = smoothstep(0, 0.26, since) * (1 - smoothstep(0.28, 0.42, since));
        const fling = smoothstep(0.28, 0.44, since) * (1 - smoothstep(0.75, 1.15, since));
        const bob = 0.5 + 0.5 * Math.sin(t * 2.4);
        arms.forEach((a) =>
          set(a, [0.74 + fling * 0.08, 0.02 + bob * 0.12 - dip * 0.4 + fling * 0.62, 1.04], [-0.42 + fling * 0.5, 0.05 + fling * 0.8, 1], 0.1, 0.34 + fling * 0.35)
        );
      } else if (stop === STOP.robots) {
        set(right, [0.5, 0.1 + sway, 1.2], [-0.1, -0.3, 1], 0, 0.14);
        set(left, [0.56, 0.0 - sway, 1.14], [0, -0.2, 1], 0.4, 0.1);
      } else if (stop === STOP.specc) {
        // One claw over the button, and the other points along the pipes while the water runs
        const runs = smoothstep(0.4, 0.8, since) * (1 - smoothstep(5.6, 6.4, since));
        set(right, [0.5, 0.05 + sway, 1.16], [-0.05, -0.35, 1], 0, 0.05);
        set(left, [0.86, 0.02 + Math.sin(t * 1.1) * 0.05 + runs * 0.34, 0.98], [-0.3, 0.2 + runs * 0.3, 1], runs * 0.3, 0.12 + runs * 0.1);
      } else if (stop === STOP.clinic) {
        // A hand on the cord, and a wave for whoever comes down
        const greet = smoothstep(1.2, 1.6, since) * (1 - smoothstep(3.4, 3.9, since));
        set(right, [0.5, 0.36 + sway, 1.1], [0, 0.3, 1], 0, 0.2);
        set(left, [lerp(0.64, 0.86, greet), lerp(0.02, 0.62, greet) + greet * Math.sin(t * 9) * 0.06, lerp(1.06, 0.8, greet)], [lerp(0, 0.25, greet), lerp(0.05, 0.9, greet), 1], greet * Math.sin(t * 9) * 0.35, 0.2 + greet * 0.4);
      } else {
        // The coffee goes down while the answer is being typed
        const sip = smoothstep(1.8, 2.2, since) * (1 - smoothstep(3.8, 4.3, since));
        set(left, [0.6, -0.04 + sway, 1.14], [0.05, 0.05, 1], 0, 0.22);
        set(right, [lerp(0.66, 0.4, sip), 0.3 + sip * 0.2 - sway, lerp(1.08, 0.98, sip)], [lerp(0.1, -0.2, sip), 0.05 + sip * 0.15, lerp(1, 0.75, sip)], 0, 0.3);
      }
      // Places in the world come before habits, as long as an arm can get there
      const working = there > 0.9 && effort < 0.1;
      arms.forEach((a, i) => {
        const r = reach[i];
        a.follows = 0;
        if (!r || r.k <= 0 || !working) return;
        way.subVectors(r.at, a.shoulder);
        const far = way.length() - r.tool;
        const k = r.k * (1 - smoothstep(1.35, 1.7, far));
        if (k <= 0) return;
        if (r.dir) way.copy(r.dir);
        way.normalize();
        mid.copy(r.at).addScaledVector(way, -(r.tool + GRIP * CLAW));
        const w = a.want;
        w.at = [lerp(w.at[0], a.side * mid.x, k), lerp(w.at[1], mid.y, k), lerp(w.at[2], mid.z, k)];
        w.dir = [lerp(w.dir[0], a.side * way.x, k), lerp(w.dir[1], way.y, k), lerp(w.dir[2], way.z, k)];
        w.roll *= 1 - k;
        w.open = lerp(w.open, r.open, k);
        a.follows = k;
      });
      // On the move the claws come in, and swing a little with the stride
      const tuck = Math.max(effort, (1 - there) * 0.8);
      arms.forEach((a) => {
        toward(a, TUCKED, tuck);
        // One a little ahead of the other, so that both show from the side
        a.want.at[1] += a.side * 0.1 * tuck;
        a.want.at[2] -= a.side * 0.09 * tuck;
        a.want.dir[1] += a.side * 0.22 * tuck;
        a.want.at[1] += Math.sin(elapsed * 11 + (a.side > 0 ? Math.PI : 0)) * 0.035 * effort;
        if (airborne) toward(a, FLUNG, 0.85);
        toward(a, LOW, aside);
        a.want.open += snap(t + a.side * 0.3, 2.8) * 0.3 * aside;
        const quick = working && (stop === 0 || stop === 2 || a.follows > 0.5);
        const k = first ? 1 : Math.min(1, dt * (quick ? 22 : airborne ? 16 : 9));
        const w = a.want;
        const was = a.at.y + a.at.z;
        a.at.lerp(goal.set(a.side * w.at[0], w.at[1], w.at[2]), k);
        a.dir.lerp(goal.set(a.side * w.dir[0], w.dir[1], w.dir[2]), k);
        a.roll += (w.roll - a.roll) * k;
        a.open += (w.open - a.open) * (first ? 1 : Math.min(1, dt * 18));
        const i = a.side < 0 ? 0 : 1;
        const moved = Math.max(-1, Math.min(1, (a.at.y + a.at.z - was) / Math.max(dt, 1e-3) / 0.7));
        pull[i] += (moved - pull[i]) * Math.min(1, dt * 8);
        pose(a);
      });
      first = false;

      // Held things come and go on the way between stops
      const shown = smoothstep(0.35, 0.75, there) * (1 - smoothstep(0.3, 0.7, aside));
      held.forEach((h) => {
        const size = h.stop === stop ? popIn(shown) : 0;
        h.obj.visible = size > 0.01;
        h.obj.scale.setScalar(Math.max(0.001, size));
      });
      const wired = stop === STOP.mcp && shown > 0.05;
      goal.copy(left.dir).normalize().multiplyScalar(GRIP * CLAW * 0.8).add(left.at);
      cable.forEach((c, i) => {
        c.visible = wired;
        if (!wired) return;
        const at = (u: number, v: THREE.Vector3) => v.lerpVectors(from, goal, u).setY(lerp(from.y, goal.y, u) - Math.sin(u * Math.PI) * 0.42);
        at(i / cable.length, out);
        at((i + 1) / cable.length, mid);
        way.subVectors(mid, out);
        c.scale.y = way.length() * 1.1;
        c.quaternion.setFromUnitVectors(UP, way.normalize());
        c.position.addVectors(out, mid).multiplyScalar(0.5);
      });
      // The laptop opens as it arrives
      laptop.rotation.x = lerp(-1.5, 0.3, smoothstep(0.4, 1, shown));
      // The brief stays on the board, and another is taken out
      card.visible = since < 0.74 || since > 2.6;
      card.scale.setScalar(since > 2.6 ? Math.max(0.001, popIn((since - 2.6) / 0.35)) : 1);
      arms.forEach((a, i) => grips[i].copy(a.dir).normalize().multiplyScalar(GRIP * CLAW).add(a.at));
    },
    dispose: () => trash.forEach((d) => d.dispose()),
  };
}
