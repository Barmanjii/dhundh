import { greatCircleDistance, gridPathCells, latLngToCell, UNITS } from "h3-js";

/** One position reported by the phone. */
export interface Fix {
  t: number; // milliseconds since 1970
  lat: number;
  lon: number;
  acc: number; // the real position is probably within this many metres
}

/** Hexagons about 50 m across: close to one street and the buildings along it. */
export const RESOLUTION = 11;

// Starting guesses. The walk test exists to check them.
export const MAX_ACCURACY_M = 50;
export const MAX_JOIN_MS = 60_000;
export const MAX_SPEED_KMH = 150;

export type Verdict = "ok" | "inaccurate" | "jump";

export function metres(a: Fix, b: Fix): number {
  return greatCircleDistance([a.lat, a.lon], [b.lat, b.lon], UNITS.m);
}

/** Decide whether a position is good enough to clear fog. `last` is the last good one. */
export function judge(last: Fix | undefined, fix: Fix): Verdict {
  if (fix.acc > MAX_ACCURACY_M) return "inaccurate";
  if (last) {
    const hours = Math.max(fix.t - last.t, 1) / 3_600_000;
    // Standing still, two positions can differ by their combined error, which is not movement.
    const moved = Math.max(0, metres(last, fix) - last.acc - fix.acc);
    if (moved / 1000 / hours > MAX_SPEED_KMH) return "jump";
  }
  return "ok";
}

/**
 * The hexagons a good position opens. Positions arrive as dots, so two close in
 * time are joined by a line of hexagons. After a long gap we don't know the
 * route, and guessing one would open streets nobody walked.
 */
export function cellsFor(last: Fix | undefined, fix: Fix): string[] {
  const here = latLngToCell(fix.lat, fix.lon, RESOLUTION);
  if (!last || fix.t - last.t > MAX_JOIN_MS) return [here];
  return gridPathCells(latLngToCell(last.lat, last.lon, RESOLUTION), here);
}

export interface Step {
  verdict: Verdict;
  cells: string[];
  moved: number; // metres to add to the distance walked
  last: Fix | undefined; // pass this to the next step
}

/** Take one position into account. The live map and the results both use this, so they agree. */
export function step(last: Fix | undefined, fix: Fix): Step {
  const verdict = judge(last, fix);
  if (verdict !== "ok") return { verdict, cells: [], moved: 0, last };
  const cells = cellsFor(last, fix);
  const moved = last ? metres(last, fix) : 0;
  // Standing still, GPS wobble would add up to a long walk. Stay put until the move is clear.
  if (last && moved < Math.max(10, fix.acc)) {
    return { verdict, cells, moved: 0, last: { ...last, t: fix.t } };
  }
  return { verdict, cells, moved, last: fix };
}
