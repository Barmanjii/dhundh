import type { FeatureCollection, Polygon } from "geojson";
import {
  addProtocol,
  type GeoJSONSource,
  Map as LibreMap,
  Marker,
  type StyleSpecification,
  setWorkerUrl,
} from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import workerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { FileSource, PMTiles, Protocol } from "pmtiles";
import { plainStyle } from "./style";
import type { Fix } from "./walk";

setWorkerUrl(workerUrl);

const PUNE: [number, number] = [73.8567, 18.5204];

/**
 * Download the whole city once (about 4 MB) instead of asking for it piece by
 * piece. The map then keeps working without a signal, and nobody can tell which
 * streets are being looked at.
 */
async function loadCity(city: string): Promise<string> {
  const response = await fetch(`cities/${city}.pmtiles`);
  if (!response.ok) throw new Error(`The city map did not load (${response.status})`);
  const file = new File([await response.blob()], city);
  const protocol = new Protocol();
  protocol.add(new PMTiles(new FileSource(file)));
  addProtocol("pmtiles", protocol.tile);
  return `pmtiles://${city}`;
}

/** A circle on the ground, as a shape, so that it grows and shrinks with the map. */
function circle({ lat, lon, acc }: Fix): FeatureCollection<Polygon> {
  const points = Array.from({ length: 49 }, (_, i) => {
    const angle = (i / 48) * 2 * Math.PI;
    const north = (acc * Math.cos(angle)) / 111_320;
    const east = (acc * Math.sin(angle)) / (111_320 * Math.cos((lat * Math.PI) / 180));
    return [lon + east, lat + north];
  });
  const geometry: Polygon = { type: "Polygon", coordinates: [points] };
  return { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry }] };
}

const nothing: FeatureCollection = { type: "FeatureCollection", features: [] };

function withFog(style: StyleSpecification, fog: FeatureCollection): StyleSpecification {
  return {
    ...style,
    sources: {
      ...style.sources,
      // tolerance 0: don't simplify, or neighbouring hexagons would show thin cracks.
      fog: { type: "geojson", data: fog, tolerance: 0 },
      accuracy: { type: "geojson", data: nothing },
    },
    layers: [
      ...style.layers,
      {
        id: "fog",
        type: "fill",
        source: "fog",
        paint: { "fill-color": "#222b3a", "fill-opacity": 0.86 },
      },
      {
        id: "fog-edge",
        type: "line",
        source: "fog",
        paint: {
          "line-color": "#222b3a",
          "line-opacity": 0.5,
          "line-width": ["interpolate", ["exponential", 2], ["zoom"], 12, 1, 18, 26],
          "line-blur": ["interpolate", ["exponential", 2], ["zoom"], 12, 1, 18, 24],
        },
      },
      {
        id: "accuracy",
        type: "fill",
        source: "accuracy",
        paint: { "fill-color": "#e4572e", "fill-opacity": 0.18 },
      },
    ],
  };
}

export async function createMap(container: HTMLElement, fog: FeatureCollection) {
  const map = new LibreMap({
    container,
    style: withFog(plainStyle(await loadCity("pune")), fog),
    center: PUNE,
    zoom: 13,
    minZoom: 9,
    maxZoom: 19,
    attributionControl: { compact: true },
    dragRotate: false,
    pitchWithRotate: false,
  });
  map.touchZoomRotate.disableRotation();

  const dot = document.createElement("div");
  dot.className = "dot";
  dot.setAttribute("aria-label", "You are here");
  const marker = new Marker({ element: dot });

  let follow = true;
  let here: Fix | undefined;
  map.on("dragstart", () => {
    follow = false;
  });
  await new Promise<void>((resolve) => map.once("load", () => resolve()));

  const centre = (animate: boolean) => {
    if (!here) return;
    // Keep the dot in the middle of the part of the map the sheet doesn't cover.
    const sheet = innerWidth < 700 ? (document.querySelector(".sheet")?.clientHeight ?? 0) : 0;
    map.easeTo({
      padding: { bottom: sheet },
      center: [here.lon, here.lat],
      zoom: Math.max(map.getZoom(), 16),
      animate,
    });
  };

  return {
    showFog: (shape: FeatureCollection) => map.getSource<GeoJSONSource>("fog")?.setData(shape),
    showPosition(fix: Fix) {
      const first = !here;
      here = fix;
      marker.setLngLat([fix.lon, fix.lat]).addTo(map);
      map.getSource<GeoJSONSource>("accuracy")?.setData(circle(fix));
      if (follow) centre(!first);
    },
    recentre() {
      follow = true;
      centre(true);
    },
  };
}
