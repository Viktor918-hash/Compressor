import { lazy, Suspense } from "react";
import { lazyPage } from "./utils/lazyPage.js";

// round 48: кожна сторінка — окремий чанк (див. utils/lazyPage.js)
const Hero = lazyPage(() => import("./components/Hero/Hero.jsx"));
const Convert = lazyPage(() => import("./components/Convertal/Convert.jsx"));
const ConvertWebp = lazyPage(() => import("./components/ConvertWebP/Convertwebp.jsx"));
const Resize = lazyPage(() => import("./components/Resize/Resize.jsx"));
const Presets = lazyPage(() => import("./components/Presets/Presets.jsx"));
const WordToPdf = lazyPage(() => import("./components/WordToPdf/WordToPdf.jsx"));
const PdfToWord = lazyPage(() => import("./components/PdfToWord/PdfToWord.jsx"));
const RemoveBg = lazyPage(() => import("./components/RemoveBg/RemoveBg.jsx"));
const ImageToText = lazyPage(() => import("./components/ImageToText/ImageToText.jsx"));
const CompressToSize = lazyPage(() => import("./components/CompressToSize/CompressToSize.jsx"));
const ConvertPng = lazyPage(() => import("./components/ConvertPng/ConvertPng.jsx"));
const RemoveExif = lazyPage(() => import("./components/RemoveExif/RemoveExif.jsx"));
const PhotoToPdf = lazyPage(() => import("./components/PhotoToPdf/PhotoToPdf.jsx"));
const CropImage = lazyPage(() => import("./components/CropImage/CropImage.jsx"));
const RotateImage = lazyPage(() => import("./components/RotateImage/RotateImage.jsx"));
const Watermark = lazyPage(() => import("./components/Watermark/Watermark.jsx"));
const BlackAndWhite = lazyPage(() => import("./components/BlackAndWhite/BlackAndWhite.jsx"));
const CircleCrop = lazyPage(() => import("./components/CircleCrop/CircleCrop.jsx"));
const CompressVideo = lazyPage(() => import("./components/CompressVideo/CompressVideo.jsx"));
const ConvertMovToMp4 = lazyPage(() => import("./components/ConvertVideoFormat/ConvertMovToMp4.jsx"));
const ConvertMkvToMp4 = lazyPage(() => import("./components/ConvertVideoFormat/ConvertMkvToMp4.jsx"));
const ConvertWebmToMp4 = lazyPage(() => import("./components/ConvertVideoFormat/ConvertWebmToMp4.jsx"));
const legal = () => import("./components/Legal/LegalPages.jsx");
const Privacy = lazyPage(legal, "Privacy");
const Terms = lazyPage(legal, "Terms");
const Contact = lazyPage(legal, "Contact");
const About = lazyPage(legal, "About");
const VideoToMp3 = lazyPage(() => import("./components/VideoTools/VideoToMp3.jsx"));
const TrimVideo = lazyPage(() => import("./components/VideoTools/TrimVideo.jsx"));
const MergePdf = lazyPage(() => import("./components/PdfTools/MergePdf.jsx"));
const SplitPdf = lazyPage(() => import("./components/PdfTools/SplitPdf.jsx"));
const CompressGif = lazyPage(() => import("./components/GifTools/CompressGif.jsx"));
const VideoToGif = lazyPage(() => import("./components/GifTools/VideoToGif.jsx"));
const BlogIndex = lazyPage(() => import("./components/Blog/BlogIndex.jsx"));
const BlogPost = lazyPage(() => import("./components/Blog/BlogPost.jsx"));
import { BLOG_INDEX_SLUG, BLOG_POSTS } from "./blog/posts.js";
import { PRESET_PAGES } from "./presets/presetPages.js";
import { ROUTE_PATHS } from "./routes.config.js";

// Прив'язка React-компонента до кожного slug'а з routes.config.js.
// Самі URL (uk/en/ru/es) живуть в routes.config.js — єдиному джерелі
// правди, яке також напряму імпортує vite.config.js для генерації
// PRERENDER_ROUTES (див. коментар там).
const SLUG_COMPONENTS = {
  home: Hero,
  convert: Convert,
  resize: Resize,
  webp: ConvertWebp,
  presets: Presets,
  wordToPdf: WordToPdf,
  pdfToWord: PdfToWord,
  removeBg: RemoveBg,
  imageToText: ImageToText,
  compressToSize: CompressToSize,
  convertToPng: ConvertPng,
  removeExif: RemoveExif,
  photoToPdf: PhotoToPdf,
  cropImage: CropImage,
  rotateImage: RotateImage,
  addWatermark: Watermark,
  blackAndWhite: BlackAndWhite,
  circleCrop: CircleCrop,
  compressVideo: CompressVideo,
  convertMovToMp4: ConvertMovToMp4,
  convertMkvToMp4: ConvertMkvToMp4,
  convertWebmToMp4: ConvertWebmToMp4,
  videoToMp3: VideoToMp3,
  trimVideo: TrimVideo,
  mergePdf: MergePdf,
  splitPdf: SplitPdf,
  compressGif: CompressGif,
  videoToGif: VideoToGif,
  privacy: Privacy,
  terms: Terms,
  contact: Contact,
  about: About,
  // Тематичні сторінки пресетів (round 38): той самий компонент Presets,
  // що й /photo-presets, з pageSlug — див. src/presets/presetPages.js
  ...Object.fromEntries(
    PRESET_PAGES.map((page) => {
      const PresetPage = () => <Presets pageSlug={page.slug} />;
      PresetPage.displayName = `Presets(${page.slug})`;
      PresetPage.preload = Presets.preload;
      return [page.slug, PresetPage];
    })
  ),
  [BLOG_INDEX_SLUG]: BlogIndex,
  // кожна стаття — окремий компонент без пропсів (так влаштовано ROUTES)
  ...Object.fromEntries(
    BLOG_POSTS.map((post) => {
      const Post = () => <BlogPost slug={post.slug} />;
      Post.displayName = `BlogPost(${post.slug})`;
      Post.preload = BlogPost.preload;
      return [post.slug, Post];
    })
  ),
};

// Форма кожного елемента ROUTES лишається такою ж, як і раніше:
// { slug, uk, en, ru, es, Component } — жодних змін для App.jsx,
// SeoHead, LocalizedLink, LanguageSwitcher та інших споживачів ROUTES.
// ── Тільки для e2e-збірки (VITE_E2E_STUB=1) ─────────────────────────────
// Сторінка-заглушка для перевірки Panel mode="merge" і маршруту з
// підмножиною мов (uk + en, без ru/es). У звичайній збірці умова
// статично хибна, тож і заглушка, і її чанк відкидаються при збірці.
// НЕ додавайте її в routes.config.js — там лише реальні сторінки.
const E2E_STUB = import.meta.env.VITE_E2E_STUB === "1";
const LazyMergeStub = E2E_STUB ? lazy(() => import("./e2e/MergeStub.jsx")) : null;
const E2E_ROUTES = E2E_STUB
  ? [
      {
        slug: "e2eMerge",
        uk: "/__e2e-merge",
        en: "/en/__e2e-merge",
        Component: () => (
          <Suspense fallback={null}>
            <LazyMergeStub />
          </Suspense>
        ),
      },
    ]
  : [];

export const ROUTES = [
  ...ROUTE_PATHS.map((routePath) => ({
    ...routePath,
    Component: SLUG_COMPONENTS[routePath.slug],
  })),
  ...E2E_ROUTES,
];

/**
 * round 48: завантажує чанк сторінки за адресою (main.jsx чекає на це перед
 * першим рендером). Невідома адреса (404, /s/:id) — нічого не вантажимо.
 */
export function preloadRouteFor(pathname, findRoute) {
  const route = findRoute(ROUTES, pathname);
  return route?.Component?.preload?.() ?? Promise.resolve();
}
