import { cue, visitorActed } from "@/lib/sound/cues";
import { DOTS, dots } from "@/lib/world/dots";
import { boardsAt, keepToBoards, PIER, pierLine } from "@/lib/world/pier";
import * as THREE from "three";
import { BUILT, createPixelRenderer, scatterIn } from "@/lib/world/pixel-renderer";
import { createDust } from "@/lib/mech/dust";
import { createPixelQuadMech } from "@/lib/mech/quad-mech";
import { buildHarbour } from "@/lib/mech/harbour";
import { buildStations } from "@/lib/mech/stations";
import { makePrints } from "@/lib/mech/prints";
import { layDrifts } from "@/lib/world/drifts";
import type { Phone, Rect } from "@/lib/phone";
import { holdAtStops, makeLight, sampleLight, STOP, STOPS, stopX, stopZ, TRACKING } from "@/lib/world/journey";
import { applyCelLight } from "@/lib/world/cel";
import { BlockSet, Build } from "@/lib/world/blocks";
import { lerp, onSteps, smoothstep } from "@/lib/world/kit";
import { paintBackdrop } from "@/lib/world/backdrop";
import { paintClouds } from "@/lib/world/clouds";
import { elements } from "@/lib/world/elements";
import { createSky, type Strike } from "@/lib/world/sky";
import { bend, planX, slant } from "@/lib/world/road";
import { createTerrain, groundHeight, yardEnd } from "@/lib/world/terrain";
import { CLEAR, SKY_KEYS, type Skies } from "@/lib/world/weather";

export interface World {
  canvas: HTMLCanvasElement;
  /** Advance and draw one frame. `progress` is 0..1 over the whole scroll, `day` the time from clock.ts, `weather` from weather.ts. */
  frame: (dt: number, progress: number, day: number, weather: Skies, draw?: boolean) => void;
  resize: (view: View) => void;
  pointer: (nx: number, ny: number) => void;
  /** How far along the walk the spider itself has got, in stops. In a hurry that is well behind the page. */
  along: () => number;
  /** Whether it stands still at a stop, where the visitor can look around. */
  steady: () => boolean;
  /**
   * Swing round what the scene is about, by so many radians to the side and up. It follows the hand while it is held, and
   * null lets it glide back to where it was. Only at a stop: it also goes back by itself when the walk begins.
   */
  look: (by: { side: number; up: number } | null) => void;
  /**
   * Draws everything there is once, out of sight, so that nothing has to be built or loaded in the middle of a
   * scroll. To be awaited before the first frame, behind the loading screen.
   */
  prepare: () => Promise<void>;
  /** The same for the lamps at the last stop, once the first pictures are there. */
  prepareLamps: () => void;
  /** Sets off what the scene is about, at the place that was clicked. */
  /** `byTap`: nothing can be carried here, so a tap does that as well. */
  click: (nx: number, ny: number, byTap?: boolean) => boolean;
  /** The colour along the top of the window, as the last picture has it. */
  topColour: () => string;
  /** Takes hold of something in the scene at that place, if there is anything. From then on `carry` moves it, until `drop`. */
  grab: (nx: number, ny: number, finger: boolean) => boolean;
  carry: (nx: number, ny: number) => void;
  drop: (moved: boolean) => void;
  /** Whether the mouse is on something that can be taken hold of. */
  loose: () => boolean;
  /** Where the mouse is over the picture, or null. The scene marks what a click there would do. */
  point: (at: readonly [number, number] | null) => void;
  /** There is a finger and no mouse: the mark shows where to tap, until the visitor has done so. */
  touch: (on: boolean) => void;
  /** Whether the mouse is on something that can be clicked. */
  pointed: () => boolean;
  /** The stop where the spider has come to stand, or -1 while it is on its way. */
  stands: () => number;
  /** Where to tap the scene, from -1 to 1 each way, until the visitor has done so. */
  tap: () => { x: number; y: number } | null;
  /** The same as a click, for the button in the caption. */
  play: () => void;
  /** Where the pilot is in the window, from -1 to 1 each way, and how big the cab is as a share of its height. */
  pilot: () => { x: number; y: number; size: number };
  /**
   * Swing round to the pilot, wherever he is, and look him in the face. `room` is the part of the window he
   * should fill: its middle from -1 to 1 each way, and its size as a share of the window. Null goes back.
   */
  focus: (room: Room | null) => void;
  /** How far that move has come, 0 to 1. */
  focused: () => number;
  /** Have the pilot wave. */
  greet: (on: boolean) => void;
  dispose: () => void;
}

export interface Room {
  x: number;
  y: number;
  w: number;
  h: number;
}

const LAST = STOPS.length - 1;
/** The close view of the pilot: seconds there and back, lens, and how much of the cab has to fit, in metres. */
const CLOSE = { there: 1.7, back: 1.25, fov: 27, wide: 1.22, high: 1.04 };
/** For each walk: how far it steps out in front, by when, and from when it comes back in. */
const PASSING = [[0.7, 0.4, 0.6], [2.1, 0.16, 0.45], [2.65, 0.15, 0.7], [2.8, 0.11, 0.6], [2.2, 0.16, 0.6], [2.9, 0.11, 0.45]] as const;
/** Angles to look at him from, off straight ahead. The first that nothing stands in front of is used. */
const ANGLES = [0.34, 0.2, 0.52, 0.08, 0.72];

/** Looking around: how far it goes to either side, and how high and low the camera gets, in radians. */
const PEEK = { side: 1.55, low: 0.035, high: 1.12 };
/** On the jetty it stops short of the posts of the railing, which would fill the picture. */
const PEEK_SIDE = { left: STOPS.map((_, i) => (i === STOP.agents ? 1.12 : PEEK.side)), right: STOPS.map((_, i) => (i === STOP.agents ? 0.86 : PEEK.side)) };
/** The sky is joined up straight behind the usual view, so the picture never quite reaches there. */
const SEAM = 2.85;

/**
 * The picture and what the shots are composed for. The camera looks straight at the middle of the frame, so the picture is
 * made that much larger than the window that the middle of the frame is its own. Only what is in the window gets drawn.
 */
export interface View {
  w: number;
  h: number;
  /** The size of the frame, in the middle of it. */
  frame: { w: number; h: number };
  /** The window, in it. */
  seen: Rect;
  phone: Phone;
  /** Higher than it is wide, with shots of its own. */
  upright: boolean;
}

/** Throws if WebGL is unavailable. */
export function createWorld(view: View, reducedMotion: boolean): World {
  applyCelLight();
  const { w, h } = view;
  const small = Math.min(view.seen.w, view.seen.h) < 600;
  /** Upright windows, phones and side panels included, use the upright framing. */
  let shape = view.frame.w / view.frame.h;
  let flat = view.phone === "flat";
  let mobile = view.upright;
  /** How many times as tall as the frame the whole picture is. */
  let taller = h / view.frame.h;
  /** And how many times as wide. */
  let wider = w / view.frame.w;
  /** The window has another layout now: the next picture is simply there, without anyone walking or swinging round to it. */
  let cut = false;
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  const fog = new THREE.FogExp2(0xffffff, 0.012);
  scene.fog = fog;
  const camera = new THREE.PerspectiveCamera(35, w / h, 0.5, 260);

  // Soft sky-and-ground reflections for the painted metal
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();
  const envGeo = new THREE.SphereGeometry(10, 32, 24);
  {
    const p = envGeo.attributes.position;
    const c = new Float32Array(p.count * 3);
    const col = new THREE.Color();
    const top = new THREE.Color(0xbfdcf2);
    const mid = new THREE.Color(0xffffff);
    const low = new THREE.Color(0x5e6e56);
    for (let i = 0; i < p.count; i++) {
      const y = p.getY(i) / 10;
      col.copy(mid).lerp(y > 0 ? top : low, Math.min(1, Math.abs(y) * (y > 0 ? 1.4 : 5)));
      col.toArray(c, i * 3);
    }
    envGeo.setAttribute("color", new THREE.BufferAttribute(c, 3));
  }
  const envMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(envGeo, envMat));
  const softbox = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 6.6, 6), side: THREE.DoubleSide }));
  softbox.position.set(3, 7, 4);
  softbox.lookAt(0, 0, 0);
  envScene.add(softbox);
  const env = pmrem.fromScene(envScene, 0.02);
  scene.environment = env.texture;
  pmrem.dispose();
  envGeo.dispose();
  envMat.dispose();
  softbox.geometry.dispose();
  softbox.material.dispose();

  const hemi = new THREE.HemisphereLight(0xffffff, 0x888888, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.setScalar(small ? 1024 : 2048);
  Object.assign(sun.shadow.camera, { near: 1, far: 60, left: -11, right: 11, top: 11, bottom: -11 });
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.045;
  sun.shadow.radius = 1.5;
  scene.add(sun, sun.target);
  // Cool edge light that separates the walker from the hills
  const rim = new THREE.DirectionalLight(0xd4ecff, 0.8);
  scene.add(rim, rim.target);

  const blocks = new BlockSet();
  const far = paintBackdrop(renderer, small ? 768 : 1024);
  const shapes = paintClouds(renderer, small ? 320 : 448);
  const sky = createSky(scene, far.texture, shapes.texture);
  const terrain = createTerrain(scene, blocks, small ? "low" : "high");
  const dust = createDust(scene);
  const prints = makePrints(scene);
  const walker = createPixelQuadMech(scene, { calm: reducedMotion, onImpact(x, z, hard) {
      dust.burst(x, z, hard);
      cue(hard < 1 ? "spring" : "land");
    },
    onStep: (x, z, hard) => (prints.press(x, z), cue("step", { loud: 0.85 - 0.35 * hard, on: settled > 0.4 ? "snow" : boardsAt(x, z) !== null ? "boards" : wet > 0.4 ? "wet" : "sand" })),
  });
  const stations = buildStations(scene, blocks, reducedMotion);
  stations.setUpright(mobile);
  const harbour = buildHarbour(scene, blocks, reducedMotion);

  // ── Output ────────────────────────────────────────────────────────────────
  // The spider and what each stop is about are the subject: strong colour and edge lines.
  // Huts and the cabin stay with the background.
  const mark = (o: THREE.Object3D) => {
    if (o.userData.background) return;
    if (o.userData.dots) return void o.traverse((c) => c.layers.enable(DOTS));
    o.layers.enable(BUILT);
    o.children.forEach(mark);
  };
  [walker.root, harbour.root, ...stations.roots].forEach(mark);
  const output = createPixelRenderer(renderer, scene, camera);
  output.setSize(w, h, view.seen);

  // ── State ─────────────────────────────────────────────────────────────────
  const light = makeLight();
  const camPos = new THREE.Vector3();
  const camLook = new THREE.Vector3();
  const wantPos = new THREE.Vector3();
  const wantLook = new THREE.Vector3();
  const ptr = new THREE.Vector2();
  const ptrEase = new THREE.Vector2();
  const ray = new THREE.Raycaster();
  const floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const hit = new THREE.Vector3();
  let elapsed = 0;
  let smooth = -1;
  let day = -1;
  /** How far the lamps are on, 0 to 1. */
  let lampsOn = 0;
  const skies: Skies = { ...CLEAR };
  let settled = 0;
  let wet = 0;
  let drift = 0;
  const strike: Strike = { flash: 0, shape: 1, aside: 0.2 };
  /** Seconds since the last strike, and until the next. */
  let since = 9;
  let next = 3;
  let greeting = false;
  /** The stop it is standing at, or -1 on the way. */
  let now = -1;
  let inviting = false;
  /** The same, but only once it has got there and has its feet on the ground. */
  let stands = -1;
  const mouseAt = new THREE.Vector2();
  let pointing: THREE.Vector2 | null = null;
  let pointed = false;
  let touch = false;
  /** Where the visitor's hand wants the camera, how far it has got, and how fast it is going. */
  let hand: { side: number; up: number } | null = null;
  const peek = { side: 0, up: 0, vSide: 0, vUp: 0 };
  // Close view of the pilot
  let room: Room | null = null;
  let shown: Room = { x: 0, y: 0, w: 1, h: 1 };
  let near = 0;
  let nearing = 0;
  /** Angle off straight ahead, and which way round the camera set off. */
  let side = 0;
  let swing = 0;
  const face = new THREE.Vector3();
  const eye = new THREE.Vector3();
  const aim = new THREE.Vector3();
  const turnOf = (a: number) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;
  /** How far away he fits the room he is given. */
  const closeness = () => {
    const tall = Math.max(CLOSE.high / shown.h, CLOSE.wide / (shown.w * shape));
    return Math.min(7, Math.max(2.2, tall / (2 * Math.tan((CLOSE.fov * Math.PI) / 360))));
  };
  const eyeAt = (azimuth: number, height: number, far: number, out: THREE.Vector3) =>
    out.set(face.x + Math.sin(azimuth) * Math.cos(height) * far, face.y + Math.sin(height) * far, face.z + Math.cos(azimuth) * Math.cos(height) * far);
  const seatAt = () => face.set(walker.position.x, groundHeight(walker.position.x, walker.position.z) + 1.74, walker.position.z);

  /** Picks the side to look from: the one the camera is on already, unless something is in the way. */
  const chooseSide = () => {
    seatAt();
    const from = turnOf(Math.atan2(camera.position.x - face.x, camera.position.z - face.z) - walker.heading);
    const hand = from < 0 ? -1 : 1;
    const far = closeness();
    const clear = (a: number) =>
      [0, 0.32, -0.32].every((beside) => {
        const at = walker.heading + a;
        eyeAt(at, 0.09, far, eye);
        aim.set(face.x + Math.cos(at) * beside, face.y - 0.05, face.z - Math.sin(at) * beside);
        ray.set(aim, eye.sub(aim).normalize());
        ray.near = 0.3;
        ray.far = far;
        return ray.intersectObjects([walker.legs, ...stations.roots], true).length === 0;
      });
    side = ANGLES.flatMap((a) => [a * hand, -a * hand]).find(clear) ?? ANGLES[0] * hand;
    ray.near = 0;
    ray.far = Infinity;
    swing = turnOf(walker.heading + side - (walker.heading + from));
  };
  const seat = new THREE.Vector3();

  const prepare = async () => {
    const hits = new Set(stations.plays.flatMap((p) => p.hits));
    const before: { o: THREE.Object3D; visible: boolean; culled: boolean }[] = [];
    scene.traverse((o) => before.push({ o, visible: o.visible, culled: o.frustumCulled }));
    camera.position.set(0, 3, 9);
    camera.lookAt(0, 1, 0);
    before.forEach(({ o }) => {
      o.visible = !hits.has(o as THREE.Mesh) && !(o instanceof THREE.PointLight);
      o.frustumCulled = false;
    });
    await output.warm();
    if (gone) return;
    before.forEach(({ o, visible, culled }) => {
      o.visible = visible;
      o.frustumCulled = culled;
    });
  };
  /**
   * The lamps at the cabin are only there when it is, and every material has a version for each number of lights. That is
   * as much work again as everything else together, so it is left for when the walk has begun.
   */
  const prepareLamps = () => {
    const lamps: { o: THREE.Object3D; visible: boolean }[] = [];
    scene.traverse((o) => {
      if (!(o instanceof THREE.PointLight)) return;
      for (let up: THREE.Object3D | null = o; up; up = up.parent) {
        lamps.push({ o: up, visible: up.visible });
        up.visible = true;
      }
    });
    output.compile();
    lamps.reverse().forEach(({ o, visible }) => (o.visible = visible));
  };
  let gone = false;
  /** Which stops the visitor has tried. */
  const tried = STOPS.map(() => false);

  const shotPos = new THREE.Vector3();
  const shotLook = new THREE.Vector3();
  const arm = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let wantFov = 40;
  let lens = 40;
  const mistColor = new THREE.Color();
  const white = new THREE.Color(0xffffff);
  const moonlit = new THREE.Color(0x86a3bd);
  let stepBack = 1;
  /** 1 while a leap needs the camera to move quicker than usual. */
  let chase = 0;
  const track = new THREE.Vector3();
  const was = new THREE.Vector3();
  const pace = new THREE.Vector3();
  /** The camera, taken apart: the point it goes along with, and where it stands and looks from there. */
  const camAt = new THREE.Vector3();
  const camOff = new THREE.Vector3();
  const lookOff = new THREE.Vector3();
  let hurry = 0;

  /** Camera for a point on the journey. `raw` keeps moving while `f` rests at a stop. */
  const place = (f: number, raw: number) => {
    const i = Math.min(LAST - 1, Math.floor(f));
    const t = f - i;
    const shotOf = (s: (typeof STOPS)[number]) => (mobile ? s.mobile : s);
    const A = shotOf(STOPS[i]);
    const B = shotOf(STOPS[i + 1]);
    const x0 = stopX(i);
    const x1 = stopX(i + 1);
    const z0 = stopZ(i);
    const z1 = stopZ(i + 1);
    const mix = (a: number[], b: number[], out: THREE.Vector3) =>
      out.set(lerp(x0 + a[0], x1 + b[0], t), lerp(a[1], b[1], t), lerp(z0 + a[2], z1 + b[2], t));
    mix(A.cam, B.cam, wantPos);
    mix(A.look, B.look, wantLook);
    wantFov = lerp(A.fov, B.fov, t);

    // Between stops, hand over to a tracking shot that stays with the spider
    const w = smoothstep(0.02, 0.32, t) * (1 - smoothstep(0.6, 0.94, t));
    if (w > 0) {
      const shot = TRACKING[i];
      // Where the spider really is, not where it is headed, so it never slips out of frame
      const sx = track.x;
      const sz = track.z;
      const far = mobile ? 1.55 : 1;
      // It turns with the road, a little less than the spider does
      const way = -slant(sx) * 0.8;
      shotPos.set(shot.cam[0] * far, shot.cam[1] * far, shot.cam[2] * far).applyAxisAngle(UP, way);
      shotLook.set(shot.look[0], shot.look[1] + (mobile ? 0.6 : flat ? 0.5 : 0), shot.look[2]).applyAxisAngle(UP, way);
      shotPos.x += sx;
      shotPos.z += sz;
      shotLook.x += sx;
      shotLook.z += sz;
      wantPos.lerp(shotPos, w);
      wantLook.lerp(shotLook, w);
      // Rise with a leap, but by less than the spider does, so the height still shows
      wantLook.y += walker.hop * 0.4 * w;
      wantPos.y += walker.hop * 0.15 * w;
      wantFov = lerp(wantFov, shot.fov, w);
    }

    // Swing gently round the subject as you scroll through a stop, and with the pointer
    let turn = (raw - Math.round(raw)) * 0.55 * (1 - w);
    let lift = 0;
    if (!reducedMotion) {
      turn += ptrEase.x * 0.07;
      lift = ptrEase.y * 0.3;
    }
    arm.subVectors(wantPos, wantLook).applyAxisAngle(UP, -turn);
    // Narrow windows step back so nothing falls off the side
    stepBack = flat ? 1.12 + Math.max(0, 1.3 - shape) * 0.75 : mobile ? 1 + Math.max(0, 0.82 - shape) * 1.15 : 1 + Math.max(0, 1.6 - shape) * 0.55;
    arm.multiplyScalar(stepBack);
    wantPos.addVectors(wantLook, arm);
    wantPos.y += lift;
    // Tilt down as far as it takes to have its feet in the picture, with room for the route bar below them
    {
      const [dx, dz] = [wantLook.x - wantPos.x, wantLook.z - wantPos.z];
      const far = Math.hypot(dx, dz);
      const near = ((track.x - wantPos.x) * dx + (track.z - wantPos.z) * dz) / far - 0.9;
      const tilt = Math.atan2(wantLook.y - wantPos.y, far);
      const over = tilt - Math.atan2(-0.1 - wantPos.y, Math.max(1, near)) - (flat ? 0.86 : 0.7) * ((wantFov * Math.PI) / 360);
      if (over > 0) wantLook.y = wantPos.y + Math.tan(tilt - over) * far;
    }
    // Never dip under the hills
    wantPos.y = Math.max(wantPos.y, groundHeight(wantPos.x, wantPos.z) + 0.3);
  };

  /**
   * How far along the journey the spider has actually walked. The camera goes by this rather than by
   * the scroll, so the two always arrive together and the spider never drops out of the picture.
   */
  const walked = (x: number) => {
    let i = 0;
    while (i < LAST - 1 && x > walkTo(i + 1)[0]) i++;
    const a = walkTo(i)[0];
    const b = walkTo(i + 1)[0];
    // The last few steps count as arrived, so the view comes fully to rest
    return i + Math.max(0, Math.min(1, ((x - a) / (b - a) - 0.025) / 0.95));
  };

  const walkTo = (f: number) => {
    const i = Math.min(LAST - 1, Math.floor(f));
    const t = f - i;
    const key = mobile ? "walkerMobile" : "walker";
    const a = STOPS[i][key];
    const b = STOPS[i + 1][key];
    const x = lerp(stopX(i) + a[0], stopX(i + 1) + b[0], t);
    // Step toward the viewer on the way, to pass in front of what stands at each stop. In an upright window it
    // stands further forward to begin with, and has less far to go
    const [out, from, till] = PASSING[i];
    const stands = lerp(a[1], b[1], t);
    const lane = Math.max(stands, lerp(STOPS[i].walker[1], STOPS[i + 1].walker[1], t) + out);
    const z = bend(x) + lerp(stands, lane, smoothstep(0, from, t) * (1 - smoothstep(till, 1, t)));
    // Along the middle of the bridge
    const over = smoothstep(PIER.from - 2, PIER.from + 0.4, x) * (1 - smoothstep(PIER.to - 0.4, PIER.to + 3, x));
    return [x, keepToBoards(x, lerp(z, pierLine(x), over * 0.85))] as const;
  };

  /**
   * Where to make for. With a long way to go that is a place on the road from where a straight leap stays close to it, so
   * that it goes round what stands at the stops, and not over the desk and through the tea.
   */
  const headFor = (f: number, at: number) => {
    if (Math.abs(f - at) < 0.4) return walkTo(f);
    const [x0, z0] = [walker.position.x, walker.position.z];
    for (const reach of [1.2, 1, 0.82, 0.66, 0.5]) {
      const g = at + Math.max(-reach, Math.min(reach, f - at));
      const [x1, z1] = walkTo(g);
      const clear = [0.2, 0.35, 0.5, 0.65, 0.8].every((s) => {
        const [x, z] = walkTo(lerp(at, g, s));
        return Math.abs(lerp(z0, z1, (x - x0) / (x1 - x0 || 1)) - z) < 1.1;
      });
      if (clear || reach === 0.5) return [x1, z1] as const;
    }
    return walkTo(f);
  };

  /** What a click there would land on: the ground at the start, the subject of the scene elsewhere. */
  const found = (nx: number, ny: number): THREE.Vector3 | null => {
    if (now < 0 || room) return null;
    ray.setFromCamera(mouse.set(nx, ny), camera);
    if (now > 0) return ray.intersectObjects(stations.plays[now].hits, false)[0]?.point ?? null;
    // Open ground only: not on the tea, not far off and not right in front of the lens
    if (!ray.ray.intersectPlane(floor, hit)) return null;
    const v = hit.z - bend(hit.x);
    if (v < yardEnd(planX(hit.x)) + 0.6 || v > 4.6) return null;
    const away = Math.hypot(hit.x - camera.position.x, hit.z - camera.position.z) / stepBack;
    if (away < 3.4 || away > 14.5) return null;
    return hit;
  };
  const mouse = new THREE.Vector2();
  /** Which of the things that can be carried is there, or -1. Measured in the picture, with some room for a finger. */
  const handleOn = (nx: number, ny: number, finger: boolean) => {
    const handles = now >= 0 && !room ? stations.plays[now].handles : undefined;
    if (!handles) return -1;
    let best = finger ? 0.15 : 0.1;
    let id = -1;
    for (let i = 0; i < handles.count; i++) {
      const p = handles.at(i, seat);
      if (!p) continue;
      p.project(camera);
      const far = Math.hypot((p.x - nx) * shape, p.y - ny) / (mobile ? 0.7 : 1);
      if (far < best) [best, id] = [far, i];
    }
    return id;
  };
  let handle = -1;
  let carrying: NonNullable<(typeof stations.plays)[number]["handles"]> | null = null;

  return {
    canvas: renderer.domElement,
    prepare,
    prepareLamps,
    frame(dt, progress, clock, weather, draw = true) {
      elapsed += dt;
      const p = Math.max(0, Math.min(1, progress));
      const first = smooth < 0;
      const there = first || cut;
      cut = false;
      if (there) smooth = p;
      smooth += (p - smooth) * Math.min(1, dt * (reducedMotion ? 18 : 10));
      const raw = smooth * LAST;
      const f = holdAtStops(raw);
      const stop = Math.round(f);

      if (there) {
        track.set(walkTo(f)[0], 0, walkTo(f)[1]);
        pace.set(0, 0, 0);
        hurry = chase = 0;
      } else {
        // Aim a touch ahead of the spider, by as much as the camera's own easing trails behind
        arm.subVectors(walker.position, was).divideScalar(Math.max(dt, 1e-3));
        pace.lerp(arm, Math.min(1, dt * 10));
        arm.copy(walker.position).addScaledVector(pace, lerp(0.17, 0.13, chase));
        track.lerp(arm, Math.min(1, dt * 14));
      }
      was.copy(walker.position);
      if (!reducedMotion && !mobile) ptrEase.lerp(ptr, Math.min(1, dt * 3));
      // Set off slightly ahead of the spider and arrive exactly with it
      const at = walked(walker.position.x);
      const lead = lerp(walked(track.x), at, smoothstep(0.25, 0.6, at - Math.min(LAST - 1, Math.floor(at))));
      const seen = there ? f : at;
      place(there ? f : lead, raw);
      // In a hurry it is seen from one side, from a little further off, all the way: views that change with every stop it
      // rushes past would only be confusing
      if (hurry > 0.001) {
        const far = mobile ? 1.5 : 1;
        const [k, back] = [smoothstep(0, 0.6, hurry), pace.x < 0 ? -1 : 1];
        shotPos.set(-0.8 * back * far, 3.4 * far, 10.4 * far).add(track);
        shotLook.set((mobile ? 0.45 : 1.5) * back, flat ? 2.6 : 1.5, -0.6).add(track);
        wantPos.lerp(shotPos, k);
        wantLook.lerp(shotLook, k);
        wantFov = lerp(wantFov, 46, k);
        wantPos.y = Math.max(wantPos.y, groundHeight(wantPos.x, wantPos.z) + 0.8);
      }
      chase += ((walker.leaping ? 1 : 0) - chase) * Math.min(1, dt * (walker.leaping ? 20 : 4));
      // It keeps up with the spider however fast that is, but in a hurry it takes its time over swinging round to the next
      // view, or whole scenes' worth of angles would go by in a second
      const fast = Math.hypot(pace.x, pace.z);
      if (!reducedMotion) {
        // For as long as there is far to go, also while it gathers for the next leap
        const rush = Math.max(smoothstep(11, 24, fast), hurry > 0.3 ? smoothstep(0.35, 0.7, Math.abs(f - at)) : 0);
        hurry += (rush - hurry) * Math.min(1, dt * (rush > hurry ? 12 : 1.6));
      }
      const ease = there ? 1 : Math.min(1, dt * lerp(9, 17, chase));
      const swing = there ? 1 : Math.min(1, dt * lerp(lerp(9, 5.5, smoothstep(5, 10, fast)), 4, hurry));
      camAt.lerp(track, ease);
      camOff.lerp(arm.subVectors(wantPos, track), swing);
      lookOff.lerp(arm.subVectors(wantLook, track), swing);
      camPos.addVectors(camAt, camOff);
      camLook.addVectors(camAt, lookOff);
      camPos.y = Math.max(camPos.y, groundHeight(camPos.x, camPos.z) + 0.3);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      if (now < 0 || room) hand = null;
      // A spring with no bounce in it: close behind the hand, and in no hurry on the way back
      const pull = hand ? 18 : 6.5;
      for (const [k, v] of [["side", "vSide"], ["up", "vUp"]] as const) {
        const by = peek[k] - (hand?.[k] ?? 0);
        const push = peek[v] + pull * by;
        const fade = Math.exp(-pull * dt);
        peek[k] = (hand?.[k] ?? 0) + (by + push * dt) * fade;
        peek[v] = (peek[v] - pull * push * dt) * fade;
      }
      if (Math.abs(peek.side) + Math.abs(peek.up) > 1e-4) {
        arm.subVectors(camPos, camLook);
        const far = arm.length();
        const az = Math.atan2(arm.x, arm.z);
        const el = Math.asin(arm.y / far);
        // It gives way less and less towards the end, instead of stopping dead
        const soft = (x: number, most: number) => most * Math.tanh(x / Math.max(0.05, most));
        const half = Math.atan(Math.tan((lens * Math.PI) / 360) * shape * wider);
        const most = (peek.side > 0 ? PEEK_SIDE.right : PEEK_SIDE.left)[stop];
        const side = peek.side > 0 ? soft(peek.side, Math.min(most, SEAM - half - az)) : soft(peek.side, Math.min(most, SEAM - half + az));
        const up = peek.up > 0 ? soft(peek.up, Math.max(0.05, PEEK.high - el)) : soft(peek.up, Math.max(0.05, el - PEEK.low));
        camera.position.setFromSphericalCoords(far, Math.PI / 2 - el - up, az + side).add(camLook);
        camera.position.y = Math.max(camera.position.y, groundHeight(camera.position.x, camera.position.z) + 0.35);
        camera.lookAt(camLook);
      }
      lens += (wantFov - lens) * swing;
      camera.fov = lens;

      // Closing in on the pilot, on an arc round him rather than straight through whatever is between
      // Changing one's mind halfway slows it down and turns it round, rather than flipping it
      nearing += ((room ? 1 / CLOSE.there : -1 / CLOSE.back) - nearing) * Math.min(1, dt * 9);
      near = reducedMotion ? (room ? 1 : 0) : Math.max(0, Math.min(1, near + nearing * dt));
      if (near === (room ? 1 : 0)) nearing = 0;
      if (near > 0) {
        aim.copy(face);
        seatAt();
        if (near < 1 || room) face.lerpVectors(aim, face, first || reducedMotion ? 1 : Math.min(1, dt * 8));
        const k = near * near * near * (near * (near * 6 - 15) + 10);
        eye.subVectors(camPos, face);
        const far0 = eye.length();
        const az0 = Math.atan2(eye.x, eye.z);
        const up0 = Math.asin(eye.y / far0);
        const az1 = walker.heading + side + ptrEase.x * 0.1;
        // The short way round, and once it has set off, the same way to the end
        let turn = turnOf(az1 - az0);
        if (Math.abs(turn - swing) > Math.PI) turn += Math.sign(swing - turn) * Math.PI * 2;
        const far1 = closeness();
        eyeAt(az0 + turn * k, lerp(up0, 0.09 + ptrEase.y * 0.05, k), far0 * Math.pow(far1 / far0, k), eye);
        eye.y = Math.max(eye.y, groundHeight(eye.x, eye.z) + 0.3);
        camera.position.copy(eye);
        // Look past him, so that he lands in the middle of his room and not of the window
        const tall = far1 * Math.tan((CLOSE.fov * Math.PI) / 360);
        const beside = -shown.x * tall * shape;
        aim.set(face.x + Math.cos(az1) * beside, face.y - 0.08 - shown.y * tall, face.z - Math.sin(az1) * beside);
        // Turn to him early in the move, so he stays in the picture
        aim.lerpVectors(camLook, aim, smoothstep(0, 0.75, k));
        camera.lookAt(aim);
        camera.fov = lerp(lens, CLOSE.fov, k);
      }
      // The lens is meant for the frame, and the picture goes on round it
      camera.fov = (Math.atan(Math.tan((camera.fov * Math.PI) / 360) * taller) * 360) / Math.PI;
      camera.updateProjectionMatrix();

      // Light follows the clock. When that jumps, on the dial or as a laptop wakes, the day runs after it
      if (day < 0) day = clock;
      const behind = ((clock - day + 7.5) % 5) - 2.5;
      day = (day + behind * Math.min(1, dt * 5) + 5) % 5;
      sampleLight(day, light);

      const rainy = weather.rain;
      // The weather changes gradually. Snow takes a while to settle, and longer to go
      SKY_KEYS.forEach((k) => (skies[k] += (weather[k] - skies[k]) * (first ? 1 : Math.min(1, dt * 0.9))));
      settled = first ? weather.ground : settled < weather.ground ? Math.min(weather.ground, settled + dt * 0.22) : Math.max(weather.ground, settled - dt * 0.16);
      // Rain soaks things within seconds. They dry slowly, and under snow they are not wet
      wet = first ? (rainy > 0.05 ? 1 : 0) : rainy > 0.05 ? Math.min(1, wet + dt * 0.3 * (0.4 + rainy)) : Math.max(0, wet - dt * 0.07);
      elements.uSettled.value = settled;
      elements.uLamps.value = smoothstep(0.5, 2.2, light.lamps) * 1.0;
      elements.uWet.value = wet;
      elements.uCover.value = skies.clouds * (1 - skies.fog);
      elements.uRim.value.copy(light.horizon).lerp(light.top, 0.3).multiplyScalar(lerp(0.34, 0.95, light.stars));
      elements.uRaining.value = skies.rain;
      elements.uWind.value = reducedMotion ? 0 : skies.wind;
      elements.uBeat.value = reducedMotion ? 0 : onSteps(elapsed, 8);
      if (!reducedMotion) drift += dt * (0.05 + skies.wind * 0.3);
      since += dt;
      if (skies.storm > 0.6 && since > next) {
        since = 0;
        // Light gets here first
        window.setTimeout(() => gone || cue("thunder"), 700 + Math.random() * 1800);
        next = 7 + Math.random() * 8;
        strike.shape = Math.random() * 90;
        // Mostly right of the middle, clear of the headline
        strike.aside = mobile ? 0.08 + Math.random() * 0.2 : 0.14 + Math.random() * 0.34;
      }
      // One flash with a weaker echo, never a flicker: rapid flashing can harm people
      strike.flash = reducedMotion ? 0 : since < 0.12 ? 1 : since < 0.3 ? 0.25 : since < 0.42 ? 0.6 : since < 0.9 ? 0.6 * (1 - (since - 0.42) / 0.48) : 0;
      const { grey, storm, rain, snow, fog: haar } = skies;
      light.horizon.multiplyScalar((1 - 0.2 * grey) * (1 - 0.45 * storm));
      light.top.lerp(light.horizon, 0.45 * grey);
      light.sunPower *= lerp(1, 0.42, grey) * (1 - 0.25 * storm * (1 - 0.8 * light.stars));
      light.hemi *= lerp(1, 1.3, grey) * (1 - 0.3 * storm * (1 - 0.8 * light.stars));
      light.env *= 1 - 0.35 * storm;
      light.hemi *= 1 + 0.35 * settled * light.stars;
      light.glow *= 1 - grey;
      light.mist += haar * 2.6 + rain * 0.25;
      light.fog += rain * 0.005 + snow * 0.007;
      light.lamps += (grey * 0.25 + storm * 0.5 + haar * 0.3) * (1 - light.stars);

      // Thinner haze when the camera stands further back, so colours stay the same on a phone
      if (mobile) light.fog /= stepBack * stepBack;
      fog.color.copy(light.horizon).lerp(light.top, 0.12 + Math.min(1, light.lamps) * 0.36 * (1 - light.stars));
      fog.density = light.fog;
      hemi.color.copy(light.top).lerp(light.horizon, 0.45);
      hemi.groundColor.copy(light.ground);
      // Little fill light, so shade reads as its own flat tone
      hemi.intensity = light.hemi * lerp(1.3, 2.1, light.stars * light.stars);
      // Nearly white, so the subject keeps its own colours all day
      sun.color.copy(light.sun).lerp(white, 0.5);
      sun.intensity = light.sunPower * lerp(1.36, 1.05, light.stars);
      // Shadows are crisp in the open sun, and hardly there once cloud has closed over it. A few clouds barely matter
      const hard = 1 - smoothstep(0.35, 0.95, Math.max(skies.clouds, skies.grey));
      sun.shadow.intensity = hard;
      sun.shadow.radius = lerp(5, 1.5, hard);
      const tx = Math.round(camLook.x * 8) / 8;
      const tz = Math.round(bend(tx) * 8) / 8;
      sun.target.position.set(tx, 0, tz - 1.5);
      sun.position.copy(light.sunDir).normalize().multiplyScalar(26).add(sun.target.position);
      rim.target.position.set(tx, 0.5, tz);
      rim.position.set(tx + (light.sunDir.x > 0 ? -6 : 6), 5, tz - 8);
      rim.color.copy(light.horizon);
      rim.intensity = 0.5 + light.lamps * 0.35;
      scene.environmentIntensity = light.env * 0.55;
      // The lamps have an eye for the light: off in daylight, and on at dusk or when rain, a storm or fog makes it dark
      const gloom = light.lamps + (skies.rain * 0.3 + skies.fog * 0.2 + skies.snow * 0.2) * (1 - light.stars);
      const wanted = smoothstep(0.47, 0.6, gloom);
      lampsOn = first ? wanted : lampsOn + (wanted - lampsOn) * Math.min(1, dt * 1.8);
      elements.uLamps.value *= lampsOn;
      elements.uLit.value = lampsOn;
      blocks.light(lampsOn, light.lamps);
      blocks.glow.lamp.emissiveIntensity = 0.3 + light.lamps * 0.5;
      blocks.glow.beacon.emissiveIntensity = 0.3 + 0.5 * lampsOn + (Math.sin(elapsed * 3.2) * 0.5 + 0.5) * light.lamps * 1.6;
      walker.pilot.light((1 - light.stars) * (1 - 0.8 * skies.grey), near * 0.3 * Math.max(light.stars, skies.storm * 0.6));
      // The real beam is only for the cabin, where there is something to shine on. Elsewhere it is a pool on the ground, and none
      // at the map, which it would only catch by the rim
      const full = smoothstep(LAST - 0.6, LAST, seen);
      const dark = Math.max(0, light.lamps - 1.5);
      // It is there to walk by. At a stop it is turned down, and the lamps that belong there light what there is to see. Off
      // while the map is read, and in the middle of a leap
      const parked = 1 - smoothstep(0.03, 0.22, Math.abs(seen - Math.round(seen)));
      const shines = Math.min(1, dark) * lerp(1, 0.42, parked) * smoothstep(0.05, 0.35, Math.abs(seen - STOP.robots)) * smoothstep(0.75, 0.0, walker.hop);
      // Its beam only shows where there is something in the air
      walker.setLamp(lampsOn * (0.35 + light.lamps * 0.25 + dark * 0.7), shines * lerp(0.3, 1.35, scatterIn(skies)));
      walker.headlight.intensity = dark * 26 * full;
      elements.uBeam.value.set(walker.position.x, walker.position.z, walker.heading, shines * (1 - full));
      sky.update(light, camera, elapsed, mobile, skies, strike, drift, settled);

      const [wx, wz] = walkTo(f);
      const heading = STOPS[stop].heading;
      if (there) {
        walker.teleport(wx, wz, heading);
        was.copy(walker.position);
      }
      now = Math.abs(f - stop) < 0.09 ? stop : -1;
      const play = stations.plays[stop];
      const job = { play, stop, there: 1 - smoothstep(0.04, 0.3, Math.abs(walked(walker.position.x) - stop)), aside: smoothstep(0, 0.5, near) };
      const [tx1, tz1] = headFor(f, seen);
      walker.setTarget(tx1, tz1);
      walker.update({ dt, elapsed, idleHeading: heading, viewer: camera.position, waving: greeting && !reducedMotion, job });

      dust.update(dt);
      terrain.update(elapsed, light, sun.shadow.intensity);
      prints.update(dt, skies.snow);
      layDrifts(settled);
      harbour.update(elapsed, dt, walker.position.x, walker.position.z);
      // Where the mouse points, or where a finger would go, the scene shows what would happen
      handle = hand || carrying || !pointing ? -1 : handleOn(pointing.x, pointing.y, false);
      stations.plays.forEach((s, i) => s.handles?.over(i === now ? handle : -1));
      if (carrying && now < 0) {
        carrying.drop(false);
        carrying = null;
      }
      const target = hand || carrying || handle >= 0 ? null : pointing ? found(pointing.x, pointing.y) : touch && inviting ? (stations.plays[stop].tap ?? null) : null;
      stations.plays.forEach((s, i) => s.hint(i === now ? target : null));
      pointed = target !== null && pointing !== null;
      // By where the spider is and not by the page, which may be scenes ahead of it: otherwise the bridge would be put away
      // while it is still running across
      stations.update(elapsed, seen, light, dt, walker.hands);
      stands = now >= 0 && job.there > 0.95 ? now : -1;
      inviting = stands >= 0 && !tried[stands] && !room;

      // At the containers the railing is in between. By the spider, so that it is done when it arrives
      dots.uDots.value = 1 - smoothstep(0.1, 0.34, Math.abs(at - STOP.agents));

      if (!draw) return;
      // Fog is a shade lighter than the haze, so the banks show against the hills
      mistColor.copy(light.horizon).lerp(white, 0.35 * (1 - light.stars)).lerp(moonlit, light.stars * light.stars * 0.9);
      camera.updateMatrixWorld();
      const turn = camera.matrixWorld.elements;
      const across = light.sunDir.x * turn[0] + light.sunDir.z * turn[2], away = -(light.sunDir.x * turn[8] + light.sunDir.z * turn[10]);
      // A puddle catches it just inside the edge on that side, so this points the other way
      elements.uGleam.value.set(-across, -away, 0).normalize();
      output.render({ wet, sun: light.sunDir, lit: lampsOn, haze: light.fog, mist: light.mist, mistColor, night: light.stars, time: onSteps(elapsed, 8), day, sky: skies, settled, flash: strike.flash, drift, reach: stepBack * (mobile ? 1.3 : 1), clock: reducedMotion ? 0 : elapsed });
    },
    resize(to) {
      shape = to.frame.w / to.frame.h;
      taller = to.h / to.frame.h;
      wider = to.w / to.frame.w;
      flat = to.phone === "flat";
      if (mobile !== to.upright) cut = true;
      mobile = to.upright;
      stations.setUpright(mobile);
      output.setSize(to.w, to.h, to.seen);
    },
    pointer(nx, ny) {
      ptr.set(nx, ny);
    },
    along: () => walked(walker.position.x),
    steady: () => now >= 0 && !room,
    look(by) {
      hand = by && now >= 0 && !room ? by : null;
    },
    click(nx, ny, byTap = false) {
      const at = found(nx, ny);
      if (!at) return false;
      tried[now] = true;
      visitorActed();
      // Where nothing can be dragged, a tap puts the loose ends in their places first
      if (byTap && stations.plays[now].handles?.mend()) return true;
      stations.plays[now].act(now === STOP.start || now === STOP.robots || now === STOP.clinic ? at : undefined);
      return true;
    },
    topColour: () => output.topColour(),
    grab(nx, ny, finger) {
      const id = handleOn(nx, ny, finger);
      const handles = id >= 0 ? stations.plays[now].handles : undefined;
      if (!handles) return false;
      tried[now] = true;
      visitorActed();
      if (handles.take(id)) carrying = handles;
      return true;
    },
    carry(nx, ny) {
      if (!carrying) return;
      ray.setFromCamera(mouse.set(nx, ny), camera);
      carrying.carry(ray.ray);
    },
    drop(moved) {
      visitorActed();
      carrying?.drop(moved);
      carrying = null;
    },
    loose: () => handle >= 0,
    point(at) {
      pointing = at && mouseAt.set(at[0], at[1]);
    },
    touch(on) {
      touch = on;
    },
    pointed: () => pointed,
    stands: () => stands,
    tap() {
      const at = touch && inviting && !hand && stations.plays[now].tap;
      if (!at) return null;
      seat.copy(at).project(camera);
      return { x: seat.x, y: seat.y };
    },
    play() {
      if (now < 0) return;
      tried[now] = true;
      visitorActed();
      stations.plays[now].act();
    },
    pilot() {
      walker.pilot.head.getWorldPosition(seat);
      const away = seat.distanceTo(camera.position);
      seat.project(camera);
      return { x: seat.x, y: seat.y, size: 0.95 / (2 * away * Math.tan((camera.fov * Math.PI) / 360)) };
    },
    focus(to) {
      if (to) {
        shown = to;
        // On the way back already? Then return by the same way
        if (!room && near < 0.02) chooseSide();
      }
      room = to;
    },
    focused: () => near,
    greet(on) {
      if (on && !greeting) cue("hello");
      greeting = on;
    },
    dispose() {
      gone = true;
      walker.dispose();
      dust.dispose();
      stations.dispose();
      harbour.dispose();
      prints.dispose();
      terrain.dispose();
      sky.dispose();
      far.dispose();
      shapes.dispose();
      env.dispose();
      blocks.dispose();
      output.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
