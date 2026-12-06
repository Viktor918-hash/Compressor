// round 48: головний компресор — план стиснення та справжні кодеки (MozJPEG, UPNG)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import {
  compressedName,
  fitSize,
  isJpegFile,
  isPngFile,
  pickSmaller,
  pngColorsForQuality,
} from "../src/components/Hero/compressPlan.js";

const require = createRequire(import.meta.url);

test("pngColorsForQuality: ≥90 без втрат, далі 256/128/64", () => {
  assert.equal(pngColorsForQuality(95), 0);
  assert.equal(pngColorsForQuality(90), 0);
  assert.equal(pngColorsForQuality(80), 256);
  assert.equal(pngColorsForQuality(60), 128);
  assert.equal(pngColorsForQuality(40), 64);
});

test("fitSize: обмежує більшу сторону й не збільшує", () => {
  assert.deepEqual(fitSize(4000, 3000, 1920), { width: 1920, height: 1440 });
  assert.deepEqual(fitSize(800, 600, 1920), { width: 800, height: 600 });
  assert.deepEqual(fitSize(3000, 4000, 0), { width: 3000, height: 4000 });
});

test("pickSmaller: оригінал, якщо результат не менший; HEIC завжди конвертується", () => {
  const orig = { size: 100 };
  assert.equal(pickSmaller(orig, { size: 90 }).size, 90);
  assert.equal(pickSmaller(orig, { size: 100 }), orig);
  assert.equal(pickSmaller(orig, { size: 150 }, { mustConvert: true }).size, 150);
});

test("compressedName і визначення формату", () => {
  assert.equal(compressedName("IMG_1.HEIC", { heic: true }), "IMG_1.jpg");
  assert.equal(compressedName("a.png"), "a.png");
  assert.ok(isPngFile({ name: "x.PNG", type: "" }));
  assert.ok(isJpegFile({ name: "x.jpeg", type: "" }));
  assert.ok(!isJpegFile({ name: "x.webp", type: "image/webp" }));
});

// Фото-подібний растр: плавні градієнти + шум
function photoLike(w, h) {
  const data = new Uint8ClampedArray(w * h * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = (x / w) * 255 + rnd() * 12;
      data[i + 1] = (y / h) * 255 + rnd() * 12;
      data[i + 2] = 128 + Math.sin(x / 9) * 60;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h };
}

test("MozJPEG: валідний JPEG, нижча якість — менший файл", async () => {
  const { init, default: encode } = await import("@jsquash/jpeg/encode.js");
  const wasm = readFileSync(require.resolve("@jsquash/jpeg/codec/enc/mozjpeg_enc.wasm"));
  await init(await WebAssembly.compile(wasm));
  const img = photoLike(320, 240);
  const hi = new Uint8Array(await encode(img, { quality: 90 }));
  const lo = new Uint8Array(await encode(img, { quality: 50 }));
  assert.deepEqual([...hi.slice(0, 3)], [0xff, 0xd8, 0xff]);
  assert.ok(lo.length < hi.length, `${lo.length} < ${hi.length}`);
});

test("UPNG: палітра 256 значно менша за PNG без втрат, прозорість лишається", async () => {
  const UPNG = require("upng-js");
  const img = photoLike(320, 240);
  // прозора смуга вгорі (як фон у логотипа)
  for (let i = 0; i < img.width * 40; i++) img.data[i * 4 + 3] = 0;
  const lossless = UPNG.encode([img.data.buffer], img.width, img.height, 0);
  const pal = UPNG.encode([img.data.buffer], img.width, img.height, 256);
  assert.ok(pal.byteLength < lossless.byteLength * 0.6, `${pal.byteLength} vs ${lossless.byteLength}`);
  const back = UPNG.decode(pal);
  assert.equal(back.width, 320);
  assert.equal(new Uint8Array(UPNG.toRGBA8(back)[0])[3], 0);
});
