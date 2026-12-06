// round 48: кодування JPEG (MozJPEG) і PNG (UPNG) поза головним потоком,
// щоб сторінка не "замерзала" на великих фото.
import encodeJpeg from "@jsquash/jpeg/encode.js";
import UPNG from "upng-js";

self.onmessage = async ({ data }) => {
  const { id, kind, buffer, width, height, quality, colors } = data;
  try {
    let out;
    if (kind === "jpeg") {
      out = await encodeJpeg({ data: new Uint8ClampedArray(buffer), width, height }, { quality });
    } else {
      out = UPNG.encode([buffer], width, height, colors);
    }
    self.postMessage({ id, ok: true, buffer: out }, [out]);
  } catch (error) {
    self.postMessage({ id, ok: false, error: String(error?.message || error) });
  }
};
