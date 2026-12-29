import * as THREE from "three";
import { BUILT, createPixelRenderer } from "@/lib/world/pixel-renderer";
import { createDust } from "@/lib/mech/dust";
import { createPixelQuadMech } from "@/lib/mech/quad-mech";
import { buildStations } from "@/lib/mech/stations";
import { holdAtStops, makeLight, sampleLight, STOPS, stopX, TRACKING } from "@/lib/world/journey";
import { applyCelLight } from "@/lib/world/cel";
import { BlockSet, Build } from "@/lib/world/blocks";
import { lerp, onSteps, smoothstep } from "@/lib/world/kit";
import { paintBackdrop } from "@/lib/world/backdrop";
import { elements } from "@/lib/world/elements";
import { createSky, type Strike } from "@/lib/world/sky";
import { createTerrain, groundHeight } from "@/lib/world/terrain";
import { CLEAR, SKY_KEYS, type Skies } from "@/lib/world/weather";

export interface World {
  canvas: HTMLCanvasElement;
  /** Advance and draw one frame. `progress` is 0..1 over the whole scroll, `day` the time from clock.ts, `weather` from weather.ts. */
  frame: (dt: number, progress: number, day: number, weather: Skies, draw?: boolean) => void;
  resize: (w: number, h: number) => void;
  pointer: (nx: number, ny: number) => void;
  /** Sets off what the scene is about, at the place that was clicked. */
  click: (nx: number, ny: number) => void;
  /** Whether a click there would do something. */
  over: (nx: number, ny: number) => boolean;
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
/** Angles to look at him from, off straight ahead. The first that nothing stands in front of is used. */
const ANGLES = [0.34, 0.2, 0.52, 0.08, 0.72];

/** Throws if WebGL is unavailable. */
export function createWorld(w: number, h: number, reducedMotion: boolean): World {
  applyCelLight();
  const small = Math.min(w, h) < 600;
  /** Upright windows, phones and side panels included, use the upright framing. */
  let mobile = w / h < 1.05;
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
  const sky = createSky(scene, far.texture);
  const terrain = createTerrain(scene, blocks, small ? "low" : "high");
  const dust = createDust(scene);
  const walker = createPixelQuadMech(scene, { calm: reducedMotion, onImpact: dust.burst });
  const stations = buildStations(scene, blocks, reducedMotion);
  stations.setUpright(mobile);

  // ── Output ────────────────────────────────────────────────────────────────
  // The spider and what each stop is about are the subject: strong colour and edge lines.
  // Huts and the cabin stay with the background.
  const mark = (o: THREE.Object3D) => {
    if (o.userData.background) return;
    o.layers.enable(BUILT);
    o.children.forEach(mark);
  };
  [walker.root, ...stations.roots].forEach(mark);
  const output = createPixelRenderer(renderer, scene, camera);
  output.setSize(w, h);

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
  let pointed = 0;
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
    const tall = Math.max(CLOSE.high / shown.h, CLOSE.wide / (shown.w * camera.aspect));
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
  /** Which stops the visitor has tried. An arrow points out the others. */
  const tried = STOPS.map(() => false);

  // Ground marker for a click
  const ringGeo = new THREE.RingGeometry(0.24, 0.31, 6);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  scene.add(ring);
  const arrow = new Build(blocks).prism(0.2, 0, 0.3, 4, "gold", [0, 0, 0]).box([0.13, 0.26, 0.13], "gold", [0, 0.26, 0]).build(false);
  mark(arrow);
  scene.add(arrow);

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

  /** Camera for a point on the journey. `raw` keeps moving while `f` rests at a stop. */
  const place = (f: number, raw: number) => {
    const i = Math.min(LAST - 1, Math.floor(f));
    const t = f - i;
    const A = mobile ? STOPS[i].mobile : STOPS[i];
    const B = mobile ? STOPS[i + 1].mobile : STOPS[i + 1];
    const x0 = stopX(i);
    const x1 = stopX(i + 1);
    const mix = (a: number[], b: number[], out: THREE.Vector3) =>
      out.set(lerp(x0 + a[0], x1 + b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t));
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
      shotPos.set(sx + shot.cam[0] * far, shot.cam[1] * far, sz + shot.cam[2] * far);
      shotLook.set(sx + shot.look[0], shot.look[1] + (mobile ? 0.6 : 0), sz + shot.look[2]);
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
    stepBack = mobile ? 1 + Math.max(0, 0.82 - camera.aspect) * 1.15 : 1 + Math.max(0, 1.6 - camera.aspect) * 0.55;
    arm.multiplyScalar(stepBack);
    wantPos.addVectors(wantLook, arm);
    wantPos.y += lift;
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
    // Swing toward the viewer on the way, to pass in front of each station
    const swing = Math.sin(t * Math.PI) * (i === 0 ? 0.6 : 2.4);
    return [
      lerp(stopX(i) + a[0], stopX(i + 1) + b[0], t),
      lerp(a[1], b[1], t) + swing,
    ] as const;
  };

  /** What a click there would land on: the ground at the start, the subject of the scene elsewhere. */
  const found = (nx: number, ny: number): THREE.Vector3 | null => {
    if (now < 0 || room) return null;
    ray.setFromCamera(mouse.set(nx, ny), camera);
    if (now > 0) return ray.intersectObjects(stations.plays[now].hits, false)[0]?.point ?? null;
    // The camera is close to the ground, so a click just over the horizon still means the ground
    const { origin, direction } = ray.ray;
    if (direction.y > 0.05) return null;
    if (!ray.ray.intersectPlane(floor, hit) || hit.z < -4) hit.copy(direction).multiplyScalar((-4 - origin.z) / direction.z).add(origin);
    // As far as the open ground goes
    hit.x = Math.max(mobile ? -2.4 : -5.2, Math.min(mobile ? 2.4 : 4.6, hit.x));
    hit.z = Math.max(-4.2, Math.min(mobile ? 3 : -0.2, hit.z));
    return hit;
  };
  const mouse = new THREE.Vector2();

  return {
    canvas: renderer.domElement,
    frame(dt, progress, clock, weather, draw = true) {
      elapsed += dt;
      const p = Math.max(0, Math.min(1, progress));
      const first = smooth < 0;
      if (first) smooth = p;
      smooth += (p - smooth) * Math.min(1, dt * (reducedMotion ? 18 : 6));
      const raw = smooth * LAST;
      const f = holdAtStops(raw);
      const stop = Math.round(f);

      if (first) track.set(walkTo(f)[0], 0, walkTo(f)[1]);
      else {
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
      place(first ? f : lead, raw);
      if (first) {
        camPos.copy(wantPos);
        camLook.copy(wantLook);
        lens = wantFov;
      }
      chase += ((walker.leaping ? 1 : 0) - chase) * Math.min(1, dt * (walker.leaping ? 20 : 4));
      const ease = first ? 1 : Math.min(1, dt * lerp(9, 17, chase));
      camPos.lerp(wantPos, ease);
      camLook.lerp(wantLook, ease);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      lens += (wantFov - lens) * ease;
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
        const beside = -shown.x * tall * camera.aspect;
        aim.set(face.x + Math.cos(az1) * beside, face.y - 0.08 - shown.y * tall, face.z - Math.sin(az1) * beside);
        // Turn to him early in the move, so he stays in the picture
        aim.lerpVectors(camLook, aim, smoothstep(0, 0.75, k));
        camera.lookAt(aim);
        camera.fov = lerp(lens, CLOSE.fov, k);
      }
      camera.updateProjectionMatrix();

      // Light follows the clock. When that jumps, on the dial or as a laptop wakes, the day runs after it
      if (day < 0) day = clock;
      const behind = ((clock - day + 7.5) % 5) - 2.5;
      day = (day + behind * Math.min(1, dt * 5) + 5) % 5;
      sampleLight(day, light);

      const rainy = weather.rain;
      // The weather changes gradually. Snow takes a while to settle, and longer to go
      SKY_KEYS.forEach((k) => (skies[k] += (weather[k] - skies[k]) * (first ? 1 : Math.min(1, dt * 0.9))));
      if (weather.snow > 0.05) settled = first ? 1 : Math.min(1, settled + dt * 0.22);
      else settled = Math.max(0, settled - dt * 0.16);
      // Rain soaks things within seconds. They dry slowly, and under snow they are not wet
      wet = first ? (rainy > 0.05 ? 1 : 0) : rainy > 0.05 ? Math.min(1, wet + dt * 0.3 * (0.4 + rainy)) : Math.max(0, wet - dt * 0.07);
      elements.uSettled.value = settled;
      elements.uWet.value = wet;
      elements.uRaining.value = skies.rain;
      elements.uWind.value = reducedMotion ? 0 : skies.wind;
      elements.uBeat.value = reducedMotion ? 0 : onSteps(elapsed, 8);
      if (!reducedMotion) drift += dt * (0.05 + skies.wind * 0.3);
      since += dt;
      if (skies.storm > 0.6 && !reducedMotion && since > next) {
        since = 0;
        next = 7 + Math.random() * 8;
        strike.shape = Math.random() * 90;
        // Mostly right of the middle, clear of the headline
        strike.aside = mobile ? 0.08 + Math.random() * 0.2 : 0.14 + Math.random() * 0.34;
      }
      // One flash with a weaker echo, never a flicker: rapid flashing can harm people
      strike.flash = since < 0.12 ? 1 : since < 0.3 ? 0.25 : since < 0.42 ? 0.6 : since < 0.9 ? 0.6 * (1 - (since - 0.42) / 0.48) : 0;
      const { grey, storm, rain, snow, fog: haar } = skies;
      light.horizon.multiplyScalar((1 - 0.2 * grey) * (1 - 0.45 * storm));
      light.top.lerp(light.horizon, 0.45 * grey);
      light.sunPower *= lerp(1, 0.42, grey) * (1 - 0.25 * storm);
      light.hemi *= lerp(1, 1.3, grey) * (1 - 0.3 * storm);
      light.env *= 1 - 0.35 * storm;
      light.glow *= 1 - grey;
      light.mist += haar * 2.6 + rain * 0.25;
      light.fog += rain * 0.005 + snow * 0.007;
      light.lamps += (grey * 0.25 + storm * 0.5 + haar * 0.3) * (1 - light.stars);

      // Thinner haze when the camera stands further back, so colours stay the same on a phone
      if (mobile) light.fog /= stepBack * stepBack;
      fog.color.copy(light.horizon).lerp(light.top, 0.12 + Math.min(1, light.lamps) * 0.36);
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
      sun.target.position.set(tx, 0, -1.5);
      sun.position.copy(light.sunDir).normalize().multiplyScalar(26).add(sun.target.position);
      rim.target.position.set(tx, 0.5, 0);
      rim.position.set(tx + (light.sunDir.x > 0 ? -6 : 6), 5, -8);
      rim.color.copy(light.horizon);
      rim.intensity = 0.5 + light.lamps * 0.35;
      scene.environmentIntensity = light.env * 0.55;
      blocks.glow.lamp.emissiveIntensity = 0.3 + light.lamps * 0.5;
      blocks.glow.window.emissiveIntensity = Math.max(0, light.lamps - 0.35) * 0.4;
      blocks.glow.beacon.emissiveIntensity = 0.8 + (Math.sin(elapsed * 3.2) * 0.5 + 0.5) * light.lamps * 1.6;
      walker.setLamp(0.35 + light.lamps * 0.25);
      walker.pilot.size((0.38 * renderer.domElement.height) / (2 * camera.position.distanceTo(walker.pilot.head.getWorldPosition(seat)) * Math.tan((camera.fov * Math.PI) / 360)));
      walker.pilot.light((1 - light.stars) * (1 - 0.8 * skies.grey), near * 0.3 * Math.max(light.stars, skies.storm * 0.6));
      // Full beam only at the cabin. On open ground it would be one big orange patch
      walker.headlight.intensity = Math.max(0, light.lamps - 1.5) * lerp(7, 44, smoothstep(3.4, 4, f));
      sky.update(light, camera, elapsed, mobile, skies, strike, drift, settled);

      const [wx, wz] = walkTo(f);
      const heading = STOPS[stop].heading;
      if (first) walker.teleport(wx, wz, heading);
      now = Math.abs(f - stop) < 0.05 ? stop : -1;
      const play = stations.plays[stop];
      const job = { play, stop, there: 1 - smoothstep(0.04, 0.3, Math.abs(walked(walker.position.x) - stop)), aside: smoothstep(0, 0.5, near) };
      walker.setTarget(wx, wz);
      walker.update({ dt, elapsed, idleHeading: heading, viewer: camera.position, waving: greeting && !reducedMotion, job });

      dust.update(dt);
      terrain.update(elapsed, light, sun.shadow.intensity);
      stations.update(elapsed, f, light, dt, walker.hands);
      // The start is kept quiet: the button in the caption says enough there
      const inviting = now > 0 && !tried[now] && !room && job.there > 0.95;
      pointed += ((inviting ? 1 : 0) - pointed) * Math.min(1, dt * 8);
      arrow.visible = pointed > 0.02;
      if (arrow.visible) {
        const beat = reducedMotion ? 0 : onSteps(elapsed, 12);
        arrow.position.copy(play.marker);
        arrow.position.y += Math.abs(Math.sin(beat * 3)) * 0.22;
        arrow.rotation.y = beat * 1.2;
        arrow.scale.setScalar(pointed * (mobile ? 1.35 : 1));
      }

      if (ringMat.opacity > 0.01) {
        ringMat.opacity = Math.max(0, ringMat.opacity - dt * 1.1);
        ring.scale.setScalar(1 + (0.9 - ringMat.opacity) * 1.6);
      }

      if (!draw) return;
      // Fog is a shade lighter than the haze, so the banks show against the hills
      mistColor.copy(light.horizon).lerp(white, 0.35 * (1 - light.stars)).lerp(moonlit, light.stars * light.stars * 0.9);
      output.render({ haze: light.fog, mist: light.mist, mistColor, night: light.stars, time: onSteps(elapsed, 8), day, sky: skies, settled, flash: strike.flash, drift, reach: stepBack * (mobile ? 1.3 : 1), clock: reducedMotion ? 0 : elapsed });
    },
    resize(nw, nh) {
      mobile = nw / nh < 1.05;
      stations.setUpright(mobile);
      output.setSize(nw, nh);
    },
    pointer(nx, ny) {
      ptr.set(nx, ny);
    },
    click(nx, ny) {
      const at = found(nx, ny);
      if (!at) return;
      tried[now] = true;
      stations.plays[now].act(now === 0 || now === 3 ? at : undefined);
      if (now) return;
      ring.position.set(at.x, groundHeight(at.x, at.z) + 0.04, at.z);
      ringMat.opacity = 0.9;
    },
    over: (nx, ny) => found(nx, ny) !== null,
    play() {
      if (now < 0) return;
      tried[now] = true;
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
      greeting = on;
    },
    dispose() {
      walker.dispose();
      dust.dispose();
      stations.dispose();
      terrain.dispose();
      sky.dispose();
      far.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      env.dispose();
      blocks.dispose();
      output.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
