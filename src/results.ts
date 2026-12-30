import type { WalkEvent } from "./events";
import { type Fix, MAX_JOIN_MS, step } from "./walk";

export interface Results {
  minutes: number;
  kilometres: number;
  areas: number;
  positions: number;
  usedPercent: number;
  medianAccuracy: number | undefined;
  longestGapSeconds: number;
  longGaps: number;
  hiddenSeconds: number;
  batteryPerHour: number | undefined;
  homeScreen: boolean;
  keptAwake: boolean;
  errors: string[];
}

/** Work out the test results of one walk. `now` is used while it is still going. */
export function results(walk: WalkEvent[], now: number): Results {
  const start = walk[0]?.type === "start" ? walk[0] : undefined;
  const stop = walk.find((event) => event.type === "stop");
  const from = start?.t ?? now;
  const to = stop?.t ?? now;
  const fixes = walk.filter((event) => event.type === "fix");

  const cells = new Set<string>();
  let last: Fix | undefined;
  let used = 0;
  let distance = 0;
  for (const fix of fixes) {
    const next = step(last, fix);
    last = next.last;
    distance += next.moved;
    if (next.verdict === "ok") used++;
    for (const cell of next.cells) cells.add(cell);
  }

  // Gaps include the wait for the first position and the wait at the end.
  const times = [from, ...fixes.map((fix) => fix.t), to];
  const gaps = times.slice(1).map((time, i) => time - times[i]!);

  let hidden = 0;
  let hiddenSince: number | undefined;
  for (const event of walk) {
    if (event.type === "hidden") hiddenSince ??= event.t;
    if (event.type === "visible" && hiddenSince !== undefined) {
      hidden += event.t - hiddenSince;
      hiddenSince = undefined;
    }
  }
  if (hiddenSince !== undefined) hidden += to - hiddenSince;

  const accuracies = fixes.map((fix) => fix.acc).sort((a, b) => a - b);
  const hours = (to - from) / 3_600_000;
  const drop =
    start?.battery !== undefined && stop?.battery !== undefined
      ? start.battery - stop.battery
      : undefined;

  return {
    minutes: (to - from) / 60_000,
    kilometres: distance / 1000,
    areas: cells.size,
    positions: fixes.length,
    usedPercent: fixes.length ? (100 * used) / fixes.length : 0,
    medianAccuracy: accuracies[Math.floor(accuracies.length / 2)],
    longestGapSeconds: Math.max(0, ...gaps) / 1000,
    longGaps: gaps.filter((gap) => gap > MAX_JOIN_MS).length,
    hiddenSeconds: hidden / 1000,
    // The phone shows whole percents, so a few minutes says nothing useful.
    batteryPerHour: drop !== undefined && hours >= 0.25 ? drop / hours : undefined,
    homeScreen: start?.homeScreen ?? false,
    keptAwake: walk.some((event) => event.type === "awake"),
    errors: [...new Set(walk.flatMap((event) => (event.type === "error" ? [event.message] : [])))],
  };
}

/** The results as label and value pairs. No place or position is in here, so it is safe to share. */
export function describe(r: Results): [string, string][] {
  const rows: [string, string][] = [
    ["Opened from", r.homeScreen ? "Home Screen" : "browser"],
    ["Time", `${Math.round(r.minutes)} min`],
    ["Distance", `${r.kilometres.toFixed(2)} km`],
    ["Areas cleared", `${r.areas}`],
    ["Positions received", `${r.positions}, ${Math.round(r.usedPercent)}% good enough`],
    [
      "Typical accuracy",
      r.medianAccuracy === undefined ? "none" : `${Math.round(r.medianAccuracy)} m`,
    ],
    ["Longest gap", `${Math.round(r.longestGapSeconds)} s`],
    ["Gaps over a minute", `${r.longGaps}`],
    ["Page hidden for", `${Math.round(r.hiddenSeconds)} s`],
    ["Screen kept awake", r.keptAwake ? "yes" : "no"],
    [
      "Battery",
      r.batteryPerHour === undefined ? "not measured" : `${r.batteryPerHour.toFixed(1)}% an hour`,
    ],
  ];
  if (r.errors.length) rows.push(["Problems", r.errors.join("; ")]);
  return rows;
}
