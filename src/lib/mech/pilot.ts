import * as THREE from "three";
import { softEdges } from "@/lib/world/pixel-renderer";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { lerp, onSteps, smoothstep } from "@/lib/world/kit";

/**
 * Saurav, at the controls, as a friendly cartoon of the man he is: grown-up proportions, a long face with a full
 * jaw, thick eyebrows and an easy smile. From life he has the wavy black hair swept up off the forehead, the
 * browline glasses, grey above and gold below, and a green T-shirt. Everything is drawn softly, because hard
 * shadows and fine lines turn a face this small into a grim one.
 */
export const LOOK = {
  skin: "#d99c72",
  nose: "#b97450",
  lip: "#c0705a",
  hair: "#2a2630",
  brows: "#3a201a",
  eyes: "#20140f",
  mouth: "#7a2c22",
  shirt: "#27806a",
  collar: "#4d9a86",
  trousers: "#24414b",
  shoes: "#4a1f12",
  frame: "#9ea3ae",
  gold: "#ffc94d",
};

/** The seat he sits on, in the body's own space. */
const HIP = new THREE.Vector3(0, 0.47, -0.1);
const NECK = new THREE.Vector3(0, 0.68, -0.09);
/** Height of the middle of the head above the neck. */
const HEAD = 0.174;
const UPPER_ARM = 0.15;
const FOREARM = 0.16;
const GLOW = 0.42;
/** A little larger than life, so that his face can be read from far away. */
const HEAD_SIZE = 1.04;
const DOWN = new THREE.Vector3(0, -1, 0);

export interface Pilot {
  group: THREE.Group;
  /** Follows him, for whoever wants to point at him. */
  head: THREE.Object3D;
  /** How tall his head is on screen, in art pixels. Seen small, it makes do without the finest parts. */
  size: (pixels: number) => void;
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

/** Size of the painted face: this many squares over so much width and height, from the middle of the head. */
const FACE = { squares: 96, wide: 0.26, high: 0.33 };
/** The four faces, side by side in one picture. */
const FACES = [
  { shut: false, happy: false },
  { shut: true, happy: false },
  { shut: false, happy: true },
  { shut: true, happy: true },
];

/** One face, on a grid of 96, 48 or 24 squares. The coarser ones are for a distance, with fewer and bolder marks. */
function drawFace(c: CanvasRenderingContext2D, left: number, N: number, { shut, happy }: (typeof FACES)[number]) {
  const mid = left + N / 2;
  const box = (x: number, y: number, w: number, h: number, colour: string) => {
    c.fillStyle = colour;
    c.fillRect(mid + x, y, w, h);
  };
  // Mirrored halves. `out` counts from the middle of the face
  const pair = (out: number, y: number, w: number, h: number, colour: string) => {
    box(out, y, w, h, colour);
    box(-out - w, y, w, h, colour);
  };
  if (N === 96) {
    // Thick eyebrows, relaxed and slightly raised
    pair(11, 28, 13, 3, LOOK.brows);
    pair(13, 27, 9, 1, LOOK.brows);
    pair(23, 29, 4, 3, LOOK.brows);
    if (shut) {
      pair(13, 47, 11, 2, LOOK.eyes);
      pair(12, 46, 2, 2, LOOK.eyes);
      pair(23, 46, 2, 2, LOOK.eyes);
    } else {
      pair(13, 43, 11, 7, "#efe0ce");
      pair(15, 42, 7, 9, LOOK.eyes);
      // The upper lid makes them a man's eyes and not a doll's
      pair(12, 41, 13, 2, LOOK.eyes);
      [16, -21].forEach((x) => box(x, 44, 2, 2, "#fffdf6"));
    }
    pair(0, 64, 3, 1, LOOK.nose);
    pair(4, 63, 3, 2, LOOK.nose);
    // An easy smile, its corners well up. Laughing, it opens to show the upper teeth
    for (let x = 0; x < 13; x++) {
      const t = x / 12;
      const top = Math.round((happy ? 73 : 77) - 5 * t * t);
      if (happy) {
        const deep = Math.round(8 * Math.sqrt(1 - t * t * 0.96));
        pair(x, top, 1, deep, LOOK.mouth);
        if (x < 11) pair(x, top + 1, 1, Math.min(3, deep - 2), "#fffdf6");
      } else pair(x, top, 1, 2, LOOK.mouth);
    }
    pair(0, happy ? 82 : 80, 5, 1, LOOK.lip);
  } else if (N === 48) {
    // From here on the glasses are painted on as well. In 3D they would only cover the eyes
    pair(4, 11, 10, 3, LOOK.brows);
    pair(1, 17, 18, 2, LOOK.frame);
    pair(2, 19, 1, 9, LOOK.frame);
    pair(16, 19, 1, 9, LOOK.frame);
    pair(3, 28, 13, 1, LOOK.frame);
    if (shut) pair(6, 23, 7, 2, LOOK.eyes);
    else {
      pair(6, 20, 6, 8, LOOK.eyes);
      box(7, 21, 2, 2, "#fffdf6");
      box(-10, 21, 2, 2, "#fffdf6");
    }
    if (happy) {
      pair(0, 36, 6, 4, "#fffdf6");
      pair(6, 35, 2, 3, "#fffdf6");
      pair(0, 40, 5, 1, LOOK.mouth);
    } else {
      pair(0, 38, 6, 2, LOOK.mouth);
      pair(6, 36, 2, 3, LOOK.mouth);
    }
  } else if (N === 24) {
    pair(2, 5, 5, 1, LOOK.brows);
    pair(1, 8, 9, 1, LOOK.frame);
    pair(3, shut ? 11 : 9, 3, shut ? 1 : 4, LOOK.eyes);
    if (happy) {
      pair(0, 18, 4, 2, "#fffdf6");
    } else {
      pair(0, 19, 3, 1, LOOK.mouth);
      pair(3, 18, 1, 1, LOOK.mouth);
    }
  }
}

function faceTexture() {
  const level = (w: number, h: number) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const c = canvas.getContext("2d")!;
    c.fillStyle = LOOK.skin;
    c.fillRect(0, 0, w, h);
    FACES.forEach((f, i) => drawFace(c, i * h, h, f));
    return canvas;
  };
  const N = FACE.squares;
  const full = level(N * FACES.length, N);
  const t = new THREE.CanvasTexture(full);
  // Seen from far away the graphics card uses smaller copies. Shrinking the face would only smudge it, so those are
  // painted by hand as well
  t.mipmaps = [full];
  for (let w = full.width, h = N; w > 1 || h > 1; ) {
    w = Math.max(1, w >> 1);
    h = Math.max(1, h >> 1);
    t.mipmaps.push(level(w, h));
  }
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.NearestFilter;
  t.minFilter = THREE.LinearMipmapNearestFilter;
  t.repeat.set(1 / FACES.length, 1);
  return t;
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

/** A long head, narrower at the temples than at the cheekbones, with a full jaw and a broad chin. */
function skull(p: THREE.Vector3, nose: boolean) {
  const jaw = 1 + 0.36 * smoothstep(-0.2, -1, p.y);
  const front = p.z > 0;
  p.set(p.x * 0.111 * jaw, p.y * 0.16, p.z * (front ? 0.112 : 0.122) * (1 + 0.3 * smoothstep(-0.3, -1, p.y)));
  if (!front || !nose) return;
  // A straight nose with a round end, and a bit of chin
  p.z += 0.007 * Math.exp(-((p.x / 0.013) ** 2) - ((p.y + 0.014) / 0.032) ** 2) + 0.016 * Math.exp(-((p.x / 0.016) ** 2) - ((p.y + 0.043) / 0.014) ** 2) + 0.005 * Math.exp(-((p.x / 0.03) ** 2) - ((p.y + 0.14) / 0.016) ** 2);
}

/** Squarer than a ball, and widest at the shoulders. */
function chest(p: THREE.Vector3) {
  const square = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62;
  p.set(square(p.x) * (0.13 + 0.024 * p.y), square(p.y) * 0.135, square(p.z) * 0.082);
}

/** The hair close to the head: a high forehead, short sides that end in front of the ears, low at the back. */
function hairShape(p: THREE.Vector3) {
  const front = Math.max(0, p.z);
  const beside = smoothstep(0.72, 0.97, Math.abs(p.x));
  const line = lerp(0.2 + 0.34 * smoothstep(0.1, 0.75, front), -0.12, beside) - 0.75 * smoothstep(0.1, -0.55, p.z);
  // Where there is no hair it slips under the skin
  const full = p.y < line ? 0.84 : 1;
  p.set(p.x * 0.121 * full, Math.max(p.y, line - 0.1) * 0.168 * full, p.z * (p.z > 0 ? 0.117 : 0.133) * full);
}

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
  // Two that always fall onto the forehead
  [[0.018, 0.122, 0.102], [0.002, 0.092, 0.132], [0.044, 0.084, 0.114], 0.0115],
  [[-0.03, 0.12, 0.1], [-0.05, 0.1, 0.122], [-0.03, 0.084, 0.114], 0.009],
];

/** A plump lock along a bend, closing to a soft point. */
function lock([from, over, to, r]: (typeof LOCKS)[number]) {
  const path = new THREE.QuadraticBezierCurve3(new THREE.Vector3(...from), new THREE.Vector3(...over), new THREE.Vector3(...to));
  const LONG = 14;
  const ROUND = 12;
  const g = new THREE.TubeGeometry(path, LONG, 1, ROUND);
  const pos = g.attributes.position;
  const plain = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= LONG; i++) {
    const t = i / LONG;
    path.getPointAt(t, plain);
    // Hair like his does not lie in smooth curves
    const ripple = Math.sin(t * 7 + from[0] * 60) * r * 0.3 * t;
    const thick = r * Math.sqrt(Math.max(0, 1 - Math.max(0, (t - 0.35) / 0.65) ** 2.2)) * smoothstep(-0.25, 0.3, t);
    for (let j = 0; j <= ROUND; j++) {
      const k = i * (ROUND + 1) + j;
      v.fromBufferAttribute(pos, k).sub(plain).multiplyScalar(thick).add(plain);
      v.y += ripple;
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  g.computeVertexNormals();
  return g;
}

export function createPilot(): Pilot {
  const group = new THREE.Group();
  const trash: { dispose: () => void }[] = [];
  const keep = <T extends { dispose: () => void }>(d: T) => {
    trash.push(d);
    return d;
  };
  // He sits in the shade of the roof, so he carries a little light of his own
  const paint = (color: string) => {
    const m = keep(new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: GLOW, roughness: 1 }));
    // He sits under a roof, and his face has to stay clear all the same
    softEdges(m, "lit");
    return m;
  };
  const skin = paint(LOOK.skin);
  const shirt = paint(LOOK.shirt);
  const collar = paint(LOOK.collar);
  const frame = paint(LOOK.frame);
  const gold = paint(LOOK.gold);
  const trousers = paint(LOOK.trousers);
  const shoes = paint(LOOK.shoes);
  const hair = paint(LOOK.hair);
  const map = keep(faceTexture());
  const face = keep(new THREE.MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: GLOW, roughness: 1 }));
  softEdges(face, "lit");
  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(keep(geo), mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // Torso, leaning on the backrest, in a T-shirt with a round neck
  const torso = new THREE.Group();
  torso.position.copy(HIP);
  group.add(torso);
  add(torso, form(3, chest), shirt, 0, 0.082, 0);
  const neckline = add(torso, new THREE.TorusGeometry(0.062, 0.009, 5, 14), collar, 0, 0.208, 0.004);
  neckline.rotation.x = Math.PI / 2 + 0.2;

  // Legs reach forward under the dashboard
  [-0.075, 0.075].forEach((x) => {
    const thigh = add(group, new THREE.CapsuleGeometry(0.052, 0.2, 2, 6), trousers, x, 0.505, 0.03);
    thigh.rotation.x = Math.PI / 2;
    add(group, new THREE.CapsuleGeometry(0.045, 0.1, 2, 6), trousers, x, 0.44, 0.17);
    add(group, new THREE.BoxGeometry(0.075, 0.05, 0.13), shoes, x, 0.4, 0.2);
  });

  // Head
  const head = new THREE.Group();
  head.position.copy(NECK);
  head.scale.setScalar(HEAD_SIZE);
  group.add(head);
  add(head, new THREE.CylinderGeometry(0.054, 0.06, 0.09, 12), skin, 0, 0.014, -0.012);
  // Seen small, a nose is nothing but a smudge over the mouth, so there is a second head without one
  const [noseHead, plainHead] = [true, false].map((nose) => {
    const geo = form(18, (p) => skull(p, nose));
    // The face is projected on from the front, and the sides take the plain skin from its edges
    const p = geo.attributes.position;
    const uv = new THREE.BufferAttribute(new Float32Array(p.count * 2), 2);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i);
      uv.setXY(i, p.getZ(i) < 0.015 ? (x < 0 ? 0.02 : 0.98) : 0.5 + x / FACE.wide, 0.5 + p.getY(i) / FACE.high);
    }
    geo.setAttribute("uv", uv);
    return add(head, geo, face, 0, HEAD, 0);
  });
  plainHead.visible = false;
  add(head, form(9, hairShape), hair, 0, HEAD, -0.004);
  LOCKS.forEach((l) => add(head, lock(l), hair, 0, HEAD, 0));
  // Glasses: large and rounded, grey over the top and gold below
  const glasses = new THREE.Group();
  glasses.position.set(0, HEAD + 0.004, 0.119);
  head.add(glasses);
  [-1, 1].forEach((s) => {
    const lens = new THREE.Group();
    lens.position.set(s * 0.0505, 0, -0.004);
    lens.rotation.y = s * 0.26;
    glasses.add(lens);
    const arc = (from: number, to: number) =>
      new THREE.CatmullRomCurve3(
        Array.from({ length: 15 }, (_, i) => {
          const a = from + ((to - from) * i) / 14;
          const soft = (v: number) => Math.sign(v) * Math.abs(v) ** 0.52;
          return new THREE.Vector3(soft(Math.cos(a)) * 0.042, soft(Math.sin(a)) * 0.034, 0);
        })
      );
    add(lens, new THREE.TubeGeometry(arc(-Math.PI, 0), 28, 0.0029, 6), gold);
    add(lens, new THREE.TubeGeometry(arc(-0.05, Math.PI + 0.05), 28, 0.0052, 6), frame);
    // The browline: a heavier bar along the top
    add(lens, new THREE.BoxGeometry(0.084, 0.0125, 0.011), frame, 0, 0.031, 0);
    // The arm, back to the ear
    const arm = add(glasses, new THREE.BoxGeometry(0.005, 0.009, 0.1), frame, s * 0.111, 0.024, -0.062);
    arm.rotation.y = s * -0.32;
  });
  add(glasses, new THREE.BoxGeometry(0.022, 0.006, 0.007), gold, 0, 0.018, 0.008);
  [-1, 1].forEach((s) => add(head, form(3, (p) => p.set(p.x * 0.015, p.y * 0.034, p.z * 0.023)), skin, s * 0.12, HEAD - 0.014, -0.008));

  // Arms: a sleeve in two parts and a hand, bent to wherever the hand is
  const arms = [-1, 1].map((side) => {
    const upper = add(group, new THREE.CapsuleGeometry(0.04, UPPER_ARM - 0.03, 3, 10), shirt);
    const fore = add(group, new THREE.CapsuleGeometry(0.027, FOREARM - 0.02, 3, 10), skin);
    // The hand points down its own -Y with its back to +Z: a palm, a thumb towards the body, and fingers
    const hand = new THREE.Group();
    group.add(hand);
    const palm = add(hand, form(3, (p) => p.set(p.x * 0.036, p.y * 0.036, p.z * 0.02)), skin, 0, -0.022, 0);
    const thumb = add(hand, new THREE.CapsuleGeometry(0.0095, 0.026, 2, 6), skin, -side * 0.04, -0.026, 0.004);
    thumb.rotation.z = -side * 0.75;
    const fingers = new THREE.Group();
    fingers.position.y = -0.046;
    hand.add(fingers);
    // Three will do for a cartoon hand
    [-0.021, 0, 0.021].forEach((x, i) => {
      const finger = add(fingers, new THREE.CapsuleGeometry(0.0115, i === 1 ? 0.026 : 0.02, 3, 8), skin, x * 1.1, -0.01, 0);
      finger.rotation.z = x * 8;
    });
    return { side, upper, fore, hand, palm, thumb, fingers, shoulder: new THREE.Vector3(side * 0.15, 0.645, -0.095), at: new THREE.Vector3(side * 0.13, 0.6, 0.15) };
  });
  let yaw = 0;
  const elbow = new THREE.Vector3();
  const way = new THREE.Vector3();
  const out = new THREE.Vector3();
  const back = new THREE.Vector3();
  const turn = new THREE.Matrix4();
  const bone = (m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) => {
    m.position.addVectors(a, b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(DOWN, way.subVectors(b, a).normalize());
  };
  const bend = ({ side, upper, fore, hand, palm, thumb, fingers, shoulder, at }: (typeof arms)[number], up: number) => {
    const reach = Math.min(at.distanceTo(shoulder), UPPER_ARM + FOREARM - 0.01);
    const half = (UPPER_ARM ** 2 - FOREARM ** 2 + reach ** 2) / (2 * reach);
    way.subVectors(at, shoulder).normalize();
    // Elbows hang outwards, and swing out to the side for a raised hand
    out.set(side * (0.6 + 0.6 * up), -1 + 0.5 * up, -0.1);
    out.addScaledVector(way, -out.dot(way)).normalize();
    elbow.copy(shoulder).addScaledVector(way, half).addScaledVector(out, Math.sqrt(Math.max(0, UPPER_ARM ** 2 - half ** 2)));
    way.multiplyScalar(reach).add(shoulder);
    hand.position.copy(way);
    bone(upper, shoulder, elbow);
    bone(fore, elbow, hand.position);
    // It lies on what it holds with its back up, and shows its open palm to wave
    way.subVectors(hand.position, elbow).normalize().lerp(out.set(side * 0.18, 1, 0.1), up * 0.75).normalize().negate();
    back.set(-Math.sin(yaw) * up, 1 - up, -Math.cos(yaw) * up);
    back.addScaledVector(way, -back.dot(way)).normalize();
    hand.quaternion.setFromRotationMatrix(turn.makeBasis(out.crossVectors(way, back), way, back));
    palm.scale.set(1 - 0.1 * (1 - up), 1, 1 + 0.7 * (1 - up));
    fingers.visible = thumb.visible = up > 0.15;
    fingers.scale.set(1, up, 1);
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
    size(pixels) {
      const small = pixels < 40;
      noseHead.visible = !small;
      plainHead.visible = small;
      glasses.visible = !small;
    },
    light(day, extra) {
      [skin, face, shirt, collar, trousers, shoes, frame, gold].forEach((m) => (m.emissiveIntensity = GLOW + extra));
      // Less for the hair, or its waves would run together
      hair.emissiveIntensity = 0.15 + extra * 0.5;
      // His face is lit mostly from within, so that it stays clean and soft instead of falling into hard shadows
      [skin, face].forEach((m) => (m.emissiveIntensity = 0.86 + extra * 0.4));
      face.color.setScalar(1 - 0.86 * day);
      skin.color.set(LOOK.skin).multiplyScalar(1 - 0.5 * day);
      gold.emissiveIntensity = 0.6 + extra * 0.4;
    },
    update({ elapsed, dt, yaw: wantYaw, pitch: wantPitch, effort, waving, pull }) {
      const beat = onSteps(elapsed);
      const ease = Math.min(1, dt * 7);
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
      const happy = raised > 0.4;
      map.offset.x = FACES.findIndex((f) => f.shut === shut && f.happy === happy) / FACES.length;

      // A hand on each lever, until there is somebody to wave to
      if (raised < 0.05) waver = yaw < -0.3 ? 1 : -1;
      const swing = Math.sin(onSteps(elapsed, 12) * 9) * 0.05;
      arms.forEach((a) => {
        const up = a.side === waver ? raised : 0;
        goal.set(a.side * 0.14, 0.63 + bob, 0.17 + pull[a.side > 0 ? 1 : 0] * 0.06);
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
