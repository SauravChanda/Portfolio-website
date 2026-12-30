import { footing, keepToBoards, wayOver } from "@/lib/world/pier";
import { lightShaft } from "@/lib/world/shaft";
import * as THREE from "three";
import { createArms } from "@/lib/mech/arms";
import { reach, type Hands, type Play } from "@/lib/world/play";
import { createPilot, type Pilot } from "@/lib/mech/pilot";
import { createMechPixelTextures } from "@/lib/mech/pixel-textures";
import { onSteps, smoothstep } from "@/lib/world/kit";
import { groundHeight } from "@/lib/world/terrain";

const UP = new THREE.Vector3(0, 1, 0);

interface MechLeg {
  diagonalGroup: 0 | 1;
  hipOffsetLocal: THREE.Vector3;
  restFootLocal: THREE.Vector3;
  currentFootWorld: THREE.Vector3;
  stepStartWorld: THREE.Vector3;
  stepTargetWorld: THREE.Vector3;
  isStepping: boolean;
  stepProgress: number;
  hipHub: THREE.Mesh;
  femurStrut: THREE.Mesh;
  kneeHub: THREE.Mesh;
  tibiaGroup: THREE.Group;
  ankleHub: THREE.Mesh;
  footBoot: THREE.Mesh;
}

/** What the arms are up to: which stop it is at, how much it is there, and whether they should keep out of the way. */
export interface Job {
  stop: number;
  there: number;
  aside: number;
  play: Play;
}

export interface QuadMechController {
  bodyGroup: THREE.Group;
  /** Body and legs together. */
  root: THREE.Group;
  position: THREE.Vector3;
  /** Which way it faces, turned about the vertical from +Z. */
  readonly heading: number;
  /** Just the legs, which can stand between the pilot and a camera. */
  legs: THREE.Object3D;
  /** How far off the ground it is, in a leap. */
  readonly hop: number;
  /** True from the crouch before a leap until it lands. */
  readonly leaping: boolean;
  pilot: Pilot;
  /** Where its claws are in the world. */
  hands: Hands;
  /** Beam from the front lamp. Off by day. */
  headlight: THREE.SpotLight;
  /** How bright the lamp itself is, and how much of its beam shows in the air. */
  setLamp: (glow: number, beam: number) => void;
  teleport: (x: number, z: number, heading: number) => void;
  setTarget: (x: number, z: number, clampLocal?: boolean) => void;
  setDemoWalk: (enabled: boolean) => void;
  /** `viewer` is where the camera is, so the pilot can look back at it. */
  update: (params: { dt: number; elapsed: number; idleHeading?: number; viewer?: THREE.Vector3; waving?: boolean; job?: Job }) => void;
  dispose: () => void;
}

const FEMUR_LEN = 0.88;
const TIBIA_LEN = 1.18;
const LEG_REACH = (FEMUR_LEN + TIBIA_LEN) * 0.97;

/**
 * Three gears, as an animal has, because no single gait looks right at every speed:
 *  - walk: one diagonal pair at a time, feet placed when they fall behind
 *  - run: a steady stride with a moment off the ground, feet planted ahead of the body
 *  - leap: further than it could run in time, so it crouches, springs and lands
 */
const RUN_FROM = 2.4;
/** Fastest the legs can honestly carry it: beyond this the feet would have to slide. */
const RUN_MAX = 10.5;
/** How far a planted foot may travel under the body before it has to lift. */
const STROKE = 1.35;
const BRAKE = 20;
const LEAP_FROM = 8.5;
const LEAP_MAX = 24;
const CROUCH = 0.14;
const GRAVITY = 25;

interface Leap {
  /** Seconds since it began. The crouch comes first, then `air` seconds of flight. */
  t: number;
  crouch: number;
  air: number;
  flying: boolean;
  from: THREE.Vector3;
  to: THREE.Vector3;
  /** Where to, if that is only a place on the way. */
  via: readonly [number, number] | null;
}
const BODY_RIDE_H = 0.92;
/** The cage was built around an empty seat. This much higher, and there is room for a head. */
const HEADROOM = 0.15;

/**
 * Low-poly 4-legged spider mech with real 2-bone analytical IK: olive armor hull, steel roll-cage,
 * tangerine cockpit seat, side leather satchel with brass buckle, glowing square headlight,
 * tall swaying radio antenna, and 4 chunky shield-armored legs with bolted gear hinges.
 */
export interface QuadMechOptions {
  /** For visitors who ask for less motion: no running or leaping between stops. */
  calm?: boolean;
  /** Called when it springs off the ground (0.6) and when it lands (1). */
  onImpact?: (x: number, z: number, strength: number) => void;
  /** Called when a foot comes down. */
  onStep?: (x: number, z: number, hard: number) => void;
}

export function createPixelQuadMech(scene: THREE.Scene, { calm = false, onImpact, onStep }: QuadMechOptions = {}): QuadMechController {
  const textures = createMechPixelTextures();
  const bodyGroup = new THREE.Group();
  const legsGroup = new THREE.Group();
  const root = new THREE.Group();
  root.add(bodyGroup, legsGroup);
  scene.add(root);

  const makeMat = (
    map: THREE.CanvasTexture,
    opts?: { roughness?: number; metalness?: number; emissive?: number; emissiveIntensity?: number }
  ) =>
    new THREE.MeshStandardMaterial({
      map,
      roughness: opts?.roughness ?? 0.82,
      metalness: opts?.metalness ?? 0.08,
      emissive: opts?.emissive ? new THREE.Color(opts.emissive) : new THREE.Color(0x000000),
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
    });

  const hullFrontMat = makeMat(textures.hullFront);
  const hullSideMat = makeMat(textures.hullSide);
  const hullTopMat = makeMat(textures.hullTop);
  const legShieldMat = makeMat(textures.legShield);
  const gearHubMat = makeMat(textures.gearHub, { roughness: 0.72, metalness: 0.18 });
  const steelMat = makeMat(textures.steelBeam, { roughness: 0.65, metalness: 0.22 });
  const satchelMat = makeMat(textures.satchel, { roughness: 0.85, metalness: 0.05 });
  const seatMat = makeMat(textures.seat, { roughness: 0.88 });
  const headlightMat = makeMat(textures.headlight, {
    roughness: 0.4,
    emissive: 0xfff0d4,
    emissiveIntensity: 0.45,
  });
  const bootMat = makeMat(textures.footBoot, { roughness: 0.88 });
  const darkInteriorMat = new THREE.MeshStandardMaterial({ color: 0x3b3928, roughness: 0.92 });
  const antennaMat = new THREE.MeshStandardMaterial({ color: 0x8a7659, roughness: 0.85 });

  // ── 1. MAIN ARMORED HULL CHASSIS (+Z = forward) ──────────────────────────
  const hullGeo = new THREE.BoxGeometry(1.18, 0.56, 1.24);
  const hullMaterials = [
    hullSideMat, // +X right
    hullSideMat, // -X left
    hullTopMat, // +Y top
    darkInteriorMat, // -Y bottom
    hullFrontMat, // +Z front
    hullFrontMat, // -Z back
  ];
  const hullBase = new THREE.Mesh(hullGeo, hullMaterials);
  hullBase.position.y = 0.08;
  bodyGroup.add(hullBase);

  // Recessed cockpit well deck + side armored trim walls
  const cockpitWell = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.86), darkInteriorMat);
  cockpitWell.position.set(0, 0.34, -0.02);
  bodyGroup.add(cockpitWell);

  // Bright Tangerine Ribbed Pilot Seat inside open cockpit
  const seatBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.14), seatMat);
  seatBack.position.set(0, 0.62, -0.26);
  seatBack.rotation.x = -0.18;
  bodyGroup.add(seatBack);

  const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.38), seatMat);
  seatCushion.position.set(0, 0.4, -0.06);
  bodyGroup.add(seatCushion);

  // Small cockpit console dashboard & control stick in front of seat
  const dash = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.18, 0.18), darkInteriorMat);
  dash.position.set(0, 0.44, 0.34);
  dash.rotation.x = -0.35;
  bodyGroup.add(dash);

  // A lever for each arm
  const levers = [-1, 1].map((side) => {
    const lever = new THREE.Group();
    lever.position.set(side * 0.14, 0.4, 0.155);
    const rod = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.05), steelMat);
    rod.position.y = 0.12;
    lever.add(rod);
    bodyGroup.add(lever);
    return lever;
  });

  const pilot = createPilot();
  bodyGroup.add(pilot.group);

  // ── 2. WEATHERED STEEL ROLL-CAGE & OLIVE CANOPY ROOF ─────────────────────
  const cageGroup = new THREE.Group();
  // Front angled windshield A-pillars
  [-0.44, 0.44].forEach((x) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.72 + HEADROOM, 0.09), steelMat);
    pillar.position.set(x, 0.66 + HEADROOM / 2, 0.38);
    pillar.rotation.x = -0.36;
    cageGroup.add(pillar);
  });
  // Upper front windshield crossbar + central latch block
  const frontBar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.1, 0.11), steelMat);
  frontBar.position.set(0, 0.98 + HEADROOM, 0.22);
  cageGroup.add(frontBar);

  const latch = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.14), gearHubMat);
  latch.position.set(0, 0.99 + HEADROOM, 0.24);
  cageGroup.add(latch);

  // Lower windshield sill bar
  const sillBar = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.09, 0.1), steelMat);
  sillBar.position.set(0, 0.38, 0.52);
  cageGroup.add(sillBar);

  // Rear roll-bar hoop behind pilot seat
  [-0.38, 0.38].forEach((x) => {
    const rPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.64 + HEADROOM, 0.08), steelMat);
    rPost.position.set(x, 0.66 + HEADROOM / 2, -0.46);
    cageGroup.add(rPost);
  });
  const rearBar = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.09, 0.09), steelMat);
  rearBar.position.set(0, 0.96 + HEADROOM, -0.46);
  cageGroup.add(rearBar);

  // Flat olive armor canopy roof connecting front & rear bars
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.74), hullTopMat);
  canopyRoof.position.set(0, 1.0 + HEADROOM, -0.15);
  cageGroup.add(canopyRoof);
  bodyGroup.add(cageGroup);

  // ── 3. FRONT SQUARE HEADLIGHT + SIDE LEATHER SATCHEL + SWAYING ANTENNA ───
  const lampHousing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.2), steelMat);
  lampHousing.position.set(0, 0.09, 0.66);
  bodyGroup.add(lampHousing);

  const lampLens = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.04), headlightMat);
  lampLens.position.set(0, 0.09, 0.76);
  bodyGroup.add(lampLens);

  const headlight = new THREE.SpotLight(0xffe0a6, 0, 11, 0.5, 0.75, 1.3);
  headlight.position.set(0, 0.09, 0.84);
  headlight.target.position.set(0, -0.8, 4.2);
  bodyGroup.add(headlight, headlight.target);
  // Down to the ground a few steps ahead
  const shaft = lightShaft(3.7, 0.13, 0.78);
  shaft.mesh.position.set(0, 0.09, 0.79);
  shaft.mesh.rotation.x = 0.3;
  bodyGroup.add(shaft.mesh);

  // Rust-brown leather satchel strapped to the left (-X) side of the hull!
  const satchelBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.46, 0.52), [
    satchelMat,
    satchelMat,
    satchelMat,
    satchelMat,
    satchelMat,
    satchelMat,
  ]);
  satchelBox.position.set(-0.66, 0.1, -0.02);
  bodyGroup.add(satchelBox);

  // Tall rear radio whip antenna with subtle spring inertia
  const antennaPivot = new THREE.Group();
  antennaPivot.position.set(-0.36, 0.38, -0.56);
  const antBase = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.12), gearHubMat);
  antBase.position.y = 0.06;
  antennaPivot.add(antBase);
  const antMast = new THREE.Mesh(new THREE.BoxGeometry(0.055, 1.38, 0.055), antennaMat);
  antMast.position.y = 0.78;
  antennaPivot.add(antMast);
  bodyGroup.add(antennaPivot);

  // Two arms at the front, with claws
  const arms = createArms({ steel: steelMat, gear: gearHubMat, shield: legShieldMat }, calm);
  bodyGroup.add(arms.group);

  bodyGroup.traverse((c) => {
    if (c instanceof THREE.Mesh) {
      c.castShadow = true;
      c.receiveShadow = true;
    }
  });
  shaft.mesh.castShadow = false;
  // The edge of the roof's shadow would run right across his face
  pilot.head.traverse((c) => (c.receiveShadow = false));

  // ── 4. FOUR ARMORED QUAD-MECH LEGS (Analytical 2-Bone IK + Diagonal Gait) ─
  // Positioned at the 4 corners (±45°, ±135°) matching the iconic chunky spider-walker stance!
  const legDefs: { angleDeg: number; diag: 0 | 1 }[] = [
    { angleDeg: 45, diag: 0 }, // Front-Right
    { angleDeg: -135, diag: 0 }, // Rear-Left
    { angleDeg: -45, diag: 1 }, // Front-Left
    { angleDeg: 135, diag: 1 }, // Rear-Right
  ];

  const hubGeo = new THREE.BoxGeometry(0.26, 0.26, 0.26);
  const femurGeo = new THREE.BoxGeometry(0.15, 1, 0.18);
  const innerTibiaGeo = new THREE.BoxGeometry(0.14, 1, 0.16);
  const shieldPlateGeo = new THREE.BoxGeometry(0.38, 0.92, 0.14);
  const ankleGeo = new THREE.BoxGeometry(0.22, 0.22, 0.24);
  const bootGeo = new THREE.BoxGeometry(0.26, 0.2, 0.3);

  const legs: MechLeg[] = legDefs.map((def) => {
    const rad = (def.angleDeg * Math.PI) / 180;
    const hipR = 0.64;
    const footR = 1.48;
    const hipOffsetLocal = new THREE.Vector3(Math.sin(rad) * hipR, -0.02, Math.cos(rad) * hipR);
    const restFootLocal = new THREE.Vector3(Math.sin(rad) * footR, 0, Math.cos(rad) * footR);

    const hipHub = new THREE.Mesh(hubGeo, gearHubMat);
    const femurStrut = new THREE.Mesh(femurGeo, steelMat);
    const kneeHub = new THREE.Mesh(hubGeo, gearHubMat);

    // Armored Tibia assembly: structural strut + chunky angled outer olive armor shield plate!
    const tibiaGroup = new THREE.Group();
    const innerStrut = new THREE.Mesh(innerTibiaGeo, steelMat);
    tibiaGroup.add(innerStrut);
    const outerShield = new THREE.Mesh(shieldPlateGeo, legShieldMat);
    outerShield.position.set(0, 0.04, 0.11); // Mounted proudly on outer face of the leg!
    tibiaGroup.add(outerShield);

    const ankleHub = new THREE.Mesh(ankleGeo, gearHubMat);
    const footBoot = new THREE.Mesh(bootGeo, bootMat);

    [hipHub, femurStrut, kneeHub, tibiaGroup, ankleHub, footBoot].forEach((obj) => {
      obj.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      legsGroup.add(obj);
    });

    return {
      diagonalGroup: def.diag,
      hipOffsetLocal,
      restFootLocal,
      currentFootWorld: new THREE.Vector3(),
      stepStartWorld: new THREE.Vector3(),
      stepTargetWorld: new THREE.Vector3(),
      isStepping: false,
      stepProgress: 0,
      hipHub,
      femurStrut,
      kneeHub,
      tibiaGroup,
      ankleHub,
      footBoot,
    };
  });

  const hands: Hands = { left: new THREE.Vector3(), right: new THREE.Vector3(), body: new THREE.Vector3(), heading: 0 };
  /** What the pilot is looking at. */
  const gaze = new THREE.Vector3();
  const reaches = [reach(), reach()] as const;
  const dirs: (THREE.Vector3 | undefined)[] = [undefined, undefined];

  // Scratch vectors (zero GC allocations)
  const tmpHip = new THREE.Vector3();
  const tmpIdeal = new THREE.Vector3();
  const tmpFoot = new THREE.Vector3();
  const tmpKnee = new THREE.Vector3();
  const tmpAnkle = new THREE.Vector3();
  const tmpVec = new THREE.Vector3();
  const tmpDirXZ = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpBodyQuat = new THREE.Quaternion();
  const tmpEuler = new THREE.Euler(0, 0, 0, "YXZ");
  const tmpLookMat = new THREE.Matrix4();
  const tmpXAxis = new THREE.Vector3();
  const tmpYAxis = new THREE.Vector3();
  const tmpZAxis = new THREE.Vector3();

  const solveLegIK = (leg: MechLeg, hipWorld: THREE.Vector3, footWorld: THREE.Vector3) => {
    tmpAnkle.copy(footWorld).add(new THREE.Vector3(0, 0.12, 0));
    tmpVec.subVectors(tmpAnkle, hipWorld);
    const horiz = Math.hypot(tmpVec.x, tmpVec.z);
    const rawDist = tmpVec.length();
    const maxR = (FEMUR_LEN + TIBIA_LEN) * 0.98;
    const minR = Math.abs(TIBIA_LEN - FEMUR_LEN) + 0.12;
    const d = Math.max(minR, Math.min(maxR, rawDist));

    if (horiz > 0.001) {
      tmpDirXZ.set(tmpVec.x / horiz, 0, tmpVec.z / horiz);
    } else {
      tmpDirXZ.set(1, 0, 0);
    }

    const elev = Math.atan2(tmpVec.y, Math.max(0.001, horiz));
    const cosA = Math.max(
      -1,
      Math.min(1, (FEMUR_LEN * FEMUR_LEN + d * d - TIBIA_LEN * TIBIA_LEN) / (2 * FEMUR_LEN * d))
    );
    const femurAng = elev + Math.acos(cosA);

    // Arch knee high & wide like the iconic spider walker silhouette
    tmpKnee.set(
      hipWorld.x + tmpDirXZ.x * (FEMUR_LEN * Math.cos(femurAng)),
      hipWorld.y + FEMUR_LEN * Math.sin(femurAng),
      hipWorld.z + tmpDirXZ.z * (FEMUR_LEN * Math.cos(femurAng))
    );

    const radialYaw = Math.atan2(tmpDirXZ.x, tmpDirXZ.z);

    // 1. Hip gear hub
    leg.hipHub.position.copy(hipWorld);
    leg.hipHub.rotation.set(0, radialYaw, 0);

    // 2. Femur steel beam (Hip -> Knee)
    tmpVec.subVectors(tmpKnee, hipWorld);
    const fLen = Math.max(0.01, tmpVec.length());
    tmpMid.addVectors(hipWorld, tmpKnee).multiplyScalar(0.5);
    leg.femurStrut.position.copy(tmpMid);
    leg.femurStrut.scale.set(1, fLen, 1);
    tmpVec.divideScalar(fLen);
    tmpQuat.setFromUnitVectors(UP, tmpVec);
    leg.femurStrut.quaternion.copy(tmpQuat);

    // 3. Knee bolted gear hub
    leg.kneeHub.position.copy(tmpKnee);
    leg.kneeHub.rotation.set(0, radialYaw, 0);

    // 4. Armored Tibia Shield Assembly (Knee -> Ankle, keeping shield facing outward!)
    tmpYAxis.subVectors(tmpKnee, tmpAnkle);
    const tLen = Math.max(0.01, tmpYAxis.length());
    tmpYAxis.divideScalar(tLen); // points up along tibia
    // Project outward radial vector perpendicular to tibia axis so armor shield always faces OUT
    tmpZAxis.copy(tmpDirXZ).addScaledVector(tmpYAxis, -tmpDirXZ.dot(tmpYAxis));
    if (tmpZAxis.lengthSq() < 0.0001) tmpZAxis.set(0, 0, 1);
    tmpZAxis.normalize();
    tmpXAxis.crossVectors(tmpYAxis, tmpZAxis).normalize();
    tmpZAxis.crossVectors(tmpXAxis, tmpYAxis).normalize();

    tmpLookMat.makeBasis(tmpXAxis, tmpYAxis, tmpZAxis);
    tmpMid.addVectors(tmpKnee, tmpAnkle).multiplyScalar(0.5);
    leg.tibiaGroup.position.copy(tmpMid);
    leg.tibiaGroup.scale.set(1, tLen, 1);
    leg.tibiaGroup.quaternion.setFromRotationMatrix(tmpLookMat);

    // 5. Ankle gear hub + heavy boot planted flat on ground
    leg.ankleHub.position.copy(tmpAnkle);
    leg.ankleHub.rotation.set(0, radialYaw, 0);

    leg.footBoot.position.set(footWorld.x, footWorld.y + 0.1, footWorld.z);
    leg.footBoot.rotation.set(0, radialYaw, 0);
  };

  // Start angled gracefully at 3/4 hero pose (just like ref_spider.jpg!)
  const position = new THREE.Vector3(0, 0, 0);
  let heading = 0.48;
  let vx = 0;
  let vz = 0;
  let targetPos: THREE.Vector3 | null = null;
  let demoWalk = false;
  let standY = 0;
  let tiltX = 0;
  let tiltZ = 0;

  // ── Gait state ────────────────────────────────────────────────────────────
  /** Runs 0 to 1 once per full stride. The two diagonal pairs are half a stride apart. */
  let phase = 0;
  let running = false;
  /** Height of the body above where it normally rides, and how fast that is changing. */
  let lift = 0;
  let liftV = 0;
  let pitch = 0;
  let accel = 0;
  let leap: Leap | null = null;
  let landedAt = -1;

  const snapFeet = () => {
    const s = Math.sin(heading);
    const c = Math.cos(heading);
    for (const leg of legs) {
      const fx = leg.restFootLocal.x * c + leg.restFootLocal.z * s + position.x;
      const fz = -leg.restFootLocal.x * s + leg.restFootLocal.z * c + position.z;
      leg.currentFootWorld.set(fx, groundHeight(fx, fz), fz);
      leg.stepStartWorld.copy(leg.currentFootWorld);
      leg.stepTargetWorld.copy(leg.currentFootWorld);
      leg.isStepping = false;
      leg.stepProgress = 0;
    }
  };
  snapFeet();

  return {
    bodyGroup,
    root,
    position,
    legs: legsGroup,
    get heading() {
      return heading;
    },
    get hop() {
      return leap?.flying ? Math.max(0, lift) : 0;
    },
    get leaping() {
      return leap !== null;
    },
    pilot,
    hands,
    headlight,
    setLamp: (glow: number, beam: number) => {
      headlightMat.emissiveIntensity = glow;
      // Off, there is only glass
      const on = Math.min(1, glow * 2);
      headlightMat.color.setRGB(0.42 + 0.58 * on, 0.5 + 0.5 * on, 0.55 + 0.45 * on);
      shaft.power(beam);
    },
    teleport: (x: number, z: number, h: number) => {
      position.set(x, 0, z);
      heading = h;
      vx = 0;
      vz = 0;
      targetPos = null;
      leap = null;
      lift = liftV = 0;
      snapFeet();
    },
    setTarget: (x: number, z: number, clampLocal = false) => {
      demoWalk = false;
      if (clampLocal) {
        const r = Math.hypot(x, z);
        const maxR = 2.6;
        const scale = r > maxR ? maxR / r : 1;
        targetPos = new THREE.Vector3(x * scale, 0, z * scale);
      } else {
        targetPos = new THREE.Vector3(x, 0, z);
      }
    },
    setDemoWalk: (enabled: boolean) => {
      demoWalk = enabled;
      if (!enabled) {
        targetPos = new THREE.Vector3(0, 0, 0);
      }
    },
    update: ({ dt, elapsed, idleHeading, viewer, waving = false, job }) => {
      if (demoWalk) {
        // Gentle figure-8 stroll inside the studio floor!
        const tx = Math.sin(elapsed * 0.55) * 1.65;
        const tz = Math.sin(elapsed * 1.1) * 0.85;
        targetPos = new THREE.Vector3(tx, 0, tz);
      }

      let via: [number, number] | null = null;
      let desiredVx = 0;
      let desiredVz = 0;
      if (targetPos) {
        const dist = Math.hypot(targetPos.x - position.x, targetPos.z - position.z);
        // Round by the bridge, not through the water
        via = calm ? null : wayOver(position.x, position.z, targetPos.x, targetPos.z);
        const dx = (via ? via[0] : targetPos.x) - position.x;
        const dz = (via ? via[1] : targetPos.z) - position.z;
        const near = Math.max(0.001, Math.hypot(dx, dz));

        if (calm && dist > 3) {
          // Reduced motion: be there, rather than race there
          position.set(targetPos.x, 0, targetPos.z);
          vx = vz = 0;
          snapFeet();
        } else if (dist > 0.06) {
          // Never faster than the legs can run, and always able to stop in the space left
          const spd = Math.min(RUN_MAX, Math.sqrt(2 * BRAKE * dist) * 0.8, 0.35 + dist * 4);
          desiredVx = (dx / near) * spd;
          desiredVz = (dz / near) * spd;
          if (!leap && near > LEAP_FROM && !calm) {
            // Straight out of a landing or a run it only needs a short gather
            const quick = running || elapsed - landedAt < 0.25;
            leap = { t: 0, crouch: quick ? CROUCH * 0.65 : CROUCH, air: 0, flying: false, from: new THREE.Vector3(), to: new THREE.Vector3(), via };
          }
        } else if (!demoWalk) {
          targetPos = null;
        }
      }

      const oldVx = vx;
      const oldVz = vz;
      let impact = 0;
      if (leap) {
        const l = leap;
        l.t += dt;
        if (!l.flying) l.via = via;
        const goal = l.via ? tmpVec.set(l.via[0], 0, l.via[1]) : (targetPos ?? position);
        if (!l.flying) {
          // Gather: sink onto planted feet and lose most of the run
          const k = Math.min(1, dt * 12);
          vx += (desiredVx * 0.3 - vx) * k;
          vz += (desiredVz * 0.3 - vz) * k;
          position.x += vx * dt;
          position.z += vz * dt;
          if (l.t >= l.crouch) {
            const gx = goal.x - position.x;
            const gz = goal.z - position.z;
            const d = Math.max(0.001, Math.hypot(gx, gz));
            // The last leap comes down a stride short and runs the rest out
            const reach = Math.max(2, Math.min(LEAP_MAX, d - 1.3));
            l.flying = true;
            l.t = 0;
            l.air = Math.min(0.72, 0.4 + reach * 0.018);
            l.from.copy(position);
            l.to.set(position.x + (gx / d) * reach, 0, position.z + (gz / d) * reach);
            l.to.z = keepToBoards(l.to.x, l.to.z);
            liftV = -lift / l.air + (GRAVITY * l.air) / 2;
            impact = 0.6;
            for (const leg of legs) {
              leg.isStepping = false;
              leg.stepStartWorld.copy(leg.currentFootWorld);
            }
          }
        } else {
          const u = Math.min(1, l.t / l.air);
          // Drift with the target while there is time, but never turn back in mid-air
          const ux = l.to.x - l.from.x;
          const uz = l.to.z - l.from.z;
          const len = Math.max(0.001, Math.hypot(ux, uz));
          const ahead = ((goal.x - l.from.x) * ux + (goal.z - l.from.z) * uz) / len - 1.3;
          const reach = Math.max(len * 0.75, Math.min(LEAP_MAX, ahead));
          const adjust = 1 + (reach / len - 1) * Math.min(1, dt * 5) * (1 - u);
          l.to.set(l.from.x + ux * adjust, 0, l.from.z + uz * adjust);
          l.to.z = keepToBoards(l.to.x, l.to.z);
          // Quickest off the ground, slower into the landing
          const s = u * (1 + 0.25 * (1 - u));
          const nx = l.from.x + (l.to.x - l.from.x) * s;
          const nz = l.from.z + (l.to.z - l.from.z) * s;
          vx = (nx - position.x) / Math.max(dt, 1e-3);
          vz = (nz - position.z) / Math.max(dt, 1e-3);
          position.x = nx;
          position.z = nz;
          if (u >= 1) {
            leap = null;
            landedAt = elapsed;
            impact = 1;
            // Carry on at a run
            const v = Math.hypot(vx, vz);
            const keep = Math.min(1, (RUN_MAX * 0.8) / Math.max(0.001, v));
            vx *= keep;
            vz *= keep;
            running = true;
            // Everything is planted now. Lift the pair that comes next.
            phase = 0.98;
            for (const leg of legs) {
              leg.isStepping = false;
              leg.stepProgress = 0;
              leg.currentFootWorld.y = groundHeight(leg.currentFootWorld.x, leg.currentFootWorld.z);
            }
          }
        }
      } else {
        // Weight: it takes a moment to get going and to stop
        // Quicker to stop than to set off, or it would run past its place and have to come back
        const k = Math.min(1, dt * (Math.hypot(desiredVx, desiredVz) < Math.hypot(vx, vz) ? 16 : 11));
        vx += (desiredVx - vx) * k;
        vz += (desiredVz - vz) * k;
        position.x += vx * dt;
        position.z += vz * dt;
      }
      const airborne = leap !== null && leap.flying;
      // It runs wide in a bend, but not over the edge
      if (!airborne) {
        const z = keepToBoards(position.x, position.z);
        if (z !== position.z) {
          const gone = z - position.z;
          position.z = z;
          vz = Math.sign(vz) === Math.sign(gone) ? vz : 0;
        }
      }
      if (impact > 0) onImpact?.(position.x, position.z, impact);

      const speed = Math.hypot(vx, vz);
      if (speed > 0.35) {
        const desiredH = Math.atan2(vx, vz);
        let diff = desiredH - heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        heading += diff * Math.min(1, dt * (leap ? 11 : 6.5));
      } else if (idleHeading !== undefined) {
        let diff = idleHeading - heading;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        heading += diff * Math.min(1, dt * 3.2);
      }

      // Mechanical suspension breath & walk cadence bob
      const beat = onSteps(elapsed);
      const idleBob = Math.sin(beat * 2.2) * 0.032;

      // Stride clock. At a run the feet keep time, instead of each waiting until it is left behind
      const wasRunning = running;
      if (!leap) running = speed > (running ? RUN_FROM * 0.7 : RUN_FROM);
      const effort = Math.min(1, Math.max(0, (speed - RUN_FROM) / (RUN_MAX - RUN_FROM)));
      const period = 0.46 - 0.17 * effort;
      const stance = Math.min(period * 0.56, STROKE / Math.max(0.5, speed));
      const swing = period - stance;
      if (running && !wasRunning) {
        // Pick up from whichever pair is already moving
        phase = legs[2].isStepping ? 0.5 : 0;
      }
      const before = phase;
      if (running && !leap) phase = (phase + dt / period) % 1;
      const crossed = (at: number) => (before <= phase ? before < at && phase >= at : before < at || phase >= at);

      // Up and down: a spring under the body when it is on its feet, a plain throw when it is not
      if (airborne && leap) {
        liftV -= GRAVITY * dt;
        lift += liftV * dt;
      } else {
        const sink = leap ? -0.36 * smoothstep(0, 0.8, leap.t / leap.crouch) : 0;
        const stiff = leap ? 900 : 300;
        liftV += ((sink - lift) * stiff - liftV * (leap ? 46 : 21)) * Math.min(dt, 1 / 60);
        lift = Math.max(-0.52, lift + liftV * Math.min(dt, 1 / 60));
      }
      const mid = (swing / period + 0.5) / 2;
      const runBob = running && !leap ? -Math.cos((phase - mid) * Math.PI * 4) * (0.035 + 0.055 * effort) : 0;
      const walkBob = running || leap ? 0 : Math.sin(elapsed * 11) * Math.min(0.045, speed * 0.015);
      // Stand on whatever the feet are standing on
      const footY = legs.map((l) =>
        airborne ? groundHeight(position.x, position.z) : l.isStepping ? l.stepTargetWorld.y : l.currentFootWorld.y
      );
      const settle = Math.min(1, dt * 6);
      standY += ((footY[0] + footY[1] + footY[2] + footY[3]) / 4 - standY) * settle;
      tiltX += ((footY[1] + footY[3] - footY[0] - footY[2]) * 0.14 - tiltX) * settle;
      tiltZ += ((footY[0] + footY[3] - footY[1] - footY[2]) * 0.14 - tiltZ) * settle;
      const bodyY = standY + BODY_RIDE_H + idleBob + walkBob + runBob + lift;

      const sinH = Math.sin(heading);
      const cosH = Math.cos(heading);
      const fwdSpd = vx * sinH + vz * cosH;
      const sideSpd = vx * cosH - vz * sinH;

      // Nose up as it pushes off, level over the top, down to meet the ground. Dips when braking.
      const push = ((vx - oldVx) * sinH + (vz - oldVz) * cosH) / Math.max(dt, 1e-3);
      accel += (Math.max(-60, Math.min(60, leap ? 0 : push)) - accel) * Math.min(1, dt * 10);
      const wantPitch =
        airborne && leap
          ? -0.3 + 0.52 * smoothstep(0.1, 0.95, leap.t / leap.air)
          : leap
            ? 0.1
            : Math.max(-0.12, Math.min(0.12, fwdSpd * 0.012)) - accel * 0.0022 + runBob * 0.35;
      pitch += (wantPitch - pitch) * Math.min(1, dt * (leap ? 16 : 12));

      bodyGroup.position.set(position.x, bodyY, position.z);
      tmpEuler.set(
        tiltX + pitch,
        heading,
        tiltZ - Math.max(-0.1, Math.min(0.1, sideSpd * 0.02)),
        "YXZ"
      );
      tmpBodyQuat.setFromEuler(tmpEuler);
      bodyGroup.quaternion.copy(tmpBodyQuat);

      // Whip antenna springs naturally with movement
      antennaPivot.rotation.x = -Math.min(4, Math.max(-4, fwdSpd)) * 0.05 + Math.sin(beat * 3.1) * 0.05;
      antennaPivot.rotation.z = Math.min(4, Math.max(-4, sideSpd)) * 0.05 + Math.cos(beat * 2.6) * 0.04;

      // The pilot keeps his eyes on his work: on what the claws are doing, now and then on what comes of it, and on the
      // way ahead while there is steering to do. He only looks at the visitor to greet them, or when they come close
      const effortNow = leap ? 1 : Math.min(1, speed / 5);
      bodyGroup.updateMatrixWorld();
      const meets = waving || (job?.aside ?? 0) > 0.05;
      if (meets && viewer) gaze.copy(viewer);
      else if (effortNow > 0.15 || !job || job.there < 0.5) gaze.set(0, 0.55, 6).applyMatrix4(bodyGroup.matrixWorld);
      else {
        const { left, right, marker, since } = job.play;
        // The busier claw, or between the two while they hold something together
        if (left.k > 0.3 || right.k > 0.3) gaze.copy((left.k > right.k ? left : right).at);
        else gaze.addVectors(arms.grips[0], arms.grips[1]).multiplyScalar(0.5).applyMatrix4(bodyGroup.matrixWorld);
        // At the start all he has is the laptop
        const result = job.stop > 0 && ((since > 1.1 && since < 4.5) || (since > 6 && elapsed % 8.5 > 6.2));
        if (result) gaze.set(marker.x, marker.y * 0.55, marker.z);
      }
      bodyGroup.worldToLocal(gaze);
      let glance = Math.atan2(gaze.x, gaze.z + 0.09);
      let tip = Math.atan2(gaze.y - 0.86, Math.hypot(gaze.x, gaze.z + 0.09));
      // Behind him there is nothing to see
      if (Math.abs(glance) > 2.3) glance = tip = 0;
      pilot.update({
        dt,
        elapsed,
        yaw: Math.max(-1.15, Math.min(1.15, glance)),
        pitch: Math.max(-0.42, Math.min(0.45, tip)),
        effort: effortNow,
        waving,
        pull: arms.pull,
      });
      // The places the claws go to, seen from the hull
      tmpQuat.copy(tmpBodyQuat).invert();
      [job?.play.left, job?.play.right].forEach((r, i) => {
        const to = reaches[i];
        if (!r) return void (to.k = 0);
        to.k = r.k;
        to.open = r.open;
        to.tool = r.tool;
        bodyGroup.worldToLocal(to.at.copy(r.at));
        to.dir = r.dir ? (dirs[i] ??= new THREE.Vector3()).copy(r.dir).applyQuaternion(tmpQuat) : undefined;
      });
      arms.update({
        dt,
        elapsed,
        stop: job?.stop ?? 0,
        there: job?.there ?? 1,
        since: job?.play.since ?? 99,
        reach: reaches,
        effort: effortNow,
        airborne,
        aside: job?.aside ?? 0,
      });
      bodyGroup.localToWorld(hands.left.copy(arms.grips[0]));
      bodyGroup.localToWorld(hands.right.copy(arms.grips[1]));
      hands.body.copy(position);
      hands.heading = heading;
      levers.forEach((l, i) => (l.rotation.x = 0.22 + arms.pull[i] * 0.3));

      // ── Quadruped Alternating Diagonal Gait + 2-Bone IK ──────────────────
      let g0Busy = legs.some((l) => l.diagonalGroup === 0 && l.isStepping);
      let g1Busy = legs.some((l) => l.diagonalGroup === 1 && l.isStepping);

      const stepDuration = running ? swing : 0.21;
      const stepThreshold = speed < 0.3 ? 0.16 : 0.32;
      // A foot comes down ahead of its resting place, so the body can pass over it while it is planted
      const plant = running ? stance / 2 : 0.1;

      for (const leg of legs) {
        tmpHip.copy(leg.hipOffsetLocal).applyQuaternion(tmpBodyQuat).add(bodyGroup.position);
        const foot = leg.currentFootWorld;
        const restX = leg.restFootLocal.x * cosH + leg.restFootLocal.z * sinH;
        const restZ = -leg.restFootLocal.x * sinH + leg.restFootLocal.z * cosH;

        if (airborne && leap) {
          const u = leap.t / leap.air;
          // Kick off and trail, gather underneath, then reach for the landing
          tmpIdeal.set(position.x + restX * 0.82 - sinH * 0.35, bodyY - 0.74, position.z + restZ * 0.82 - cosH * 0.35);
          tmpFoot.lerpVectors(leg.stepStartWorld, tmpIdeal, smoothstep(0.04, 0.34, u));
          const lx = leap.to.x + restX * 1.06 + sinH * 0.42;
          const lz = footing(lx, leap.to.z + restZ * 1.06 + cosH * 0.42, leap.to.x);
          tmpIdeal.set(lx, groundHeight(lx, lz), lz);
          foot.lerpVectors(tmpFoot, tmpIdeal, smoothstep(0.6, 0.97, u));
          tmpVec.subVectors(foot, tmpHip);
          const long = tmpVec.length();
          if (long > LEG_REACH) foot.copy(tmpHip).addScaledVector(tmpVec, LEG_REACH / long);
          foot.y = Math.max(foot.y, groundHeight(foot.x, foot.z));
          solveLegIK(leg, tmpHip, foot);
          continue;
        }

        const left = leg.isStepping ? (1 - leg.stepProgress) * stepDuration : stepDuration;
        const rx = position.x + restX + vx * (left + plant);
        const rz = footing(rx, position.z + restZ + vz * (left + plant), position.x);
        tmpIdeal.set(rx, groundHeight(rx, rz), rz);

        if (leg.isStepping) {
          leg.stepProgress += dt / stepDuration;
          leg.stepTargetWorld.lerp(tmpIdeal, Math.min(1, dt * 22));
          if (leg.stepProgress >= 1) {
            leg.stepProgress = 0;
            leg.isStepping = false;
            foot.copy(leg.stepTargetWorld);
            onStep?.(foot.x, foot.z, effort);
          } else {
            const t = leg.stepProgress;
            const st = t * t * (3 - 2 * t);
            foot.lerpVectors(leg.stepStartWorld, leg.stepTargetWorld, st);
            foot.y += Math.sin(t * Math.PI) * (0.34 + effort * 0.16);
          }
        } else if (!leap) {
          const drift = Math.hypot(foot.x - position.x - restX - vx * plant, foot.z - position.z - restZ - vz * plant);
          const oppositeBusy = leg.diagonalGroup === 0 ? g1Busy : g0Busy;
          const due = running
            ? crossed(leg.diagonalGroup === 0 ? 0 : 0.5) || drift > STROKE * 1.15
            : (drift > stepThreshold && !oppositeBusy) || drift > 0.92;
          if (due) {
            leg.isStepping = true;
            // Said at once, so that when both pairs are due together one waits, instead of all four feet leaving the ground
            if (leg.diagonalGroup === 0) g0Busy = true;
            else g1Busy = true;
            leg.stepProgress = 0;
            leg.stepStartWorld.copy(foot);
            leg.stepTargetWorld.copy(tmpIdeal);
          }
        }

        // A leg never stretches past its own length
        const drop = tmpHip.y - foot.y;
        const reach = Math.sqrt(Math.max(0.2, LEG_REACH * LEG_REACH - drop * drop));
        const away = Math.hypot(foot.x - tmpHip.x, foot.z - tmpHip.z);
        if (away > reach) {
          foot.x = tmpHip.x + ((foot.x - tmpHip.x) * reach) / away;
          foot.z = tmpHip.z + ((foot.z - tmpHip.z) * reach) / away;
        }
        solveLegIK(leg, tmpHip, foot);
      }
    },
    dispose: () => {
      textures.dispose();
      pilot.dispose();
      arms.dispose();
      shaft.dispose();
      [
        hullFrontMat,
        hullSideMat,
        hullTopMat,
        legShieldMat,
        gearHubMat,
        steelMat,
        satchelMat,
        seatMat,
        headlightMat,
        bootMat,
        darkInteriorMat,
        antennaMat,
      ].forEach((m) => m.dispose());
    },
  };
}
