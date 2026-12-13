type Coord = [number, number];

function sqSegmentDist(p: Coord, a: Coord, b: Coord): number {
  let x = a[0];
  let y = a[1];
  let dx = b[0] - x;
  let dy = b[1] - y;
  if (dx !== 0 || dy !== 0) {
    const t = ((p[0] - x) * dx + (p[1] - y) * dy) / (dx * dx + dy * dy);
    if (t > 1) {
      x = b[0];
      y = b[1];
    } else if (t > 0) {
      x += dx * t;
      y += dy * t;
    }
  }
  dx = p[0] - x;
  dy = p[1] - y;
  return dx * dx + dy * dy;
}

function roundCoord(c: number[]): Coord {
  return [Math.round(c[0] * 1e5) / 1e5, Math.round(c[1] * 1e5) / 1e5];
}

/**
 * Iterative Douglas-Peucker LineString simplification (tolerance in degrees, default ~14m)
 * with 5-decimal coordinate rounding (~1.1m precision). Always preserves start and end points.
 */
export function simplifyCoords(coords: number[][], tolerance = 0.00013): Coord[] {
  const len = coords.length;
  if (len <= 2) return coords.map(roundCoord);

  const sqTol = tolerance * tolerance;
  const keep = new Uint8Array(len);
  keep[0] = 1;
  keep[len - 1] = 1;

  const stack: [number, number][] = [[0, len - 1]];
  while (stack.length) {
    const [first, last] = stack.pop()!;
    let maxDist = 0;
    let index = -1;
    const a: Coord = [coords[first][0], coords[first][1]];
    const b: Coord = [coords[last][0], coords[last][1]];

    for (let i = first + 1; i < last; i++) {
      const dist = sqSegmentDist([coords[i][0], coords[i][1]], a, b);
      if (dist > maxDist) {
        maxDist = dist;
        index = i;
      }
    }

    if (maxDist > sqTol && index !== -1) {
      keep[index] = 1;
      if (index - first > 1) stack.push([first, index]);
      if (last - index > 1) stack.push([index, last]);
    }
  }

  const out: Coord[] = [];
  for (let i = 0; i < len; i++) {
    if (keep[i]) out.push(roundCoord(coords[i]));
  }
  return out.length >= 2 ? out : [roundCoord(coords[0]), roundCoord(coords[len - 1])];
}

export function simplifyLineString(geom: GeoJSON.LineString, tolerance = 0.00013): GeoJSON.LineString {
  return {
    type: "LineString",
    coordinates: simplifyCoords(geom.coordinates, tolerance),
  };
}
