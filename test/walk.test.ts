import { latLngToCell } from "h3-js";
import { expect, describe as group, test } from "vitest";
import { splitWalks, type WalkEvent } from "../src/events";
import { fogShape } from "../src/fog";
import { describe, results } from "../src/results";
import { cellsFor, type Fix, judge, RESOLUTION, step } from "../src/walk";

// Made-up positions, moving north from the centre of Pune. 0.001 degrees is about 111 m.
const at = (seconds: number, north = 0, acc = 10): Fix => ({
  t: seconds * 1000,
  lat: 18.52 + north,
  lon: 73.8567,
  acc,
});

group("which positions count", () => {
  test("a good one does", () => expect(judge(undefined, at(0))).toBe("ok"));
  test("a vague one does not", () => expect(judge(undefined, at(0, 0, 51))).toBe("inaccurate"));
  test("a jump across the city does not", () => {
    expect(judge(at(0), at(5, 0.05))).toBe("jump");
  });
  test("a train ride does", () => expect(judge(at(0), at(60, 0.013))).toBe("ok"));
  test("wobble inside the accuracy circle is not a jump", () => {
    expect(judge(at(0, 0, 40), at(1, 0.0006, 40))).toBe("ok");
  });
});

group("opening areas", () => {
  test("two close positions are joined without holes", () => {
    const cells = cellsFor(at(0), at(50, 0.003));
    expect(cells.length).toBeGreaterThan(5);
    expect(cells[0]).toBe(latLngToCell(18.52, 73.8567, RESOLUTION));
  });
  test("a long gap is not guessed", () => {
    expect(cellsFor(at(0), at(61, 0.003))).toEqual([latLngToCell(18.523, 73.8567, RESOLUTION)]);
  });
  test("standing still adds no distance", () => {
    let last: Fix | undefined;
    let distance = 0;
    for (let i = 0; i < 600; i++) {
      const next = step(last, at(i, (i % 2) * 0.00005));
      last = next.last;
      distance += next.moved;
    }
    expect(distance).toBe(0);
  });
  test("a slow walk is still measured", () => {
    let last: Fix | undefined;
    let distance = 0;
    for (let i = 0; i <= 1000; i++) {
      const next = step(last, at(i, i * 0.00001));
      last = next.last;
      distance += next.moved;
    }
    expect(distance).toBeGreaterThan(1080);
    expect(distance).toBeLessThan(1120);
  });
});

group("fog", () => {
  test("covers everything at first", () => {
    expect(fogShape([]).features).toHaveLength(1);
    expect(fogShape([]).features[0]?.geometry.coordinates).toHaveLength(1);
  });
  test("gets a hole for a cleared area", () => {
    const [cell] = cellsFor(undefined, at(0));
    expect(fogShape([cell!]).features[0]?.geometry.coordinates).toHaveLength(2);
  });
  test("stays on a block that was walked around", () => {
    const [centre] = cellsFor(undefined, at(0));
    const ring = new Set<string>();
    for (let angle = 0; angle < 360; angle += 5) {
      const a = (angle * Math.PI) / 180;
      ring.add(
        latLngToCell(18.52 + 0.0009 * Math.cos(a), 73.8567 + 0.00095 * Math.sin(a), RESOLUTION),
      );
    }
    ring.delete(centre!);
    expect(fogShape(ring).features.length).toBeGreaterThan(1);
  });
});

group("results", () => {
  const walk: WalkEvent[] = [
    { type: "start", t: 0, battery: 80, homeScreen: true },
    { type: "awake", t: 0 },
    { type: "fix", ...at(10) },
    { type: "fix", ...at(40, 0.0005) },
    { type: "fix", ...at(41, 0.0005, 200) },
    { type: "hidden", t: 50_000 },
    { type: "visible", t: 170_000 },
    { type: "fix", ...at(200, 0.001) },
    { type: "fix", ...at(1790, 0.0015) },
    { type: "stop", t: 1_800_000, battery: 74 },
  ];
  const r = results(walk, 0);

  test("measures battery, gaps and hidden time", () => {
    expect(r.batteryPerHour).toBe(12);
    expect(r.longGaps).toBe(2);
    expect(r.longestGapSeconds).toBe(1590);
    expect(r.hiddenSeconds).toBe(120);
    expect(r.usedPercent).toBe(80);
    expect(r.keptAwake).toBe(true);
  });
  test("the text to share has no position in it", () => {
    const text = JSON.stringify(describe(r));
    expect(text).not.toMatch(/18\.5|73\.8/);
  });
  test("a walk with no positions still gives results", () => {
    expect(describe(results([{ type: "start", t: 0, homeScreen: false }], 5000))).toBeTruthy();
  });
  test("walks are split at each start", () => {
    expect(splitWalks([...walk, { type: "start", t: 1, homeScreen: false }])).toHaveLength(2);
  });
});
