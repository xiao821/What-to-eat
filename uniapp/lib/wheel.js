export const wheelColors = [
  "#f6a99a",
  "#f4c48c",
  "#d8c4ea",
  "#b9d7bb",
  "#b9ddea",
  "#f4deb4",
  "#ecd3c0",
  "#e3d6a3",
];
export function wheelSegments(items) {
  const total = items.reduce(
    (sum, item) => sum + Math.max(1, Number(item.weight) || 1),
    0,
  );
  let cursor = 0;
  return items.map((item, index) => {
    const degrees = (Math.max(1, Number(item.weight) || 1) / total) * 360;
    const segment = {
      ...item,
      start: cursor,
      degrees,
      center: cursor + degrees / 2,
      color: wheelColors[index % wheelColors.length],
    };
    cursor += degrees;
    return segment;
  });
}
export function pickSegment(segments, random = Math.random()) {
  const point = Math.min(Math.max(random, 0), 1 - Number.EPSILON) * 360;
  return (
    segments.find((s) => point < s.start + s.degrees) ||
    segments[segments.length - 1]
  );
}
export function targetRotation(previous, center) {
  // Segments use 0° at twelve o'clock and grow clockwise. Stop the chosen
  // segment's center under the fixed top pointer, after five full turns.
  const target = (360 - center) % 360;
  return previous + 1800 + ((target - (previous % 360) + 360) % 360);
}
export function wheelBackground(segments) {
  let paths = "";
  for (const s of segments) {
    const point = (deg) => [
      150 + 146 * Math.sin((deg * Math.PI) / 180),
      150 - 146 * Math.cos((deg * Math.PI) / 180),
    ];
    if (s.degrees >= 359.999) {
      paths += `<circle cx="150" cy="150" r="146" fill="${s.color}"/>`;
      continue;
    }
    const [x1, y1] = point(s.start),
      [x2, y2] = point(s.start + s.degrees);
    paths += `<path d="M150 150 L${x1} ${y1} A146 146 0 ${s.degrees > 180 ? 1 : 0} 1 ${x2} ${y2} Z" fill="${s.color}" stroke="#fff9eb" stroke-width="3"/>`;
  }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">${paths}</svg>`)}`;
}
