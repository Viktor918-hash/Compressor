// round 48: аргументи ffmpeg для GIF-інструментів
import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCompressGifArgs,
  buildVideoToGifArgs,
  gifFilter,
  gifOutputName,
  parseStartTime,
} from "../src/components/GifTools/gifArgs.js";

test("gifFilter: без параметрів — лише палітра", () => {
  assert.equal(
    gifFilter({ colors: 128 }),
    "split[a][b];[a]palettegen=max_colors=128:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=3:diff_mode=rectangle"
  );
});

test("gifFilter: fps і ширина без збільшення ідуть перед палітрою", () => {
  const f = gifFilter({ fps: 10, maxWidth: 320, colors: 32 });
  assert.ok(f.startsWith("fps=10,scale='min(320,iw)':-1:flags=lanczos,split[a][b];"));
  assert.ok(f.includes("max_colors=32"));
});

test("buildCompressGifArgs: рівні й запасний рівень", () => {
  const strong = buildCompressGifArgs("/input/source.gif", "strong");
  assert.deepEqual(strong.slice(0, 4), ["-hide_banner", "-i", "/input/source.gif", "-filter_complex"]);
  assert.ok(strong[4].includes("fps=10") && strong[4].includes("max_colors=32"));
  assert.equal(strong.at(-1), "output.gif");
  assert.ok(buildCompressGifArgs("/i.gif", "bogus")[4].includes("max_colors=64"));
  assert.ok(!buildCompressGifArgs("/i.gif", "light")[4].includes("scale='"));
});

test("buildVideoToGifArgs: -ss лише якщо старт > 0, -t перед -i", () => {
  const a = buildVideoToGifArgs("/input/v.mp4", { start: 0, duration: 5, width: 480, fps: 10 });
  assert.deepEqual(a.slice(0, 5), ["-hide_banner", "-t", "5", "-i", "/input/v.mp4"]);
  const b = buildVideoToGifArgs("/input/v.mp4", { start: 65.5, duration: 10, width: 320, fps: 15 });
  assert.deepEqual(b.slice(0, 7), ["-hide_banner", "-ss", "65.5", "-t", "10", "-i", "/input/v.mp4"]);
  assert.ok(b[8].startsWith("fps=15,scale='min(320,iw)'"));
});

test("parseStartTime: секунди, хв:сек, кома", () => {
  assert.equal(parseStartTime(""), 0);
  assert.equal(parseStartTime("12"), 12);
  assert.equal(parseStartTime("1:05"), 65);
  assert.equal(parseStartTime("2,5"), 2.5);
  for (const bad of ["abc", "1:75", "-3", "1:2:3"]) assert.ok(Number.isNaN(parseStartTime(bad)), bad);
});

test("gifOutputName", () => {
  assert.equal(gifOutputName("cat.gif", "-compressed"), "cat-compressed.gif");
  assert.equal(gifOutputName("clip.mov", ""), "clip.gif");
});
