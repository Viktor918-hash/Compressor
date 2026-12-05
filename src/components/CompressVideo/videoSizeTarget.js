// Чиста логіка "Свій розмір" (МБ) для стиснення відео — без DOM/мережевих
// залежностей (той самий паттерн, що й CompressToSize/fitToTarget.js: вся
// математика в окремому файлі, щоб легко юніт-тестувати без браузера).
//
// CloudConvert підтверджено приймає лише video_codec/width/height для
// відео-convert-таска (api/_lib/cloudconvert.js::buildVideoConvertOptions) —
// параметр бітрейту/CRF офіційно не підтверджений, тож свідомо не
// вгадуємо його назву. "Цільовий розмір у МБ" тут — НЕ пряме керування
// бітрейтом на сервері, а оцінка на клієнті: яку роздільність попросити,
// щоб результат був близьким до бажаного розміру. Це завжди приблизно
// (контент із різною складністю стискається по-різному при тій самій
// роздільності) — текст про це показує CompressVideo.jsx (note.targetApprox).

// "Рекомендовано" — завжди безпечний дефолт: не більше 720p.
export const RECOMMENDED_MAX_HEIGHT = 720;

// Оцінка бітрейту аудіо-доріжки, яку CloudConvert лишає як є (ми не
// керуємо аудіо) — віднімаємо її з "бюджету" байтів, перш ніж рахувати,
// скільки лишається на відео-доріжку.
const AUDIO_BITRATE_RESERVE_BPS = 128_000;
// Не даємо відео-бітрейту впасти нижче цього (інакше картинка стане
// кашею) — у цьому разі просто не досягнемо цілі точно.
const MIN_VIDEO_BITRATE_BPS = 150_000;
// Ніколи не апскейлимо (масштаб > 1) і не стискаємо більш ніж у 10 разів
// за одну дію (нижче — вже не "стиснення", а втрата відео як такого).
const MIN_SCALE = 0.1;
const MAX_SCALE = 1;

/**
 * 1 МБ = 1 000 000 байт (та сама домовленість, що й toBytes() у
 * CompressToSize/compressToSize.js — узгоджено з тим, як рахує браузер/ОС).
 */
export function toVideoBytes(mb) {
  const n = Number(String(mb).replace(",", "."));
  if (!Number.isFinite(n) || n <= 0) return NaN;
  return Math.floor(n * 1_000_000);
}

/**
 * Перевіряє targetBytes (режим "Свій розмір") проти розміру файлу.
 * Повертає null, якщо все гаразд, інакше — Error з кодом BAD_TARGET
 * (некоректне число) або TARGET_TOO_LARGE (ціль ≥ розміру самого файлу —
 * вимога round 22: червоний текст про помилку в UI, див.
 * CompressVideo.jsx::processFile).
 */
export function validateCustomTarget(targetBytes, fileSize) {
  if (!Number.isFinite(targetBytes) || targetBytes <= 0) {
    return Object.assign(new Error("BAD_TARGET"), { code: "BAD_TARGET" });
  }
  if (targetBytes >= fileSize) {
    return Object.assign(new Error("TARGET_TOO_LARGE"), {
      code: "TARGET_TOO_LARGE",
      targetBytes,
      fileSize,
    });
  }
  return null;
}

/**
 * Оцінює, яку висоту кадру треба попросити в CloudConvert, щоб вкластись
 * у targetBytes. Рахує "бюджет" бітрейту відео-доріжки (цільові байти,
 * мінус аудіо, поділені на тривалість) і порівнює його з оціненим
 * бітрейтом оригіналу — масштабує роздільність пропорційно
 * (sqrt, бо розмір файлу приблизно пропорційний КІЛЬКОСТІ пікселів при
 * тій самій якості кодування, а не лінійно висоті).
 *
 * @param {{width:number, height:number, duration:number|null}} meta
 * @param {number} fileSize
 * @param {number} targetBytes
 * @returns {number} цільова висота (до округлення/парності — цим займається scaleToHeight)
 */
export function estimateHeightForTarget(meta, fileSize, targetBytes) {
  if (!meta.duration || meta.duration <= 0) {
    // Не знаємо тривалість (рідкий випадок) — не можемо порахувати
    // бітрейт, тож повертаємось до безпечного дефолту.
    return RECOMMENDED_MAX_HEIGHT;
  }

  const sourceBitrate = (fileSize * 8) / meta.duration;
  const targetBitrate = (targetBytes * 8) / meta.duration;

  const sourceVideoBitrate = Math.max(
    sourceBitrate - AUDIO_BITRATE_RESERVE_BPS,
    MIN_VIDEO_BITRATE_BPS
  );
  const targetVideoBitrate = Math.max(
    targetBitrate - AUDIO_BITRATE_RESERVE_BPS,
    MIN_VIDEO_BITRATE_BPS
  );

  const scale = Math.min(
    MAX_SCALE,
    Math.max(MIN_SCALE, targetVideoBitrate / sourceVideoBitrate)
  );

  return Math.round(meta.height * Math.sqrt(scale));
}

// ─────────────────────────────────────────────────────────────────────────
// План стиснення під цільовий розмір (round 47).
//
// Round 46 підбирав crf (якість) — але розмір при тому самому crf залежить
// від того, наскільки "щедро" закодований оригінал: відео з телефону 45 МБ
// при crf 26 давало 6,6 МБ замість 20. Тепер сервер запускає ffmpeg із
// заданим БІТРЕЙТОМ (api/_lib/cloudconvert.js::buildFfmpegTargetArgs), а
// розмір ≈ бітрейт × тривалість — від оригіналу вже не залежить.
//
// TARGET_SAFETY — запас на похибку однопрохідного кодування й контейнер MP4,
// щоб результат радше був трохи меншим за ціль, ніж більшим (типовий
// сценарій — ліміт месенджера/пошти, перевищувати не можна).
const TARGET_SAFETY = 0.92;
// Мінімум "біт на піксель на кадр", нижче якого картинка розсипається на
// блоки — тоді краще зменшити роздільність. FPS не знаємо — беремо 30.
const MIN_BITS_PER_PIXEL = 0.05;
const ASSUMED_FPS = 30;
const MIN_TARGET_HEIGHT = 240;
export const MIN_VIDEO_KBPS = 50;

/** Бітрейт аудіо (кбіт/с) за загальним бюджетом: на малих цілях ріжемо аудіо */
export function audioKbpsForBudget(totalBps) {
  if (totalBps < 600_000) return 64;
  if (totalBps < 1_500_000) return 96;
  return 128;
}

/**
 * @param {{width:number, height:number, duration:number|null}} meta
 * @param {number} targetBytes
 * @returns {{height:number, videoKbps:number, audioKbps:number} | null}
 *   null — тривалість невідома, бітрейт порахувати неможливо (викликач
 *   повертається до "рекомендованого" режиму).
 */
export function planForTarget(meta, targetBytes) {
  if (!meta?.duration || meta.duration <= 0 || !meta.height || !meta.width) return null;

  const totalBps = (targetBytes * TARGET_SAFETY * 8) / meta.duration;
  const audioKbps = audioKbpsForBudget(totalBps);
  const videoKbps = Math.max(MIN_VIDEO_KBPS, Math.floor(totalBps / 1000 - audioKbps));

  // Скільки пікселів "витягне" цей бітрейт без розсипання на блоки
  const maxPixels = (videoKbps * 1000) / (MIN_BITS_PER_PIXEL * ASSUMED_FPS);
  const pixels = meta.width * meta.height;
  let height = meta.height;
  if (pixels > maxPixels) {
    height = Math.max(
      Math.min(MIN_TARGET_HEIGHT, meta.height),
      Math.round(meta.height * Math.sqrt(maxPixels / pixels))
    );
  }
  return { height, videoKbps, audioKbps };
}
