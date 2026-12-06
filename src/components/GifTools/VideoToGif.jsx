import "../Convertal/Conver.css";
import "../VideoTools/VideoTools.css";
import "./GifTools.css";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import Panel from "../PanelFile/Panel";
import SeoHead from "../Seo/SeoHead";
import SeoContent from "../SeoContent/SeoContent";
import ChipGroup from "./ChipGroup.jsx";
import { ROUTES } from "../../routes";
import { usePageLang } from "../../hooks/usePageLang";
import { usePersistentState } from "../../hooks/usePersistentState";
import { PAGE_META } from "../../seoMeta";
import { runFFmpeg } from "../../utils/ffmpeg/ffmpegClient";
import { userError } from "../../utils/userError";
import { VIDEO_ACCEPT, VIDEO_MAX_FILE_SIZE, toUserError } from "../VideoTools/videoToolShared";
import {
  DEFAULT_VIDEO_GIF,
  GIF_DURATIONS,
  GIF_FPS,
  GIF_WIDTHS,
  buildVideoToGifArgs,
  gifOutputName,
  parseStartTime,
} from "./gifArgs.js";

const SITE_URL = "https://compressphoto.org";

/**
 * /video-to-gif (round 48): фрагмент відео (до 15 с) → GIF з власною
 * палітрою, FFmpeg.wasm у браузері. Файл нікуди не вивантажується.
 */
const VideoToGif = () => {
  const { t } = useTranslation();
  const lang = usePageLang();
  const startId = useId();
  const route = ROUTES.find((r) => r.slug === "videoToGif");
  const meta = PAGE_META.videoToGif[lang];
  const [width, setWidth] = usePersistentState("videoToGif.width", DEFAULT_VIDEO_GIF.width, (v) =>
    GIF_WIDTHS.includes(v)
  );
  const [fps, setFps] = usePersistentState("videoToGif.fps", DEFAULT_VIDEO_GIF.fps, (v) => GIF_FPS.includes(v));
  const [duration, setDuration] = usePersistentState(
    "videoToGif.duration",
    DEFAULT_VIDEO_GIF.duration,
    (v) => GIF_DURATIONS.includes(v)
  );
  const [startText, setStartText] = useState("");
  const start = parseStartTime(startText);
  const startInvalid = Number.isNaN(start);

  const processFile = async (file, { signal, onProgress } = {}) => {
    if (startInvalid) throw userError(t("videoToGif.errors.badStart"));
    const opts = { start, duration, width, fps };
    try {
      const { data } = await runFFmpeg(file, {
        buildArgs: (input) => buildVideoToGifArgs(input, opts),
        outputName: "output.gif",
        duration: opts.duration,
        signal,
        onLoadProgress: (v) =>
          onProgress?.({ text: t("videoTools.loadingEngine", { percent: Math.round(v * 100) }), value: v }),
        onProgress: (v) =>
          onProgress?.({ text: t("videoToGif.converting", { percent: Math.round(v * 100) }), value: v }),
      });
      // старт за межами відео — ffmpeg створює порожній файл без кадрів
      if (data.byteLength < 100) throw userError(t("videoToGif.errors.empty"));
      return new Blob([data], { type: "image/gif" });
    } catch (error) {
      throw toUserError(error, t);
    }
  };

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: meta.title,
    description: meta.description,
    url: `${SITE_URL}${route[lang]}`,
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Any (Web Browser)",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };

  return (
    <>
      <SeoHead route={route} lang={lang} jsonLd={jsonLd} />
      <Panel
        currentSlug="videoToGif"
        acceptedTypes={VIDEO_ACCEPT}
        processFile={processFile}
        getOutputName={(name) => gifOutputName(name, "")}
        options={
          <div className="video-tool-option">
            <div className="gif-tool-group">
              <label className="video-tool-option__label" htmlFor={startId}>
                {t("videoToGif.startLabel")}
              </label>
              <input
                id={startId}
                type="text"
                inputMode="decimal"
                autoComplete="off"
                className="gif-tool-input"
                placeholder="0:00"
                value={startText}
                aria-invalid={startInvalid || undefined}
                onChange={(e) => setStartText(e.target.value)}
              />
            </div>
            <ChipGroup
              label={t("videoToGif.durationLabel")}
              values={GIF_DURATIONS}
              value={duration}
              onChange={setDuration}
              format={(v) => t("videoToGif.seconds", { value: v })}
            />
            <ChipGroup
              label={t("videoToGif.widthLabel")}
              values={GIF_WIDTHS}
              value={width}
              onChange={setWidth}
              format={(v) => `${v} px`}
            />
            <ChipGroup
              label={t("videoToGif.fpsLabel")}
              values={GIF_FPS}
              value={fps}
              onChange={setFps}
              format={(v) => t("videoToGif.fps", { value: v })}
            />
            <p className="video-tool-option__hint">{t("videoToGif.hint")}</p>
          </div>
        }
        dropzoneText={t("videoToGif.dropzone")}
        maxFiles={5}
        maxFileSize={VIDEO_MAX_FILE_SIZE}
        showStats={false}
        emptyStateText={t("videoToGif.panel.emptyState")}
        addMoreText={t("videoToGif.panel.addMore")}
        addMoreAriaLabel={t("videoToGif.panel.addMore")}
        selectedLabel={t("videoToGif.panel.selected")}
        downloadOneText={t("videoToGif.panel.downloadOne")}
        downloadManyText={t("videoToGif.panel.downloadMany")}
        removeAriaLabel={(name) => `${t("videoToGif.panel.remove")} ${name}`}
      >
        <h1 className="main__title">
          {t("videoToGif.titlePart2")}
          <span className="title__gradient"> {t("videoToGif.titleGradient")}</span>
        </h1>
        <p className="main__text">{t("videoToGif.text1")}</p>
        <p className="main__text">{t("videoToGif.text2")}</p>
      </Panel>
      <SeoContent pageKey="videoToGif" />
    </>
  );
};

export default VideoToGif;
