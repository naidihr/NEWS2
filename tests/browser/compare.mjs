import { readFileSync } from 'node:fs';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

/** Compares two screenshots over the area they share. Returns the share of pixels that differ, and an image of them */
export function compare(expected, actual) {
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
  return { share: count / (width * height), size: [a.width, a.height, b.width, b.height], image: PNG.sync.write(diff) };
}
