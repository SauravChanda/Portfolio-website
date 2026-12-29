import * as THREE from "three";
import { BUILT, createPixelRenderer } from "@/lib/world/pixel-renderer";
import { createDust } from "@/lib/mech/dust";
import { createPixelQuadMech } from "@/lib/mech/quad-mech";
import { buildStations } from "@/lib/mech/stations";
import { holdAtStops, makeLight, sampleLight, STOPS, stopX, TRACKING } from "@/lib/world/journey";
import { applyCelLight } from "@/lib/world/cel";
import { BlockSet } from "@/lib/world/blocks";
import { lerp, onSteps, smoothstep } from "@/lib/world/kit";
import { createSky, type Strike } from "@/lib/world/sky";
import { createTerrain, groundHeight } from "@/lib/world/terrain";
import { CLEAR, SKY_KEYS, type Skies } from "@/lib/world/weather";

export interface World {
  canvas: HTMLCanvasElement;
  /** Advance and draw one frame. `progress` is 0..1 over the whole scroll, `day` the time from clock.ts, `weather` from weather.ts. */
  frame: (dt: number, progress: number, day: number, weather: Skies, draw?: boolean) => void;
  resize: (w: number, h: number) => void;
  pointer: (nx: number, ny: number) => void;
  /** Returns what was clicked, so the page can respond. */
  click: (nx: number, ny: number) => "map" | "ground" | null;
  dispose: () => void;
}

const LAST = STOPS.length - 1;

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
  const sky = createSky(scene);
  const terrain = createTerrain(scene, blocks, small ? "low" : "high");
  const dust = createDust(scene);
  const walker = createPixelQuadMech(scene, { calm: reducedMotion, onImpact: dust.burst });
  const stations = buildStations(scene, blocks);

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
  let drift = 0;
  const strike: Strike = { flash: 0, shape: 1, aside: 0.2 };
  /** Seconds since the last strike, and until the next. */
  let since = 9;
  let next = 3;
  let steered: { stop: number; x: number; z: number } | null = null;

  // Ground marker for click-to-walk
  const ringGeo = new THREE.RingGeometry(0.24, 0.31, 6);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false });
  const ring = new THREE.Mesh(ringGeo, ringMat);
  scene.add(ring);

  const shotPos = new THREE.Vector3();
  const shotLook = new THREE.Vector3();
  const arm = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  let wantFov = 40;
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
      place(steered || first ? f : lead, raw);
      if (first) {
        camPos.copy(wantPos);
        camLook.copy(wantLook);
        camera.fov = wantFov;
      }
      chase += ((walker.leaping ? 1 : 0) - chase) * Math.min(1, dt * (walker.leaping ? 20 : 4));
      const ease = first ? 1 : Math.min(1, dt * lerp(9, 17, chase));
      camPos.lerp(wantPos, ease);
      camLook.lerp(wantLook, ease);
      camera.position.copy(camPos);
      camera.lookAt(camLook);
      camera.fov += (wantFov - camera.fov) * ease;
      camera.updateProjectionMatrix();

      // Light follows the clock. When that jumps, on the dial or as a laptop wakes, the day runs after it
      if (day < 0) day = clock;
      const behind = ((clock - day + 7.5) % 5) - 2.5;
      day = (day + behind * Math.min(1, dt * 5) + 5) % 5;
      sampleLight(day, light);

      // The weather changes gradually. Snow takes a while to settle, and longer to go
      SKY_KEYS.forEach((k) => (skies[k] += (weather[k] - skies[k]) * (first ? 1 : Math.min(1, dt * 0.9))));
      if (weather.snow > 0.05) settled = first ? 1 : Math.min(1, settled + dt * 0.22);
      else settled = Math.max(0, settled - dt * 0.16);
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
      light.flurries = light.aurora * Math.max(0, 1 - skies.clouds * 1.4);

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
      // Full beam only at the cabin. On open ground it would be one big orange patch
      walker.headlight.intensity = Math.max(0, light.lamps - 1.5) * lerp(7, 44, smoothstep(3.4, 4, f));
      sky.update(light, camera, elapsed, mobile, skies, strike, drift);

      if (steered && Math.abs(f - steered.stop) > 0.02) steered = null;
      const [wx, wz] = steered ? [steered.x, steered.z] : walkTo(f);
      const heading = STOPS[stop].heading;
      if (first) walker.teleport(wx, wz, heading);
      walker.setTarget(wx, wz);
      walker.update({ dt, elapsed, idleHeading: heading });

      dust.update(dt);
      terrain.update(elapsed, light, camera.position.x, skies);
      stations.update(elapsed, f, light);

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
      output.setSize(nw, nh);
    },
    pointer(nx, ny) {
      ptr.set(nx, ny);
    },
    click(nx, ny) {
      ray.setFromCamera(new THREE.Vector2(nx, ny), camera);
      const f = holdAtStops(Math.max(0, smooth) * LAST);
      if (Math.abs(f - 3) < 0.05) {
        const m = ray.intersectObject(stations.mapHitMesh, false)[0];
        if (m) {
          if (m.uv) stations.addMapWaypoint(m.uv.x, m.uv.y);
          steered = { stop: 3, x: m.point.x, z: m.point.z };
          return "map";
        }
      }
      if (f < 0.05 && ray.ray.intersectPlane(floor, hit) && hit.z > -6) {
        const x = Math.max(-3.2, Math.min(2.4, hit.x));
        const z = Math.max(-1.6, Math.min(2.4, hit.z));
        steered = { stop: 0, x, z };
        ring.position.set(x, 0.04, z);
        ringMat.opacity = 0.9;
        return "ground";
      }
      return null;
    },
    dispose() {
      walker.dispose();
      dust.dispose();
      stations.dispose();
      terrain.dispose();
      sky.dispose();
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
