import { keepAwake } from "./awake";
import { deleteEvents, loadEvents, saveEvent, splitWalks, type WalkEvent } from "./events";
import { fogShape } from "./fog";
import type { createMap } from "./map";
import { describe, results } from "./results";
import "./style.css";
import { type Fix, step } from "./walk";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const panels = ["ready", "walking", "ending", "done"].map((id) => $(id));

function show(id: "ready" | "walking" | "ending" | "done") {
  for (const panel of panels) panel.hidden = panel.id !== id;
}

function say(text: string) {
  $("message").textContent = text;
  $("message").hidden = !text;
}

const problem = (error: unknown) => say(error instanceof Error ? error.message : String(error));

function battery(id: string): number | undefined {
  const value = $<HTMLInputElement>(id).valueAsNumber;
  return Number.isNaN(value) ? undefined : value;
}

let walk: WalkEvent[] = [];
let last: Fix | undefined;
let latest: Fix | undefined;
let distance = 0;
let walkCells = new Set<string>();
const allCells = new Set<string>();
let map: Awaited<ReturnType<typeof createMap>> | undefined;
let stopTracking: (() => void) | undefined;

// One write at a time, so the stored list keeps its order.
let writes: Promise<unknown> = Promise.resolve();
function record(event: WalkEvent) {
  walk.push(event);
  writes = writes
    .then(() => saveEvent(event))
    .catch(() =>
      say(
        "This walk is not being saved. The phone may be out of space, or private browsing is on.",
      ),
    );
}

function take(fix: Fix): boolean {
  const next = step(last, fix);
  last = next.last;
  latest = fix;
  distance += next.moved;
  const before = allCells.size;
  for (const cell of next.cells) {
    walkCells.add(cell);
    allCells.add(cell);
  }
  return allCells.size > before;
}

function draw(newFog: boolean) {
  $("areas").textContent = $("dark-areas").textContent = `${walkCells.size}`;
  $("distance").textContent = `${(distance / 1000).toFixed(2)} km`;
  $("accuracy").textContent = latest ? `${Math.round(latest.acc)} m` : "Waiting";
  // Drawing the map costs battery, so skip it while the screen is dimmed.
  if (!map || !$("dark").hidden) return;
  if (newFog) map.showFog(fogShape(allCells));
  if (latest) map.showPosition(latest);
}

function explain(error: GeolocationPositionError) {
  if (error.code === error.PERMISSION_DENIED) {
    return "Location is off for this page. On iPhone, open Settings, Privacy & Security, Location Services, Safari Websites, and choose While Using the App. Then reload this page.";
  }
  return "Looking for your position. Step outside or away from tall buildings.";
}

function track() {
  let lastError = "";
  const watch = navigator.geolocation.watchPosition(
    ({ coords, timestamp }) => {
      const fix = {
        t: timestamp,
        lat: coords.latitude,
        lon: coords.longitude,
        acc: coords.accuracy,
      };
      // Some phones send an old position first.
      if (fix.t < (walk[0]?.t ?? 0) - 5000 || fix.t <= (latest?.t ?? 0)) return;
      if (lastError) say("");
      lastError = "";
      record({ type: "fix", ...fix });
      draw(take(fix));
      $("recentre").hidden = false;
    },
    (error) => {
      const message = explain(error);
      if (message === lastError) return;
      lastError = message;
      record({ type: "error", t: Date.now(), message: `Location error ${error.code}` });
      say(message);
    },
    { enableHighAccuracy: true, maximumAge: 0, timeout: 30_000 },
  );
  const seen = () => record({ type: document.hidden ? "hidden" : "visible", t: Date.now() });
  document.addEventListener("visibilitychange", seen);
  const sleep = keepAwake((awake) => record({ type: awake ? "awake" : "sleepy", t: Date.now() }));
  stopTracking = () => {
    navigator.geolocation.clearWatch(watch);
    document.removeEventListener("visibilitychange", seen);
    sleep();
    stopTracking = undefined;
  };
  show("walking");
}

function newWalk() {
  walk = [];
  last = latest = undefined;
  distance = 0;
  walkCells = new Set();
}

function showResults() {
  $("results").replaceChildren(
    ...describe(results(walk, Date.now())).map(([label, value]) => {
      const row = document.createElement("div");
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = label;
      dd.textContent = value;
      row.append(dt, dd);
      return row;
    }),
  );
  show("done");
}

function ready() {
  $("delete").hidden = allCells.size === 0;
  show("ready");
}

$("ready").addEventListener("submit", (event) => {
  event.preventDefault();
  say("");
  newWalk();
  const homeScreen = matchMedia("(display-mode: standalone)").matches;
  record({ type: "start", t: Date.now(), battery: battery("battery-start"), homeScreen });
  draw(false);
  track();
});

$("finish").addEventListener("click", () => {
  stopTracking?.();
  say("");
  show("ending");
});

$("ending").addEventListener("submit", (event) => {
  event.preventDefault();
  record({ type: "stop", t: Date.now(), battery: battery("battery-end") });
  showResults();
});

$("again").addEventListener("click", () => {
  say("");
  ready();
});
$("recentre").addEventListener("click", () => map?.recentre());
$("dim").addEventListener("click", () => {
  $("dark").hidden = false;
});
$("dark").addEventListener("dblclick", () => {
  $("dark").hidden = true;
  draw(true);
});

$("copy").addEventListener("click", async () => {
  const text = describe(results(walk, Date.now()))
    .map((row) => row.join(": "))
    .join("\n");
  try {
    await navigator.clipboard.writeText(text);
    say("Results copied.");
  } catch {
    say("Copying did not work. Take a screenshot instead.");
  }
});

$("save").addEventListener("click", () => {
  const day = new Date(walk[0]?.t ?? Date.now()).toISOString().slice(0, 10);
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([JSON.stringify(walk)], { type: "application/json" }));
  link.download = `walk-${day}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
});

let sure = false;
$("delete").addEventListener("click", async () => {
  if (!sure) {
    sure = true;
    $("delete").textContent = "Tap again to delete every walk on this phone";
    return;
  }
  await writes;
  await deleteEvents();
  location.reload();
});

async function begin() {
  const walks = splitWalks(await loadEvents());
  for (const old of walks) {
    newWalk();
    walk = old;
    for (const event of old) if (event.type === "fix") take(event);
  }
  const unfinished = walk.length > 0 && walk.at(-1)?.type !== "stop";
  // Ask the phone not to clear our storage when it runs low.
  void navigator.storage?.persist?.();

  // Tracking doesn't wait for the map, so a slow download never costs part of a walk.
  if (unfinished) {
    // The page is back. Without this, the time since the reload would count as hidden.
    record({ type: "visible", t: Date.now() });
    track();
    draw(false);
  } else {
    ready();
  }
  // The map is most of the code, so the page can be used before it arrives.
  const { createMap } = await import("./map").catch(() => {
    throw new Error("The map did not load. Walks are still recorded. Reload to try the map again.");
  });
  map = await createMap($("map"), fogShape(allCells));
  draw(true);
}

begin().catch(problem);
