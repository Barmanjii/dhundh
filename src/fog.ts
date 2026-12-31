import type { FeatureCollection, Polygon, Position } from "geojson";
import { cellsToMultiPolygon } from "h3-js";

const WORLD: Position[] = [
  [-180, -85],
  [180, -85],
  [180, 85],
  [-180, 85],
  [-180, -85],
];

/** Fog is one shape that covers the world, with a hole for each cleared area. */
export function fogShape(cells: Iterable<string>): FeatureCollection<Polygon> {
  const cleared = cellsToMultiPolygon([...cells], true);
  // Each cleared area is an outline, then the outlines of any fog left inside it,
  // which happens when someone walks around a block.
  const holes = cleared.map(([outline]) => outline!);
  const islands = cleared.flatMap(([, ...inside]) => inside);
  return {
    type: "FeatureCollection",
    features: [[WORLD, ...holes], ...islands.map((island) => [island])].map((coordinates) => ({
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates },
    })),
  };
}
