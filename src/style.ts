import type { ExpressionSpecification, StyleSpecification } from "maplibre-gl";

// No `glyphs` address: the map then draws labels with the phone's own fonts, which
// keeps the page free of outside requests and covers Hindi and Marathi names too.
const font = ["sans-serif"];

const width = (low: number, high: number): ExpressionSpecification => [
  "interpolate",
  ["exponential", 1.6],
  ["zoom"],
  11,
  low,
  18,
  high,
];

const MAIN = ["motorway", "trunk", "primary"];
const MIDDLE = ["secondary", "tertiary"];
const PATHS = ["footway", "path", "steps", "pedestrian", "track", "cycleway"];

/** The plain theme. Colours only: what is on the map comes from the city file. */
export function plainStyle(source: string): StyleSpecification {
  const from = { source: "city", "source-layer": "roads" } as const;
  const round = { "line-cap": "round", "line-join": "round" } as const;
  return {
    version: 8,
    sources: {
      city: {
        type: "vector",
        url: source,
        attribution:
          '<a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>, Overture Maps Foundation',
      },
    },
    layers: [
      { id: "land", type: "background", paint: { "background-color": "#f3efe6" } },
      {
        id: "green",
        type: "fill",
        source: "city",
        "source-layer": "green",
        paint: { "fill-color": "#cfe2bd" },
      },
      {
        id: "water",
        type: "fill",
        source: "city",
        "source-layer": "water",
        filter: ["==", ["geometry-type"], "Polygon"],
        paint: { "fill-color": "#a5cede" },
      },
      {
        id: "streams",
        type: "line",
        source: "city",
        "source-layer": "water",
        filter: ["==", ["geometry-type"], "LineString"],
        paint: { "line-color": "#a5cede", "line-width": width(0.5, 5) },
      },
      {
        id: "rail",
        type: "line",
        ...from,
        filter: ["==", ["get", "kind"], "rail"],
        paint: { "line-color": "#b3aca0", "line-width": 1.5, "line-dasharray": [4, 2] },
      },
      {
        id: "paths",
        type: "line",
        ...from,
        filter: ["in", ["get", "kind"], ["literal", PATHS]],
        paint: { "line-color": "#b98f5f", "line-width": width(0.5, 3), "line-dasharray": [2, 1.5] },
      },
      {
        id: "streets-edge",
        type: "line",
        ...from,
        minzoom: 13,
        filter: ["!", ["in", ["get", "kind"], ["literal", [...MAIN, ...MIDDLE, ...PATHS, "rail"]]]],
        layout: round,
        paint: { "line-color": "#d8d0c0", "line-width": width(1.2, 18) },
      },
      {
        id: "streets",
        type: "line",
        ...from,
        filter: ["!", ["in", ["get", "kind"], ["literal", [...MAIN, ...MIDDLE, ...PATHS, "rail"]]]],
        layout: round,
        paint: { "line-color": "#ffffff", "line-width": width(0.6, 15) },
      },
      {
        id: "middle-roads",
        type: "line",
        ...from,
        filter: ["in", ["get", "kind"], ["literal", MIDDLE]],
        layout: round,
        paint: { "line-color": "#fbe3a4", "line-width": width(1.4, 20) },
      },
      {
        id: "main-roads",
        type: "line",
        ...from,
        filter: ["in", ["get", "kind"], ["literal", MAIN]],
        layout: round,
        paint: { "line-color": "#f2b56b", "line-width": width(2, 26) },
      },
      {
        id: "road-names",
        type: "symbol",
        ...from,
        minzoom: 13,
        filter: ["has", "name"],
        layout: {
          "symbol-placement": "line",
          "text-field": ["get", "name"],
          "text-font": font,
          "text-size": 12,
        },
        paint: { "text-color": "#5c5346", "text-halo-color": "#ffffff", "text-halo-width": 1.5 },
      },
      {
        id: "water-names",
        type: "symbol",
        source: "city",
        "source-layer": "water",
        minzoom: 12,
        filter: ["has", "name"],
        layout: { "text-field": ["get", "name"], "text-font": font, "text-size": 12 },
        paint: { "text-color": "#2f6b80", "text-halo-color": "#ffffff", "text-halo-width": 1 },
      },
    ],
  };
}
