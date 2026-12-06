// round 48: аргументи ffmpeg для GIF-інструментів (чиста логіка, тестується
// в node:test). Стиснення GIF у ffmpeg — це нова палітра (менше кольорів),
// за потреби менша ширина й частота кадрів; кадри, що не змінились, ffmpeg
// кодує лише різницею (diff_mode=rectangle). Втратного LZW, як у gifsicle
// --lossy, тут немає (gifsicle — GPL), тож вже оптимізований GIF може не
// зменшитись — тоді віддаємо оригінал (див. GifCompress.jsx).

export const GIF_LEVELS = {
  light: { colors: 128 },
  medium: { colors: 64, maxWidth: 480 },
  strong: { colors: 32, maxWidth: 320, fps: 10 },
};
export const DEFAULT_GIF_LEVEL = "medium";

/** Ланцюжок фільтрів: [fps] → [scale без збільшення] → палітра → застосування */
export function gifFilter({ fps, maxWidth, colors = 256, bayerScale = 3 } = {}) {
  const pre = [];
  if (fps) pre.push(`fps=${fps}`);
  if (maxWidth) pre.push(`scale='min(${maxWidth},iw)':-1:flags=lanczos`);
  const head = pre.length ? `${pre.join(",")},` : "";
  return (
    `${head}split[a][b];` +
    `[a]palettegen=max_colors=${colors}:stats_mode=diff[p];` +
    `[b][p]paletteuse=dither=bayer:bayer_scale=${bayerScale}:diff_mode=rectangle`
  );
}

export function buildCompressGifArgs(input, level = DEFAULT_GIF_LEVEL) {
  const opts = GIF_LEVELS[level] || GIF_LEVELS[DEFAULT_GIF_LEVEL];
  return ["-hide_banner", "-i", input, "-filter_complex", gifFilter(opts), "-loop", "0", "output.gif"];
}

// Відео → GIF
export const GIF_WIDTHS = [320, 480, 640];
export const GIF_FPS = [10, 15];
export const GIF_DURATIONS = [5, 10, 15];
export const DEFAULT_VIDEO_GIF = { width: 480, fps: 10, duration: 5 };

export function buildVideoToGifArgs(input, { start = 0, duration, width, fps } = {}) {
  const args = ["-hide_banner"];
  // -ss перед -i — швидкий пошук без декодування всього початку відео
  if (start > 0) args.push("-ss", String(Math.round(start * 100) / 100));
  args.push("-t", String(duration), "-i", input);
  args.push("-filter_complex", gifFilter({ fps, maxWidth: width, bayerScale: 5 }), "-loop", "0", "output.gif");
  return args;
}

/** "1:05", "65", "1.5" → секунди; некоректне → NaN */
export function parseStartTime(value) {
  const s = String(value ?? "").trim().replace(",", ".");
  if (!s) return 0;
  const m = /^(?:(\d+):)?(\d+(?:\.\d+)?)$/.exec(s);
  if (!m) return NaN;
  const min = m[1] ? Number(m[1]) : 0;
  const sec = Number(m[2]);
  if (m[1] && sec >= 60) return NaN;
  return min * 60 + sec;
}

export const gifOutputName = (name, suffix) =>
  `${name.replace(/\.[^.]+$/, "") || "animation"}${suffix}.gif`;
