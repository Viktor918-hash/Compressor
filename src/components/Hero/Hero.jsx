import { usePersistentState } from "../../hooks/usePersistentState";
import Panel from "../PanelFile/Panel";
import CompressOptions from "./CompressOptions";
import { compressImageFile } from "./compressEngine.js";
import { compressedName } from "./compressPlan.js";
import { isHeic } from "../../utils/decodeImage.js";
import { useTranslation } from "react-i18next";
import { Helmet } from "react-helmet-async";
import SeoHead from "../Seo/SeoHead";
import SeoContent from "../SeoContent/SeoContent";
import ToolsCategories from "../ToolsCategories/ToolsCategories";
import RecentTools from "../RecentTools/RecentTools";
import { ROUTES } from "../../routes";
import { usePageLang } from "../../hooks/usePageLang";
import { PAGE_META } from "../../seoMeta";

// Налаштування за замовчуванням: розмір зображення НЕ змінюємо (раніше
// maxWidthOrHeight: 1920 мовчки зменшував фото 4000×3000 до 1824×1368),
// стискається лише якість. Користувач може вимкнути це й обрати макс. сторону.
const DEFAULT_OPTIONS = { quality: 80, keepSize: true, maxSide: 1920 };

// Збережені налаштування приймаємо лише в межах того, що дозволяє UI
// (повзунок 40–95, перемикач, список сторін) — інакше беремо дефолт.
const isValidOptions = (o) =>
  Number.isFinite(o.quality) &&
  o.quality >= 40 &&
  o.quality <= 95 &&
  typeof o.keepSize === "boolean" &&
  [3840, 2560, 1920, 1280].includes(o.maxSide); // = SIDE_CHOICES у CompressOptions.jsx

// JSON-LD structured data (schema.org) — допомагає Google краще розуміти
// тип сайту. Опис береться з PAGE_META для мови сторінки (раніше був
// жорстко українським на всіх мовах).
const buildJsonLd = (lang, route) => ({
  "@context": "https://schema.org",
  "@type": "WebApplication",
  name: "CompressPhoto",
  url: `https://compressphoto.org${route[lang]}`,
  applicationCategory: "PhotoEditingApplication",
  operatingSystem: "Any (Web Browser)",
  offers: {
    "@type": "Offer",
    price: "0",
    priceCurrency: "USD",
  },
  description: PAGE_META.home[lang].description,
});

// round 48: + HEIC (фото з iPhone) — зберігаються як JPEG. Порожній MIME:
// Windows/Android часто не знають типу .heic.
const HERO_ACCEPT = {
  "image/jpeg": [],
  "image/png": [],
  "image/webp": [],
  "image/heic": [".heic"],
  "image/heif": [".heif"],
  "": [".heic", ".heif"],
};

const Hero = () => {
  const { t } = useTranslation();
  const lang = usePageLang();
  const route = ROUTES.find((r) => r.slug === "home");
  const jsonLd = buildJsonLd(lang, route);
  // round 33: остання якість/розмір запам'ятовуються між візитами
  const [opts, setOpts] = usePersistentState("compress", DEFAULT_OPTIONS, isValidOptions);

  return (
    <>
      <SeoHead route={route} lang={lang} />
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(jsonLd)}</script>
      </Helmet>
      <Panel
        currentSlug="home"
        acceptedTypes={HERO_ACCEPT}
        processFile={(file, { signal } = {}) => compressImageFile(file, opts, signal)}
        getOutputName={(name) => compressedName(name, { heic: isHeic({ name }) })}
        dropzoneText={t("hero.dropzone")}
        options={<CompressOptions value={opts} onChange={setOpts} />}
      >
        <h1 className="main__title">
          {t("hero.titlePart1")}
          <span className="title__gradient"> {t("hero.titleGradient")}</span>
        </h1>
        <p className="main__text">{t("hero.text1")}</p>
        <p className="main__text">{t("hero.text2")}</p>
      </Panel>
      {/* round 34: нещодавно відкриті інструменти (лише з localStorage) */}
      <RecentTools />
      <ToolsCategories />
      <SeoContent pageKey="home" />
    </>
  );
};

export default Hero;
