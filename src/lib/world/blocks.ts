import { dissolve } from "@/lib/world/dots";
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { softEdges } from "@/lib/world/pixel-renderer";
import { elements, elementsGlsl } from "@/lib/world/elements";
import { lampsGlsl, lampsLit } from "@/lib/world/lamps";
import { seeded, smoothstep } from "@/lib/world/kit";

/**
 * Low-poly building kit. Everything is flat-shaded geometry in the spider's own colours: no
 * textures. Boxes get a cut edge that catches the light, plating gets a raised inner panel, and
 * colour lives on the vertices so a whole object draws in one or two calls.
 */

const COLORS = {
  olive: 0x7a7745,
  oliveTop: 0x8b8850,
  steel: 0x8e929b,
  iron: 0x4b4e55,
  dark: 0x2f2e24,
  cream: 0xe6dfc8,
  paper: 0xf4efe0,
  gold: 0xe0ac3c,
  teal: 0x24414b,
  rope: 0x8b6b47,
  orange: 0xdf5a24,
  leather: 0xa84a2a,
  boot: 0x8d472c,
  gear: 0x6d7078,
  wood: 0x8a8272,
  woodPale: 0xa29a88,
  bark: 0x6d4d35,
  board: 0x9e7b4e,
  boardPale: 0xaa8756,
  redBoards: 0xa83c27,
  reed: 0xa3a45a,
  roof: 0x3a3e4a,
  concrete: 0xa9a797,
  stone: 0x8b8c86,
  snow: 0xf0f5f9,
  cloud: 0xffffff,
  boxOlive: 0x7a7f8c,
  boxSteel: 0x8e929b,
  boxTeal: 0xbdb5a0,
  boxCream: 0xddd4ba,
  boxOrange: 0xe2632a,
  lamp: 0xffe7ad,
  bulb: 0xffe7ad,
  window: 0xffc65c,
  mint: 0x6ee7b7,
  beacon: 0xff5a2a,
} as const;

export type Style = keyof typeof COLORS;
/** A lamp is small and always on, like an eye or a sign of life. A bulb and a window are there to light something, and are off by day. */
type Glow = "lamp" | "bulb" | "window" | "beacon";
const GLOWS: Partial<Record<Style, Glow>> = { lamp: "lamp", mint: "lamp", bulb: "bulb", window: "window", beacon: "beacon" };
/** Styles that read as armour plate and carry a raised panel. */
const PLATED = new Set<Style>(["olive", "oliveTop", "steel", "cream", "gold", "teal", "orange"]);

type V3 = [number, number, number];
const white = new THREE.Color(1, 1, 1);

export class BlockSet {
  readonly base = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.78, metalness: 0.02 });
  /** The same for boards that are walked on. Fog treats them as ground. */
  readonly boards = this.base.clone();
  /** And for a railing that turns to dots where it would be in the way (see dots.ts). */
  readonly railing = this.base.clone();
  /** Snow that lies on things (see drifts.ts). */
  readonly snow = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 });
  /** What is kept clear of snow. */
  readonly swept = this.base.clone();
  readonly glow: Record<Glow, THREE.MeshStandardMaterial>;

  constructor() {
    // Snow lies on everything that faces up: roofs, crates, the bench
    this.base.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, elements);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vSpot;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSpot = position;");
      s.fragmentShader = s.fragmentShader
        .replace("#include <common>", `#include <common>\nvarying vec3 vSpot;\n${elementsGlsl}\n${lampsGlsl}`)
        .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>\n${lampsLit}`)
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>
float upward = dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz));
bool snowed = uSettled > 0.02 && upward > 0.62 && eNoise(vSpot * 3.1) * 0.75 + 0.12 < uSettled;
if (snowed) diffuseColor.rgb = SNOW;`
        )
        .replace("#include <dithering_fragment>", "#include <dithering_fragment>\n// A shade apart from snow on the ground, so that the two can be told from each other\nif (snowed) gl_FragColor.a = 0.58;");
    };
    this.base.customProgramCacheKey = () => "blocks-snow";
    // The seams between boards are painted on. As real gaps they were thinner than a pixel from most places, and fell apart
    // into dots. Like this a seam is always one pixel wide, and goes away where the boards themselves are only a few
    this.boards.onBeforeCompile = (s, r) => {
      this.base.onBeforeCompile(s, r);
      s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aSeam;\nvarying vec3 vSeam;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvSeam = aSeam;");
      s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vSeam;").replace(
        "#include <color_fragment>",
        `#include <color_fragment>
if (vSeam.y > 0.0) {
  float pixel = fwidth(vSeam.x);
  float seam = 1.0 - step(max(0.011, pixel * 1.05), min(vSeam.x, vSeam.y - vSeam.x));
  diffuseColor.rgb *= 1.0 - 0.52 * seam * smoothstep(9.0, 20.0, vSeam.y / pixel);
}`
      // Somebody has shovelled a way across. Snow lies along the edges, and a little is left in patches
      ).replace("bool snowed = uSettled > 0.02", "float shovelled = 1.12 + (eNoise(vSpot * 1.7) - 0.5) * 0.62 + (eNoise(vSpot * 6.0) - 0.5) * 0.16;\nbool snowed = uSettled > 0.02 && (vSeam.y <= 0.0 || abs(vSeam.z) > shovelled || eNoise(vSpot * vec3(2.3, 1.0, 2.3) + 7.0) > 0.80)");
    };
    this.boards.customProgramCacheKey = () => "blocks-boards";
    softEdges(this.boards, "boards");
    this.railing.onBeforeCompile = this.base.onBeforeCompile;
    this.railing.customProgramCacheKey = this.base.customProgramCacheKey;
    softEdges(this.railing, "boards");
    dissolve(this.railing);
    this.swept.onBeforeCompile = (s, r) => {
      this.base.onBeforeCompile(s, r);
      s.fragmentShader = s.fragmentShader.replace("bool snowed = uSettled > 0.02", "bool snowed = uSettled > 0.02 && eNoise(vSpot * 5.0) > 0.86");
    };
    this.swept.customProgramCacheKey = () => "blocks-swept";
    softEdges(this.snow, "snow");
    const lit = () => {
      const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, emissive: 0xffffff, emissiveIntensity: 0.4, roughness: 0.6 });
      // Glow in the part's own colour
      m.onBeforeCompile = (s) => {
        s.fragmentShader = s.fragmentShader.replace(
          "#include <emissivemap_fragment>",
          "#include <emissivemap_fragment>\ntotalEmissiveRadiance *= vColor.rgb;"
        );
      };
      softEdges(m, "lit");
      return m;
    };
    this.glow = { lamp: lit(), bulb: lit(), window: lit(), beacon: lit() };
  }

  /** How far what is off by day is on, 0 to 1. Without light in it a bulb is milky glass, and a window a dark pane. */
  light(on: number, bright: number) {
    const { bulb, window } = this.glow;
    bulb.emissiveIntensity = on * (0.45 + bright * 0.45);
    window.emissiveIntensity = on * (0.25 + bright * 0.26);
    bulb.color.setRGB(0.5, 0.6, 0.98).lerp(white, on);
    window.color.setRGB(0.12, 0.27, 1.6).lerp(white, on);
  }

  materialFor(style: Style) {
    const g = GLOWS[style];
    return g ? this.glow[g] : this.base;
  }

  dispose() {
    this.base.dispose();
    this.boards.dispose();
    this.railing.dispose();
    this.snow.dispose();
    this.swept.dispose();
    Object.values(this.glow).forEach((m) => m.dispose());
  }
}

/** Box with every edge cut at 45 degrees. */
function cutBox(w: number, h: number, d: number, cut: number): THREE.BufferGeometry {
  const c = Math.min(cut, Math.min(w, h, d) * 0.24);
  const out: number[] = [];
  const p = (axis: number, x: number, y: number, z: number): V3 => [
    x * (w / 2 - (axis === 0 ? 0 : c)),
    y * (h / 2 - (axis === 1 ? 0 : c)),
    z * (d / 2 - (axis === 2 ? 0 : c)),
  ];
  // The shape is convex around its centre, so the outward side of a triangle is easy to find
  const tri = (a: V3, b: V3, e: V3) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = e[0] - a[0], vy = e[1] - a[1], vz = e[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (nx * a[0] + ny * a[1] + nz * a[2] >= 0) out.push(...a, ...b, ...e);
    else out.push(...a, ...e, ...b);
  };
  const quad = (a: V3, b: V3, e: V3, f: V3) => {
    tri(a, b, e);
    tri(a, e, f);
  };
  const S = [-1, 1] as const;
  S.forEach((s) => {
    quad(p(0, s, -1, -1), p(0, s, 1, -1), p(0, s, 1, 1), p(0, s, -1, 1));
    quad(p(1, -1, s, -1), p(1, 1, s, -1), p(1, 1, s, 1), p(1, -1, s, 1));
    quad(p(2, -1, -1, s), p(2, 1, -1, s), p(2, 1, 1, s), p(2, -1, 1, s));
    S.forEach((t) => {
      quad(p(0, s, t, -1), p(0, s, t, 1), p(1, s, t, 1), p(1, s, t, -1));
      quad(p(0, s, -1, t), p(0, s, 1, t), p(2, s, 1, t), p(2, s, -1, t));
      quad(p(1, -1, s, t), p(1, 1, s, t), p(2, 1, s, t), p(2, -1, s, t));
      S.forEach((r) => tri(p(0, s, t, r), p(1, s, t, r), p(2, s, t, r)));
    });
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(out, 3));
  return g;
}

/** Rough up a shape so its facets are uneven. Shared corners move together. */
export function roughen(g: THREE.BufferGeometry, amount: number, seed = 1) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    const z = p.getZ(i);
    const n = Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed) * 43758.5453;
    const k = 1 + (n - Math.floor(n) - 0.5) * amount;
    p.setXYZ(i, x * k, y * k, z * k);
  }
  return g;
}

/** Collects parts and merges them per material. */
export class Build {
  private bins = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private rand = seeded(733);

  /** `grounded` darkens parts toward y = 0, where light struggles to reach. */
  constructor(
    private set: BlockSet,
    private grounded = false
  ) {}

  /** Add any geometry in one of the kit's colours. */
  geo(geo: THREE.BufferGeometry, style: Style, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], scale: V3 = [1, 1, 1], tint = 1): this {
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    geo.dispose();
    Object.keys(g.attributes).forEach((n) => n !== "position" && n !== "aSeam" && g.deleteAttribute(n));
    g.applyMatrix4(
      new THREE.Matrix4().compose(
        new THREE.Vector3(...pos),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)),
        new THREE.Vector3(...scale)
      )
    );
    g.computeVertexNormals();
    const p = g.attributes.position;
    const c = new Float32Array(p.count * 3);
    const base = new THREE.Color(COLORS[style]);
    for (let i = 0; i < p.count; i += 3) {
      // A breath of variation per facet
      const k = tint * (0.975 + this.rand() * 0.05);
      for (let j = 0; j < 3; j++) {
        const s = this.grounded ? k * (0.62 + 0.38 * smoothstep(-0.05, 0.55, p.getY(i + j))) : k;
        c[(i + j) * 3] = base.r * s;
        c[(i + j) * 3 + 1] = base.g * s;
        c[(i + j) * 3 + 2] = base.b * s;
      }
    }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    const m = this.set.materialFor(style);
    const list = this.bins.get(m);
    if (list) list.push(g);
    else this.bins.set(m, [g]);
    return this;
  }

  /** `plain` leaves off the raised panels, for faces that carry a sign or a screen. */
  box(size: V3, style: Style, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0], plain = false): this {
    const [w, h, d] = size;
    this.geo(cutBox(w, h, d, 0.035), style, pos, rot);
    // Raised inner panels on anything large enough to be plating
    if (!plain && PLATED.has(style)) {
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
      const put = (s: V3, o: V3) => {
        const v = new THREE.Vector3(...o).applyQuaternion(q);
        this.geo(cutBox(s[0], s[1], s[2], 0.02), style, [pos[0] + v.x, pos[1] + v.y, pos[2] + v.z], rot, [1, 1, 1], 1.1);
      };
      const m = 0.12;
      if (w > 0.5 && h > 0.34) ([-1, 1] as const).forEach((s) => put([w - m * 2, h - m * 1.5, 0.05], [0, 0, (s * d) / 2]));
      if (d > 0.5 && h > 0.34) ([-1, 1] as const).forEach((s) => put([0.05, h - m * 1.5, d - m * 2], [(s * w) / 2, 0, 0]));
      if (w > 0.7 && d > 0.7) put([w - m * 2, 0.05, d - m * 2], [0, h / 2, 0]);
    }
    return this;
  }

  /** Straight or tapered post. */
  prism(rTop: number, rBottom: number, h: number, sides: number, style: Style, pos: V3 = [0, 0, 0], rot: V3 = [0, 0, 0]): this {
    return this.geo(new THREE.CylinderGeometry(rTop, rBottom, h, sides), style, pos, rot);
  }

  /** Faceted lump. */
  rock(r: V3, style: Style, pos: V3 = [0, 0, 0], detail = 1, rough = 0.18, seed = 1): this {
    return this.geo(roughen(new THREE.IcosahedronGeometry(1, detail), rough, seed), style, pos, [0, seed, 0], r);
  }

  /** One merged geometry, for instancing. */
  merge(): THREE.BufferGeometry {
    const all = [...this.bins.values()].flat();
    const g = mergeGeometries(all, false)!;
    all.forEach((x) => x.dispose());
    return g;
  }

  build(shadows = true): THREE.Group {
    const group = new THREE.Group();
    this.bins.forEach((list, mat) => {
      const g = mergeGeometries(list, false)!;
      list.forEach((x) => x.dispose());
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      group.add(mesh);
    });
    this.bins.clear();
    return group;
  }
}
