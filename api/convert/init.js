import { checkAndConsumeUsage } from "../_lib/usageLimit.js";
import {
  ConvertError,
  createDirectUploadJob,
  buildVideoConvertOptions,
  buildFfmpegTargetArgs,
  ffmpegInputName,
} from "../_lib/cloudconvert.js";

// Тепер, коли сервер не бачить байти файлу (клієнт вантажить напряму в
// CloudConvert), це вже не технічний ліміт Vercel-функції (4,5 МБ), а
// свідомий бізнес-параметр — див. claude/compressphoto-cloudconvert-direct-upload-spec.md.
// 50 МБ — консервативний старт для word/pdf, добре вкладається в ліміти
// CloudConvert free-плану (1 ГБ файл / 5 хв обробки), легко підняти пізніше.
// Лишається експортованим заради сумісності (нічого в коді/тестах це вже
// не імпортує, але це публічне ім'я модуля) — кожен інструмент тепер має
// свій ліміт у TOOLS[].maxFileSize, цей лишився як дефолт для word/pdf.
export const MAX_DIRECT_FILE_SIZE = 50 * 1024 * 1024;

// Відео важить значно більше за документи, але free-план CloudConvert
// обробляє одне завдання щонайбільше 5 хв — довше 200 МБ вже ризикує не
// встигнути (і витратить майже весь денний кредит на один файл), тож
// 200 МБ — свідомий бізнес-ліміт, не технічний (CloudConvert-free сам
// дозволяє до 1 ГБ на файл). Деталі —
// claude/compressphoto-video-compressor-spec.md.
const MAX_VIDEO_FILE_SIZE = 200 * 1024 * 1024;

// round 46: таймаут convert-таска на CloudConvert (секунди) — межа витрат
// на одне завдання, якщо хтось надішле файл, більший за заявлений fileSize.
const DOC_TIMEOUT_SEC = 180;
const VIDEO_TIMEOUT_SEC = 600;

// Допустимі параметри якості відео від клієнта (CompressVideo/videoSizeTarget.js)
const MIN_CRF = 18;
const MAX_CRF = 35;
const AUDIO_BITRATES = [64, 96, 128];
// Межі бітрейту відео (кбіт/с) для target ("Свій розмір", round 47)
const MIN_VIDEO_KBPS = 50;
const MAX_VIDEO_KBPS = 100_000;

const TOOLS = {
  "word-to-pdf": {
    acceptedExt: ["docx", "doc"],
    outputFormat: "pdf",
    maxFileSize: MAX_DIRECT_FILE_SIZE,
    timeoutSec: DOC_TIMEOUT_SEC,
  },
  "pdf-to-word": {
    acceptedExt: ["pdf"],
    outputFormat: "docx",
    maxFileSize: MAX_DIRECT_FILE_SIZE,
    timeoutSec: DOC_TIMEOUT_SEC,
  },
  "compress-video": {
    acceptedExt: ["mp4", "mov", "avi", "webm", "mkv"],
    outputFormat: "mp4",
    maxFileSize: MAX_VIDEO_FILE_SIZE,
    isVideo: true,
    timeoutSec: VIDEO_TIMEOUT_SEC,
  },
  // Раунд 24: прості конвертери формату (MOV/MKV/WEBM → MP4) — кожен
  // приймає ЛИШЕ свій один вхідний формат (на відміну від compress-video,
  // яке приймає всі 5) — сторінки навмисно вузькі під конкретний
  // пошуковий запит ("mov to mp4" тощо, див.
  // claude/compressphoto-growth-prompt.md §3.3-А). isVideo: true лише
  // заради того самого buildVideoConvertOptions() (video_codec: "x264" —
  // той самий підтверджений параметр, що в compress-video, для
  // надійної сумісності контейнера MP4) — жодного width/height ці
  // інструменти ніколи не передають (клієнт не рахує роздільність).
  "convert-mov-to-mp4": {
    acceptedExt: ["mov"],
    outputFormat: "mp4",
    maxFileSize: MAX_VIDEO_FILE_SIZE,
    isVideo: true,
    timeoutSec: VIDEO_TIMEOUT_SEC,
  },
  "convert-mkv-to-mp4": {
    acceptedExt: ["mkv"],
    outputFormat: "mp4",
    maxFileSize: MAX_VIDEO_FILE_SIZE,
    isVideo: true,
    timeoutSec: VIDEO_TIMEOUT_SEC,
  },
  "convert-webm-to-mp4": {
    acceptedExt: ["webm"],
    outputFormat: "mp4",
    maxFileSize: MAX_VIDEO_FILE_SIZE,
    isVideo: true,
    timeoutSec: VIDEO_TIMEOUT_SEC,
  },
};

// Розумні межі на width/height, щоб довільний JSON не пішов прямо в
// CloudConvert-запит (і щоб хтось не попросив, скажімо, 50000×50000).
// 7680×4320 — 8K, із запасом понад будь-яке реальне відео з телефону/камери.
const MAX_DIMENSION = 7680;

function isValidDimension(n) {
  return Number.isInteger(n) && n > 0 && n <= MAX_DIMENSION;
}

function sendError(res, status, code, extra = {}) {
  res.status(status).json({ error: code, ...extra });
}

/**
 * POST /api/convert/init — крок 1 прямого upload-у в CloudConvert
 * (P0-6). Тіло запиту — лише JSON-метадані (кілобайти), не сам файл:
 * { type: "word-to-pdf"|"pdf-to-word"|"compress-video"|"convert-mov-to-mp4"|
 *   "convert-mkv-to-mp4"|"convert-webm-to-mp4", filename, declaredExt, fileSize,
 *   resolution?: { width, height } } — resolution лише для compress-video,
 *   задає цільову роздільність (порахована на клієнті з реальних розмірів
 *   відео, див. CompressVideo/convertCompressVideo.js); якщо не передано — convert-таск
 *   іде без width/height (CloudConvert перекодує в тій же роздільності).
 *   convert-*-to-mp4 (раунд 24) ніколи не передають resolution — це прості
 *   конвертери формату, не стиснення.
 *
 * declaredExt визначається на клієнті за магічними байтами файлу
 * (src/utils/fileSignature.js) — сервер більше не бачить вміст файлу, щоб
 * перевірити сигнатуру сам, тож це єдина перевірка типу до списання
 * квоти. Фінальний запобіжник — сам CloudConvert, який відмовить
 * конвертувати файл у невірному форматі (побачимо як status: "error").
 *
 * Порядок перевірок — як і в старому createConvertHandler(): безкоштовні
 * перевірки спершу, і лише потім списання квоти.
 */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    sendError(res, 405, "METHOD_NOT_ALLOWED");
    return;
  }

  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const { type, filename, declaredExt, resolution, quality, target } = body;
    // Число, а не будь-що: рядок "abc" інакше проходив обидві перевірки нижче
    const fileSize = Number(body.fileSize);

    const tool = TOOLS[type];
    if (!tool) {
      sendError(res, 400, "INVALID_REQUEST");
      return;
    }

    if (!Number.isFinite(fileSize) || fileSize <= 0) {
      sendError(res, 400, "EMPTY_FILE");
      return;
    }
    if (fileSize > tool.maxFileSize) {
      sendError(res, 413, "FILE_TOO_LARGE");
      return;
    }

    if (!tool.acceptedExt.includes(declaredExt)) {
      sendError(res, 415, "INVALID_FILE_TYPE");
      return;
    }

    // resolution — лише для compress-video, і лише якщо обидва боки задані
    // валідними цілими числами в розумних межах; інакше ігноруємо (жодної
    // помилки — просто конвертуємо без зміни роздільності).
    let videoWidth, videoHeight;
    if (tool.isVideo && resolution && typeof resolution === "object") {
      const { width, height } = resolution;
      if (isValidDimension(width) && isValidDimension(height)) {
        videoWidth = width;
        videoHeight = height;
      }
    }

    // quality — лише для compress-video ("Свій розмір", round 46): crf і
    // бітрейт аудіо; невалідні значення мовчки ігноруються (як resolution).
    let crf, audioBitrate;
    if (type === "compress-video" && quality && typeof quality === "object") {
      if (Number.isInteger(quality.crf) && quality.crf >= MIN_CRF && quality.crf <= MAX_CRF) {
        crf = quality.crf;
      }
      if (AUDIO_BITRATES.includes(quality.audioBitrate)) audioBitrate = quality.audioBitrate;
    }

    // target — "Свій розмір" (round 47): точний бітрейт через ffmpeg-команду.
    // Невалідний target ігнорується — тоді звичайний convert-таск.
    let ffmpegArguments;
    if (type === "compress-video" && target && typeof target === "object") {
      const { videoKbps, audioKbps } = target;
      if (
        Number.isInteger(videoKbps) &&
        videoKbps >= MIN_VIDEO_KBPS &&
        videoKbps <= MAX_VIDEO_KBPS &&
        AUDIO_BITRATES.includes(audioKbps)
      ) {
        ffmpegArguments = buildFfmpegTargetArgs({
          ext: declaredExt,
          videoKbps,
          audioKbps,
          width: videoWidth,
          height: videoHeight,
        });
      }
    }

    // Ліміт (fail-closed: якщо облік недоступний — не конвертуємо)
    const usage = await checkAndConsumeUsage(req);
    if (usage.unavailable) {
      sendError(res, 503, "SERVICE_UNAVAILABLE");
      return;
    }
    if (!usage.allowed) {
      sendError(res, 429, "LIMIT_REACHED", {
        isGuest: usage.isGuest,
        remaining: 0,
      });
      return;
    }

    const { jobId, uploadUrl, uploadParameters } = await createDirectUploadJob({
      inputFormat: declaredExt,
      outputFormat: tool.outputFormat,
      convertOptions: tool.isVideo
        ? buildVideoConvertOptions({ width: videoWidth, height: videoHeight, crf, audioBitrate })
        : undefined,
      timeoutSec: tool.timeoutSec,
      ffmpegArguments,
    });

    res.status(200).json({
      jobId,
      uploadUrl,
      uploadParameters,
      remaining: usage.remaining,
      // Ім'я, під яким клієнт має завантажити файл (шлях у ffmpeg-команді)
      ...(ffmpegArguments && { uploadFilename: ffmpegInputName(declaredExt) }),
      // uploadParameters може містити оригінальне ім'я поля для файлу
      // лише неявно (S3-подібна presigned-форма завжди приймає файл під
      // полем "file") — передаємо filename лише для діагностики в логах,
      // саме завантаження використовує File напряму.
      filename,
    });
  } catch (error) {
    console.error("convert/init error:", error);
    if (error instanceof ConvertError) {
      sendError(res, error.status, error.code);
      return;
    }
    sendError(res, 500, "CONVERSION_FAILED");
  }
}
