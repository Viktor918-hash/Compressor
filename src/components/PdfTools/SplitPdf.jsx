import "../Convertal/Conver.css";
import "../CompressVideo/VideoSizePicker.css";
import Panel from "../PanelFile/Panel";
import SplitOptions from "./SplitOptions";
import { splitPdf, SPLIT_MODES } from "./pdfTools.js";
import { useTranslation } from "react-i18next";
import SeoHead from "../Seo/SeoHead";
import SeoContent from "../SeoContent/SeoContent";
import { ROUTES } from "../../routes";
import { usePageLang } from "../../hooks/usePageLang";
import { usePersistentState } from "../../hooks/usePersistentState";
import { PAGE_META } from "../../seoMeta";
import { userError } from "../../utils/userError";
import { useState } from "react";

const SITE_URL = "https://compressphoto.org";
const MAX_FILE_SIZE = 100 * 1024 * 1024;

// Скільки файлів вийшло (для resultNote) — прив'язка до Blob результату
const infoByBlob = new WeakMap();

/** round 48: Split PDF — розділення PDF на частини в браузері (pdf-lib). */
const SplitPdf = () => {
  const { t } = useTranslation();
  const lang = usePageLang();
  const route = ROUTES.find((r) => r.slug === "splitPdf");
  const meta = PAGE_META.splitPdf[lang];
  const [mode, setMode] = usePersistentState("splitPdf.mode", "ranges", (v) => SPLIT_MODES.includes(v));
  const [ranges, setRanges] = useState("");

  const processFile = async (file, { signal, onProgress } = {}) => {
    try {
      const out = await splitPdf(file, {
        mode,
        ranges,
        signal,
        onProgress: (p) =>
          onProgress?.({
            value: p.value,
            text: t("splitPdf.status.part", { current: p.current, total: p.total }),
          }),
      });
      infoByBlob.set(out.blob, out);
      return out.blob;
    } catch (error) {
      if (error?.name === "AbortError") throw error;
      if (error?.code === "BAD_RANGES") throw userError(t("splitPdf.errors.badRanges"));
      if (error?.code === "RANGE_OUT_OF_BOUNDS") {
        throw userError(t("splitPdf.errors.outOfBounds", { page: error.page, total: error.pageCount }));
      }
      if (error?.code === "ENCRYPTED") {
        throw userError(t("splitPdf.errors.encrypted", { name: error.fileName || "" }));
      }
      if (error?.code === "BAD_PDF") {
        throw userError(t("splitPdf.errors.badPdf", { name: error.fileName || "" }));
      }
      throw error;
    }
  };

  const getOutputName = (name, _format, blob) => {
    const base = name.replace(/\.pdf$/i, "");
    return infoByBlob.get(blob)?.kind === "zip" ? `${base}-split.zip` : `${base}-pages.pdf`;
  };

  const resultNote = (_file, blob) => {
    const info = infoByBlob.get(blob);
    return info?.kind === "zip" ? t("splitPdf.note.zip", { count: info.files }) : null;
  };

  const rangesMissing = mode !== "each" && !ranges.trim();

  // Файл чекає в статусі "ready", доки користувач не натисне "Розділити":
  // сторінки зазвичай вводять уже після того, як додали файл.
  const renderItemOptions = (item, confirm) => (
    <>
      {rangesMissing && (
        <p className="video-size-picker__hint">{t("splitPdf.options.enterPages")}</p>
      )}
      <button
        type="button"
        className="video-size-picker__confirm-btn"
        disabled={rangesMissing}
        onClick={confirm}
        aria-label={t("splitPdf.panel.splitFileAria", { name: item.file.name })}
      >
        {t("splitPdf.panel.splitFile")}
      </button>
    </>
  );

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: meta.title,
    description: meta.description,
    url: `${SITE_URL}${route[lang]}`,
    applicationCategory: "BusinessApplication",
    operatingSystem: "Any (Web Browser)",
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
  };

  return (
    <>
      <SeoHead route={route} lang={lang} jsonLd={jsonLd} />
      <Panel
        currentSlug="splitPdf"
        processFile={processFile}
        getOutputName={getOutputName}
        resultNote={resultNote}
        requireConfirm
        renderItemOptions={renderItemOptions}
        acceptedTypes={{ "application/pdf": [".pdf"] }}
        options={
          <SplitOptions
            mode={mode}
            ranges={ranges}
            onModeChange={setMode}
            onRangesChange={setRanges}
          />
        }
        dropzoneText={t("splitPdf.dropzone")}
        maxFiles={10}
        maxFileSize={MAX_FILE_SIZE}
        showStats={false}
        emptyStateText={t("splitPdf.panel.emptyState")}
        addMoreText={t("splitPdf.panel.addMore")}
        addMoreAriaLabel={t("splitPdf.panel.addMore")}
        selectedLabel={t("splitPdf.panel.selected")}
        downloadOneText={t("splitPdf.panel.download")}
        downloadManyText={t("splitPdf.panel.downloadAll")}
        removeAriaLabel={(name) => `${t("splitPdf.panel.remove")} ${name}`}
      >
        <h1 className="main__title">
          {t("splitPdf.titlePart2")}
          <span className="title__gradient"> {t("splitPdf.titleGradient")}</span>
        </h1>
        <p className="main__text">{t("splitPdf.text1")}</p>
        <p className="main__text">{t("splitPdf.text2")}</p>
      </Panel>
      <SeoContent pageKey="splitPdf" />
    </>
  );
};

export default SplitPdf;
