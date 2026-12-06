import "../Convertal/Conver.css";
import Panel from "../PanelFile/Panel";
import { mergePdfs } from "./pdfTools.js";
import { useTranslation } from "react-i18next";
import SeoHead from "../Seo/SeoHead";
import SeoContent from "../SeoContent/SeoContent";
import { ROUTES } from "../../routes";
import { usePageLang } from "../../hooks/usePageLang";
import { PAGE_META } from "../../seoMeta";
import { userError } from "../../utils/userError";

const SITE_URL = "https://compressphoto.org";
const MAX_FILE_SIZE = 100 * 1024 * 1024;
const WARN_TOTAL_BYTES = 300 * 1024 * 1024;

/** round 48: Merge PDF — об'єднання кількох PDF в один у браузері (pdf-lib). */
const MergePdf = () => {
  const { t } = useTranslation();
  const lang = usePageLang();
  const route = ROUTES.find((r) => r.slug === "mergePdf");
  const meta = PAGE_META.mergePdf[lang];

  const processAll = async (files, { signal, onProgress } = {}) => {
    try {
      const { blob } = await mergePdfs(files, {
        signal,
        onProgress: (p) =>
          onProgress?.({
            value: p.value,
            text: t("mergePdf.status.file", { current: p.current, total: p.total }),
          }),
      });
      const base = files[0]?.name?.replace(/\.pdf$/i, "") || "document";
      return { blob, name: `${base}-merged.pdf` };
    } catch (error) {
      if (error?.name === "AbortError") throw error;
      if (error?.code === "ENCRYPTED") {
        throw userError(t("mergePdf.errors.encrypted", { name: error.fileName || "" }));
      }
      if (error?.code === "BAD_PDF") {
        throw userError(t("mergePdf.errors.badPdf", { name: error.fileName || "" }));
      }
      throw error;
    }
  };

  const mergeWarning = (files) =>
    files.reduce((s, f) => s + (f.size || 0), 0) > WARN_TOTAL_BYTES
      ? t("mergePdf.warnings.tooHeavy")
      : null;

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
        currentSlug="mergePdf"
        mode="merge"
        processAll={processAll}
        mergeMinFiles={2}
        mergeButtonText={t("mergePdf.panel.create")}
        mergeWarning={mergeWarning}
        acceptedTypes={{ "application/pdf": [".pdf"] }}
        dropzoneText={t("mergePdf.dropzone")}
        maxFiles={20}
        maxFileSize={MAX_FILE_SIZE}
        showStats={false}
        emptyStateText={t("mergePdf.panel.emptyState")}
        addMoreText={t("mergePdf.panel.addMore")}
        addMoreAriaLabel={t("mergePdf.panel.addMore")}
        selectedLabel={t("mergePdf.panel.selected")}
        downloadOneText={t("mergePdf.panel.download")}
        removeAriaLabel={(name) => `${t("mergePdf.panel.remove")} ${name}`}
      >
        <h1 className="main__title">
          {t("mergePdf.titlePart2")}
          <span className="title__gradient"> {t("mergePdf.titleGradient")}</span>
        </h1>
        <p className="main__text">{t("mergePdf.text1")}</p>
        <p className="main__text">{t("mergePdf.text2")}</p>
      </Panel>
      <SeoContent pageKey="mergePdf" />
    </>
  );
};

export default MergePdf;
