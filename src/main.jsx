import { StrictMode } from "react";
import { BrowserRouter } from "react-router-dom";
import { createRoot } from "react-dom/client";
import "./styles/tokens.css";
import "./styles/range.css";
import "./components/resetCSS/reset.css";
import App from "./App.jsx";
import { preloadRouteFor } from "./routes.jsx";
import { findRouteByPath } from "./utils/routeLangs.js";
import { i18nReady } from "./i18n/i18n.js";
import { initAnalyticsFromStoredConsent } from "./utils/consent.js";
import { inject } from "@vercel/analytics";

/**
 * Сторінки в dist/ — це статичний HTML, "запечений" через Puppeteer-пре-рендер
 * (vite.config.js). У ньому вже є правильні <title>, <meta description>,
 * canonical, og:*, twitter:*, JSON-LD — react-helmet-async їх туди й поклав
 * під час пре-рендерингу.
 *
 * Але на клієнті ми монтуємось через createRoot() (звичайний CSR, не
 * hydrateRoot), тож react-helmet-async стартує "з чистого аркуша" й нічого
 * не знає про ці вже наявні теги — замість того, щоб їх замінити, він просто
 * додає ще один комплект поруч. Тому прибираємо запечені SEO-теги ще ДО
 * монтування React: далі <SeoHead>/<Helmet> одразу вставить свою (єдину)
 * версію без дублів.
 */
function removePrerenderedSeoTags() {
  const selectors = [
    "title",
    'meta[name="description"]',
    'meta[name="robots"]',
    'link[rel="canonical"]',
    'link[rel="alternate"][hreflang]',
    'meta[property^="og:"]',
    'meta[name^="twitter:"]',
    'script[type="application/ld+json"]',
  ];
  document.head.querySelectorAll(selectors.join(",")).forEach((el) => el.remove());
}
removePrerenderedSeoTags();

// round 48: після нового деплою стара вкладка може не знайти чанк сторінки
// (імена файлів змінились) — Vite повідомляє про це подією
// vite:preloadError. Один раз перезавантажуємо сторінку (прапорець у
// sessionStorage — щоб не зациклитись, якщо проблема не в деплої).
window.addEventListener("vite:preloadError", (event) => {
  try {
    if (sessionStorage.getItem("chunk-reload")) return;
    sessionStorage.setItem("chunk-reload", "1");
  } catch {
    return;
  }
  event.preventDefault();
  window.location.reload();
});

// Google Analytics вантажимо лише якщо користувач раніше дав згоду
initAnalyticsFromStoredConsent();

// Vercel Web Analytics (round 45): без cookie, лише агреговані перегляди
// сторінок — рахує й тих, хто не дав згоди на GA. Не запускаємо під час
// пре-рендеру (Puppeteer: navigator.webdriver), інакше <script> «запікся» б
// у статичний HTML. Ідентифікатор тимчасового посилання (/s/:id) не
// передаємо — замінюємо на [id].
if (!navigator.webdriver) {
  inject({
    mode: import.meta.env.PROD ? "production" : "development",
    beforeSend: (event) => ({
      ...event,
      url: event.url.replace(/\/s\/[^/?#]+/, "/s/[id]"),
    }),
  });
}

// Рендеримо після завантаження пакета мови поточного URL — перший кадр уже
// з правильною мовою (без мигання). Поки чекаємо, лишається запечений HTML.
// round 48: разом із мовою чекаємо чанк поточної сторінки (lazy-маршрути),
// щоб перший кадр одразу був із вмістом, а не з порожнім fallback.
Promise.all([
  i18nReady.catch((err) => console.error("i18n init failed:", err)),
  preloadRouteFor(window.location.pathname, findRouteByPath).catch((err) =>
    console.error("route preload failed:", err)
  ),
])
  .then(() => {
    createRoot(document.getElementById("root")).render(
      <StrictMode>
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </StrictMode>
    );
  });
