import type { Style } from "@/lib/world/blocks";

/**
 * What stands off in the country, on the plan (see road.ts): a tea estate by the start, a farm by the bridge, a small
 * town by the clinic, a depot for the robots, and huts across the lake. Kept as a list, so that the houses, their
 * shadows and the trees round them agree.
 */
export interface House {
  x: number;
  z: number;
  turn: number;
  /** Width, height up to the eaves, depth, and height of the roof. */
  size: [w: number, h: number, d: number, rise: number];
  walls: Style;
  roof: Style;
}
const house = (x: number, z: number, turn: number, w: number, h: number, d: number, rise: number, walls: Style, roof: Style): House => ({ x, z, turn, size: [w, h, d, rise], walls, roof });

export const HOUSES: House[] = [
  // The tea estate: the factory where the leaves are dried, and the houses round it
  house(9, 29.5, 0.12, 8.4, 2.5, 3.4, 1.0, "boardPale", "leather"), house(-3.5, 26, 0.35, 2.8, 1.5, 2.2, 1.0, "redBoards", "roof"), house(-9.5, 29.5, -0.2, 3.0, 1.6, 2.3, 1.1, "board", "roof"),
  house(18.6, 25.4, -0.3, 2.7, 1.5, 2.2, 1.0, "redBoards", "roof"), house(23.4, 30, 0.2, 3.1, 1.6, 2.4, 1.1, "boardPale", "leather"),
  // The farm: a barn, and a house beside it
  house(45.5, 27.5, 0.25, 5.2, 2.6, 3.6, 1.9, "redBoards", "roof"), house(52.4, 25.2, -0.3, 3.0, 1.6, 2.3, 1.2, "cream", "roof"), house(38, 30.5, -0.15, 2.8, 1.5, 2.2, 1.0, "board", "leather"),
  // The town, every house in a colour of its own
  house(67.4, 27.4, 0.3, 2.7, 2.2, 2.2, 1.2, "gold", "roof"), house(72.6, 23.8, 0.2, 2.9, 1.7, 2.2, 1.1, "redBoards", "roof"), house(76.6, 24.6, -0.05, 2.5, 2.4, 2.2, 1.2, "cream", "leather"), house(80.6, 17.2, -0.2, 3.0, 1.7, 2.3, 1.1, "teal", "roof"),
  house(69.2, 31.4, 0.2, 2.9, 1.8, 2.3, 1.1, "orange", "roof"), house(78.4, 30.2, -0.2, 2.8, 2.3, 2.2, 1.2, "gold", "leather"), house(82.8, 27.2, -0.4, 2.7, 1.6, 2.2, 1.1, "cream", "roof"),
  // The church in the middle of it
  house(73.6, 31.2, 0.05, 2.6, 2.3, 4.4, 1.7, "paper", "roof"),
  // The depot
  house(90.2, 19.6, -0.12, 7.6, 2.7, 4.2, 0.5, "steel", "teal"),
];
/** On a strip of land across the lake. Seen from a long way off, always. */
export const FAR_SHORE: House[] = [
  house(54.5, -35.2, 0.1, 2.6, 1.6, 2.2, 1.1, "redBoards", "roof"), house(58.2, -35.8, -0.1, 2.4, 2.0, 2.2, 1.1, "cream", "roof"), house(61.6, -35.0, 0.15, 2.8, 1.5, 2.2, 1.1, "gold", "roof"),
  house(69.8, -35.6, -0.1, 2.6, 1.7, 2.2, 1.1, "cream", "leather"), house(73.2, -35.0, 0.1, 2.5, 1.5, 2.2, 1.1, "redBoards", "roof"),
];

/** Other ground that trees keep off: x, z and radius. */
export const YARDS: [number, number, number][] = [[31, 26, 5], [28.5, 21.5, 3], [58.8, 28.5, 4.5], [98.5, 24.5, 4], [103.5, 22.8, 3], [106.8, 30.5, 3], [83.6, 0, 7]];
/** The lane on the side of the road where the camera is, past all of them. */
export const laneZ = (x: number) => 20.6 + Math.sin(x * 0.085 + 0.6) * 1.7;
export const laneGlsl = "(20.6 + sin(p.x * 0.085 + 0.6) * 1.7)";
