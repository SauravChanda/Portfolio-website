import * as THREE from "three";

/**
 * Each stop has one thing going on that shows what its headline says. The spider keeps at it by
 * itself, and a visitor can set it off as well, by clicking the scene or the button in the caption.
 */

/** Somewhere in the world for a claw to go. */
export interface Reach {
  at: THREE.Vector3;
  /** How much the claw goes there rather than doing as it likes, 0 to 1. */
  k: number;
  open: number;
  /** How far a held tool sticks out past the claw. The tip of it goes to `at`. */
  tool: number;
  /** Which way to point. Straight at it, if left out. */
  dir?: THREE.Vector3;
}

/** Where the claws are, for things that are held or thrown. */
export interface Hands {
  left: THREE.Vector3;
  right: THREE.Vector3;
  /** Which way the spider faces, and where it stands. */
  heading: number;
  body: THREE.Vector3;
}

export interface Play {
  /** Rough shapes to click on. They are never drawn. */
  hits: THREE.Object3D[];
  /** Where the mouse points at it, or null. It answers with a mark there that shows what a click would do. Called every frame. */
  hint: (at: THREE.Vector3 | null) => void;
  /** Set it off. `at` is the place that was clicked, if there was one. */
  act: (at?: THREE.Vector3) => void;
  /** Seconds since it was last set off. */
  since: number;
  left: Reach;
  right: Reach;
  /** Where the result shows up. The pilot looks there. */
  marker: THREE.Vector3;
  /** Where a finger would tap the scene. */
  tap?: THREE.Vector3;
  handles?: Handles;
}

/** Things in the scene that can be taken hold of and carried. */
export interface Handles {
  count: number;
  /** Where one of them is in the world, or null while it is not there. */
  at: (id: number, out: THREE.Vector3) => THREE.Vector3 | null;
  /** Which one the mouse is on, or -1. Called every frame. */
  over: (id: number) => void;
  /** Puts all loose ends where they belong. False if there are none. */
  mend: () => boolean;
  /** Taken hold of. False if a touch was all it needed. */
  take: (id: number) => boolean;
  carry: (ray: THREE.Ray) => void;
  /** Let go. `moved` is false for a click or a tap. */
  drop: (moved: boolean) => void;
}

export const reach = (): Reach => ({ at: new THREE.Vector3(), k: 0, open: 0.1, tool: 0 });

/** A box that can be clicked but not seen. */
export function hitBox(parent: THREE.Object3D, size: [number, number, number], at: [number, number, number]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size));
  m.position.set(...at);
  m.visible = false;
  parent.add(m);
  return m;
}

/**
 * Sets a play off now and then while the spider is at its stop: soon after it arrives, then every
 * `every` seconds. Whatever the visitor does starts the wait again.
 */
export function selfStarter(every: number, first = 1.4) {
  let wait = first;
  return {
    reset: () => (wait = every),
    /** True when it is time. */
    due(dt: number, here: boolean) {
      if (!here) {
        wait = Math.max(wait, first);
        if (wait > every) wait = every;
        return false;
      }
      wait -= dt;
      if (wait > 0) return false;
      wait = every;
      return true;
    },
  };
}
