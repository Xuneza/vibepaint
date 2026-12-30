// Trace the edge of a selection mask along pixel boundaries.
const most = 200000; // Very noisy masks fall back to a tint.
export function outline(
  inside: (x: number, y: number) => boolean,
  [l, t, r, b]: number[],
): Path2D | null {
  const wide = r - l + 2,
    id = (x: number, y: number) => (y - t) * wide + (x - l);
  const next = new Map<number, number[]>();
  let count = 0;
  const edge = (x1: number, y1: number, x2: number, y2: number) => {
    const from = id(x1, y1),
      list = next.get(from);
    if (list) list.push(id(x2, y2));
    else next.set(from, [id(x2, y2)]);
    count++;
  };
  for (let y = t; y < b; y++) {
    if (count > most) return null;
    for (let x = l; x < r; x++) {
      if (!inside(x, y)) continue;
      if (y === t || !inside(x, y - 1)) edge(x, y, x + 1, y);
      if (x === r - 1 || !inside(x + 1, y)) edge(x + 1, y, x + 1, y + 1);
      if (y === b - 1 || !inside(x, y + 1)) edge(x + 1, y + 1, x, y + 1);
      if (x === l || !inside(x - 1, y)) edge(x, y + 1, x, y);
    }
  }
  const path = new Path2D();
  const point = (n: number) => [(n % wide) + l, Math.floor(n / wide) + t];
  for (const start of next.keys()) {
    while (next.get(start)!.length) {
      let at = start,
        heading = 0;
      const [sx, sy] = point(start);
      path.moveTo(sx, sy);
      do {
        const to = next.get(at)!.pop()!;
        // Only corners need a vertex.
        if (heading && to - at !== heading)
          path.lineTo(...(point(at) as [number, number]));
        heading = to - at;
        at = to;
      } while (at !== start);
      path.closePath();
    }
  }
  return path;
}
