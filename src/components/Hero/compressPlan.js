// round 48: як стискати кожен формат на головній (чиста логіка, тести в node).
//
// JPEG → MozJPEG (@jsquash/jpeg, Apache-2.0): на 10–20 % менше за JPEG
//        браузера при тій самій якості.
// PNG  → квантування палітри (UPNG.js, MIT): до 256 кольорів замість
//        мільйонів, прозорість зберігається. Це те, що роблять TinyPNG і
//        подібні: PNG без зміни розміру через canvas майже не зменшувався.
//        На високій якості (≥ 90) — без втрат, лише кращий deflate.
// WebP → як і раніше, browser-image-compression.
// HEIC → декодуємо (heic2any) і зберігаємо як JPEG: HEIC не відкривають
//        більшість сайтів і Windows; JPEG може вийти важчим за HEIC.

export const isPngFile = (file) =>
  file.type === "image/png" || /\.png$/i.test(file.name || "");
export const isJpegFile = (file) =>
  file.type === "image/jpeg" || /\.jpe?g$/i.test(file.name || "");

/** Кількість кольорів PNG для повзунка якості 40–95 (0 — без втрат). */
export function pngColorsForQuality(quality) {
  if (quality >= 90) return 0;
  if (quality >= 70) return 256;
  if (quality >= 55) return 128;
  return 64;
}

/** Розмір після обмеження більшої сторони (без збільшення). */
export function fitSize(width, height, maxSide) {
  const scale = maxSide ? Math.min(1, maxSide / Math.max(width, height)) : 1;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

/**
 * Обирає вихід: менший за оригінал результат, або оригінал. Для HEIC
 * оригінал не годиться (його ніде не відкрити) — завжди JPEG.
 */
export function pickSmaller(original, result, { mustConvert = false } = {}) {
  if (mustConvert) return result;
  return result.size < original.size ? result : original;
}

/** Ім'я вихідного файлу: HEIC → .jpg, інше без змін. */
export function compressedName(name, { heic = false } = {}) {
  return heic ? name.replace(/\.(heic|heif)$/i, "") + ".jpg" : name;
}
