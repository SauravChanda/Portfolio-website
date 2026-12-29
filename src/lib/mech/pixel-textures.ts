import * as THREE from "three";

/**
 * The spider's paint: bevels, rivets, stencils, leather, gear joints and steel panels.
 *
 * Flat cel light leaves the paint to describe each surface, so it has to read at any distance. A
 * normal texture is shrunk by averaging, which turns thin marks to mush. Here every smaller size is
 * painted again from the same instructions instead: lines never get thinner than a drawn pixel, and
 * rivets too small to see are left off.
 */

/** Painted sizes, in pixels per layout unit, from close up to far away. */
const SIZES = [16, 8, 4, 2, 1, 0.5, 0.25];

export interface Brush {
  /** Paints a rectangle in the current fillStyle. */
  fillStyle: string;
  fillRect: (x: number, y: number, w: number, h: number) => void;
  /** Rectangle outline, `line` units thick, inside the given edge. */
  frame: (x: number, y: number, w: number, h: number, line: number) => void;
  /** Rivets and bolts: left off when too small to read. */
  dot: (x: number, y: number, size: number) => void;
  ctx: CanvasRenderingContext2D;
}

/** `w` and `h` must divide by four, so that every size comes out whole. */
export function paintTexture(w: number, h: number, paint: (b: Brush, w: number, h: number) => void): THREE.CanvasTexture {
  const levels = SIZES.map((size) => {
    const canvas = document.createElement("canvas");
    canvas.width = w * size;
    canvas.height = h * size;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(size, size);
    // One finished art pixel is two texels when the texture is seen at its natural size
    const thin = (size >= 1 ? 2 : 1) / size;
    const span = (from: number, length: number, limit: number) => {
      const long = Math.max(thin, Math.round(length * size) / size);
      // Marks on an edge stay on it, others grow about their middle
      const at = from <= 0 ? 0 : from + length >= limit ? limit - long : from + (length - long) / 2;
      return [Math.round(at * size) / size, long] as const;
    };
    const brush: Brush = {
      ctx,
      fillStyle: "#000",
      fillRect(x, y, rw, rh) {
        const [px, pw] = span(x, rw, w);
        const [py, ph] = span(y, rh, h);
        ctx.fillStyle = brush.fillStyle;
        ctx.fillRect(px, py, pw, ph);
      },
      frame(x, y, rw, rh, line) {
        brush.fillRect(x, y, rw, line);
        brush.fillRect(x, y + rh - line, rw, line);
        brush.fillRect(x, y, line, rh);
        brush.fillRect(x + rw - line, y, line, rh);
      },
      dot(x, y, d) {
        if (size * d >= 2) brush.fillRect(x, y, d, d);
      },
    };
    paint(brush, w, h);
    return canvas;
  });
  const tex = new THREE.CanvasTexture(levels[0]);
  tex.mipmaps = levels;
  tex.generateMipmaps = false;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export interface MechPixelTextures {
  hullFront: THREE.CanvasTexture;
  hullSide: THREE.CanvasTexture;
  hullTop: THREE.CanvasTexture;
  legShield: THREE.CanvasTexture;
  gearHub: THREE.CanvasTexture;
  steelBeam: THREE.CanvasTexture;
  satchel: THREE.CanvasTexture;
  seat: THREE.CanvasTexture;
  headlight: THREE.CanvasTexture;
  footBoot: THREE.CanvasTexture;
  dispose: () => void;
}

export function createMechPixelTextures(): MechPixelTextures {
  const corners = (c: Brush, w: number, h: number, inset: number, d: number, color: string) => {
    c.fillStyle = color;
    [inset, w - inset - d].forEach((x) => [inset, h - inset - d].forEach((y) => c.dot(x, y, d)));
  };
  /** Plate with a lit top edge, a dark bottom edge and an inked seam. */
  const plate = (c: Brush, w: number, h: number, base: string, light: string, dark: string, seam: number) => {
    c.fillStyle = base;
    c.fillRect(0, 0, w, h);
    c.fillStyle = dark;
    c.fillRect(0, h - 2, w, 2);
    c.fillRect(w - 1.5, 0, 1.5, h);
    c.fillStyle = light;
    c.fillRect(0, 0, w, 2);
    c.fillRect(0, 0, 1.5, h);
    c.fillStyle = "#454322";
    c.frame(seam, seam, w - seam * 2, h - seam * 2, 1);
  };

  // 1. Olive armoured hull, front and back
  const hullFront = paintTexture(32, 24, (c, w, h) => {
    plate(c, w, h, "#7f7c47", "#a9a66a", "#454322", 3);
    corners(c, w, h, 5, 1.6, "#d9d4b2");
    // White stencil lines
    c.fillStyle = "#f4f0dc";
    c.fillRect(5, 8, 6, 2);
    c.fillRect(5, 12, 4, 2);
    // Burnt-orange serial mark
    c.fillStyle = "#ec6428";
    c.fillRect(w - 11, h - 8, 6, 2);
  });

  // 2. Hull sides, with vents
  const hullSide = paintTexture(32, 24, (c, w, h) => {
    plate(c, w, h, "#7a7745", "#a29f62", "#403e20", 3);
    corners(c, w, h, 5, 1.6, "#d9d4b2");
    c.fillStyle = "#2f2d17";
    for (let x = 16; x <= 24; x += 4) c.fillRect(x, 7, 2, 10);
  });

  // 3. Canopy roof
  const hullTop = paintTexture(24, 24, (c, w, h) => {
    plate(c, w, h, "#8b8850", "#b1ae70", "#4e4c2a", 3);
    c.fillStyle = "#f4f0dc";
    c.fillRect(6, 7, 7, 2);
    c.fillRect(6, 11, 4, 2);
  });

  // 4. Leg shield: two plates, white stencils above, orange ticks below
  const legShield = paintTexture(16, 36, (c, w, h) => {
    plate(c, w, h, "#827f49", "#b0ad6e", "#434120", 2);
    c.fillStyle = "#38361a";
    c.fillRect(2, 17, w - 4, 1.5);
    c.fillStyle = "#b0ad6e";
    c.fillRect(3, 18.5, w - 6, 1);
    c.fillStyle = "#e0dbbb";
    [3.4, w - 4.8].forEach((x) => [3.4, h - 4.8].forEach((y) => c.dot(x, y, 1.4)));
    c.fillStyle = "#f7f3e0";
    c.fillRect(5, 6, 6, 2);
    c.fillRect(5, 9.5, 4, 2);
    c.fillRect(5, 13, 5, 2);
    c.fillStyle = "#f0632a";
    c.fillRect(5, 22, 3, 2);
    c.fillRect(5, 25.5, 3, 2);
    c.fillRect(5, 29, 5, 2);
  });

  // 5. Bolted hinge hub
  const gearHub = paintTexture(16, 16, (c, w, h) => {
    c.fillStyle = "#858890";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#b3b7c0";
    c.fillRect(0, 0, w, 2);
    c.fillStyle = "#44464d";
    c.fillRect(0, h - 2, w, 2);
    c.fillStyle = "#34363c";
    c.fillRect(4, 3, 8, 10);
    c.fillRect(3, 4, 10, 8);
    c.fillStyle = "#8f939c";
    c.fillRect(5.5, 5.5, 5, 5);
    c.fillStyle = "#1f2024";
    c.dot(7, 7, 2);
  });

  // 6. Steel beams and struts
  const steelBeam = paintTexture(24, 12, (c, w, h) => {
    c.fillStyle = "#969aa4";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#c6cad3";
    c.fillRect(0, 0, w, 2.5);
    c.fillStyle = "#4f535c";
    c.fillRect(0, h - 2.5, w, 2.5);
    c.fillStyle = "#5f636c";
    c.fillRect(4, 5, w - 8, 2);
  });

  // 7. Leather satchel with a brass buckle
  const satchel = paintTexture(20, 20, (c, w, h) => {
    c.fillStyle = "#b04c2a";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#d1623a";
    c.fillRect(0, 0, w, 8);
    c.fillStyle = "#5e2512";
    c.fillRect(0, 8, w, 1.5);
    c.fillRect(0, h - 2, w, 2);
    c.fillRect(0, 0, 1, h);
    c.fillRect(w - 1, 0, 1, h);
    c.fillStyle = "#7a341c";
    c.fillRect(8, 0, 4, 16);
    c.fillStyle = "#f0c048";
    c.fillRect(6.5, 6.5, 7, 6);
    c.fillStyle = "#5e2512";
    c.dot(9, 8.5, 2);
    c.fillStyle = "#e58a5c";
    for (let x = 2.5; x < w - 3; x += 4) c.dot(x, 15.5, 1.6);
  });

  // 8. Ribbed pilot seat
  const seat = paintTexture(16, 24, (c, w, h) => {
    c.fillStyle = "#e25c25";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#fb8850";
    c.fillRect(0, 0, w, 2.5);
    c.fillStyle = "#8c3110";
    c.fillRect(0, h - 2, w, 2);
    for (let y = 6; y < h - 4; y += 5) c.fillRect(2, y, w - 4, 1.5);
  });

  // 9. Headlight
  const headlight = paintTexture(16, 16, (c, w, h) => {
    c.fillStyle = "#6f737c";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#e6d8c5";
    c.fillRect(2, 2, 12, 12);
    c.fillStyle = "#ffffff";
    c.fillRect(4, 4, 8, 8);
  });

  // 10. Boot
  const footBoot = paintTexture(12, 12, (c, w, h) => {
    c.fillStyle = "#96492c";
    c.fillRect(0, 0, w, h);
    c.fillStyle = "#c86b44";
    c.fillRect(0, 0, w, 3);
    c.fillStyle = "#4a2213";
    c.fillRect(0, h - 3, w, 3);
    c.fillStyle = "#7b7f88";
    c.fillRect(0, 3, w, 2);
  });

  const all = [
    hullFront,
    hullSide,
    hullTop,
    legShield,
    gearHub,
    steelBeam,
    satchel,
    seat,
    headlight,
    footBoot,
  ];

  return {
    hullFront,
    hullSide,
    hullTop,
    legShield,
    gearHub,
    steelBeam,
    satchel,
    seat,
    headlight,
    footBoot,
    dispose: () => all.forEach((t) => t.dispose()),
  };
}
