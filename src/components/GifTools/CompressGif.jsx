import "../Convertal/Conver.css";
import "../VideoTools/VideoTools.css";
import "./GifTools.css";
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
import { toUserError } from "../VideoTools/videoToolShared";
import { DEFAULT_GIF_LEVEL, GIF_LEVELS, buildCompressGifArgs, gifOutputName } from "./gifArgs.js";

const SITE_URL = "https://compressphoto.org";
const MAX_FILE_SIZE = 100 * 1024 * 1024;
const LEVELS = Object.keys(GIF_LEVELS);
const resultInfo = new WeakMap(); // Blob → { kept: true } якщо віддали оригінал

/**
 * /compress-gif (round 48): нова палітра, за потреби менша ширина й частота
 * кадрів — FFmpeg.wasm у браузері. Якщо результат не менший — віддаємо
 * оригінал (вже оптимізовані GIF без втратного LZW далі не стиснути).
 */
const CompressGif = () => {
  const { t } = useTranslation();
  const lang = usePageLang();
  const route = ROUTES.find((r) => r.slug === "compressGif");
  const meta = PAGE_META.compressGif[lang];
  const [level, setLevel] = usePersistentState("compressGif.level", DEFAULT_GIF_LEVEL, (v) =>
    LEVELS.includes(v)
  );

  const processFile = async (file, { signal, onProgress } = {}) => {
    const lvl = level;
    try {
      const { data } = await runFFmpeg(file, {
        buildArgs: (input) => buildCompressGifArgs(input, lvl),
        outputName: "output.gif",
        signal,
        onLoadProgress: (v) =>
          onProgress?.({ text: t("videoTools.loadingEngine", { percent: Math.round(v * 100) }), value: v }),
        onProgress: (v) =>
          onProgress?.({ text: t("compressGif.compressing", { percent: Math.round(v * 100) }), value: v }),
      });
      if (data.byteLength >= file.size) {
        const kept = new Blob([file], { type: "image/gif" });
        resultInfo.set(kept, { kept: true });
        return kept;
      }
      return new Blob([data], { type: "image/gif" });
    } catch (error) {
      throw toUserError(error, t);
    }
  };

  const resultNote = (_file, blob) =>
    resultInfo.get(blob)?.kept ? t("compressGif.keptOriginal") : null;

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
        currentSlug="compressGif"
        acceptedTypes={{ "image/gif": [".gif"] }}
        processFile={processFile}
        getOutputName={(name) => gifOutputName(name, "-compressed")}
        resultNote={resultNote}
        options={
          <div className="video-tool-option">
            <ChipGroup
              label={t("compressGif.levelLabel")}
              values={LEVELS}
              value={level}
              onChange={setLevel}
              format={(v) => t(`compressGif.levels.${v}`)}
            />
            <p className="video-tool-option__hint">{t(`compressGif.levelHint.${level}`)}</p>
          </div>
        }
        dropzoneText={t("compressGif.dropzone")}
        maxFiles={10}
        maxFileSize={MAX_FILE_SIZE}
        emptyStateText={t("compressGif.panel.emptyState")}
        addMoreText={t("compressGif.panel.addMore")}
        addMoreAriaLabel={t("compressGif.panel.addMore")}
        selectedLabel={t("compressGif.panel.selected")}
        downloadOneText={t("compressGif.panel.downloadOne")}
        downloadManyText={t("compressGif.panel.downloadMany")}
        removeAriaLabel={(name) => `${t("compressGif.panel.remove")} ${name}`}
      >
        <h1 className="main__title">
          {t("compressGif.titlePart2")}
          <span className="title__gradient"> {t("compressGif.titleGradient")}</span>
        </h1>
        <p className="main__text">{t("compressGif.text1")}</p>
        <p className="main__text">{t("compressGif.text2")}</p>
      </Panel>
      <SeoContent pageKey="compressGif" />
    </>
  );
};

export default CompressGif;
