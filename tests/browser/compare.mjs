import { readFileSync } from 'node:fs';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

/** Compares two screenshots over the area they share. Returns the share of pixels that differ, the share that differ outside the given boxes, and an image of them */
export function compare(expected, actual, boxes = []) {
  const [a, b] = [expected, actual].map((s) => PNG.sync.read(typeof s === 'string' ? readFileSync(s) : s));
  const width = Math.min(a.width, b.width);
  const height = Math.min(a.height, b.height);
  const crop = (png) => {
    const out = new PNG({ width, height });
    PNG.bitblt(png, out, 0, 0, width, height, 0, 0);
    return out;
  };
  const diff = new PNG({ width, height });
  const count = pixelmatch(crop(a).data, crop(b).data, diff.data, width, height, { threshold: 0.2 });
  let outside = 0;
  for (let i = 0; i < width * height; i++) {
    const [red, green, blue] = diff.data.subarray(i * 4, i * 4 + 3);
    if (red !== 255 || green || blue) continue; // pixelmatch marks a difference in pure red
    const [x, y] = [i % width, Math.floor(i / width)];
    if (!boxes.some((b) => x >= b[0] && y >= b[1] && x <= b[2] && y <= b[3])) outside++;
  }
  return { share: count / (width * height), outside: outside / (width * height), size: [a.width, a.height, b.width, b.height], image: PNG.sync.write(diff) };
}
