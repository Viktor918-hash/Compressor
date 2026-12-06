// round 48: стиснення на головній — MozJPEG для JPEG, палітра для PNG,
// HEIC → JPEG. WebP і будь-яка помилка нових кодеків → старий шлях
// (browser-image-compression), тож гірше, ніж було, не стане.
import imageCompression from "browser-image-compression";
// Скрипт воркера бібліотеки віддаємо зі свого домену (не з jsdelivr).
import compressionWorkerUrl from "browser-image-compression/dist/browser-image-compression.js?url";
import { abortError, decodeImage, isHeic } from "../../utils/decodeImage.js";
import { fitSize, isJpegFile, isPngFile, pickSmaller, pngColorsForQuality } from "./compressPlan.js";

let worker = null;
let nextId = 1;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./encodeWorker.js", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const job = pending.get(data.id);
      if (!job) return;
      pending.delete(data.id);
      if (data.ok) job.resolve(data.buffer);
      else job.reject(new Error(data.error));
    };
    worker.onerror = (event) => {
      const error = new Error(event?.message || "encode worker failed");
      for (const job of pending.values()) job.reject(error);
      pending.clear();
      worker?.terminate();
      worker = null;
    };
  }
  return worker;
}

function encodeInWorker(msg, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(abortError());
    const id = nextId++;
    const onAbort = () => {
      pending.delete(id);
      // скасувати wasm-кодування можна лише зупинкою воркера
      worker?.terminate();
      worker = null;
      for (const job of pending.values()) job.reject(abortError());
      pending.clear();
      reject(abortError());
    };
    signal?.addEventListener("abort", onAbort, { once: true });
    pending.set(id, {
      resolve: (v) => {
        signal?.removeEventListener("abort", onAbort);
        resolve(v);
      },
      reject: (e) => {
        signal?.removeEventListener("abort", onAbort);
        reject(e);
      },
    });
    getWorker().postMessage({ id, ...msg }, [msg.buffer]);
  });
}

async function rasterize(file, maxSide, { flattenWhite = false } = {}) {
  const decoded = await decodeImage(file);
  try {
    const { width, height } = fitSize(decoded.width, decoded.height, maxSide);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (flattenWhite) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, width, height);
    }
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(decoded.image, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    canvas.width = canvas.height = 0;
    return { buffer: data.buffer, width, height };
  } finally {
    decoded.release();
  }
}

async function legacyCompress(file, { quality, keepSize, maxSide }, signal) {
  const options = {
    initialQuality: quality / 100,
    useWebWorker: true,
    libURL: compressionWorkerUrl,
    signal,
  };
  if (keepSize) options.alwaysKeepResolution = true;
  else options.maxWidthOrHeight = maxSide;
  return imageCompression(file, options);
}

/**
 * Стискає один файл. Повертає Blob: менший за оригінал — або сам оригінал.
 * HEIC завжди повертається як JPEG.
 */
export async function compressImageFile(file, { quality, keepSize, maxSide }, signal) {
  const heic = isHeic(file);
  const limit = keepSize ? 0 : maxSide;
  const kind = heic || isJpegFile(file) ? "jpeg" : isPngFile(file) ? "png" : null;

  if (kind) {
    try {
      const raster = await rasterize(file, limit, { flattenWhite: kind === "jpeg" });
      if (signal?.aborted) throw abortError();
      const out = await encodeInWorker(
        { kind, ...raster, quality, colors: pngColorsForQuality(quality) },
        signal
      );
      const blob = new Blob([out], { type: kind === "jpeg" ? "image/jpeg" : "image/png" });
      return pickSmaller(file, blob, { mustConvert: heic });
    } catch (error) {
      if (error?.name === "AbortError") throw error;
      if (heic) throw error; // для HEIC старого шляху немає
      // запасний шлях нижче
    }
  }
  const result = await legacyCompress(file, { quality, keepSize, maxSide }, signal);
  return pickSmaller(file, result);
}
