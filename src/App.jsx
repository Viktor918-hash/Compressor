import { Routes, Route, useLocation } from "react-router-dom";
import { useEffect, Suspense } from "react";
import { HelmetProvider } from "react-helmet-async";
import i18n, { setLanguage } from "./i18n/i18n";
import "./App.css";
import { AuthProvider } from "./context/AuthContext.jsx";
import { ROUTES } from "./routes.jsx";
import { routesForLang, findRouteByPath } from "./utils/routeLangs";
import { toolBySlug } from "./toolsCatalog";
import { recordRecent } from "./utils/recentTools";
import Header from "./components/Header/Header";
import Footer from "./components/Footer/Footer.jsx";
import LanguageSuggestionBanner from "./components/LanguageSuggestion/LanguageSuggestionBanner";
import ConsentBanner from "./components/ConsentBanner/ConsentBanner";
import ErrorBoundary from "./components/ErrorBoundary/ErrorBoundary";
import NotFound from "./components/NotFound/NotFound";
import ShareView from "./components/ShareView/ShareView";

/**
 * Жорстко задає мову контенту для цього конкретного роута на основі URL
 * (а не браузерного детектора) — так Google завжди бачить консистентний
 * контент на кожній адресі: "/presets" завжди uk, "/en/presets" завжди en.
 */
function LangSync({ lang, children }) {
  useEffect(() => {
    if (i18n.language !== lang) {
      // мова першого завантаження вже виставлена з URL (i18n.js); сюди
      // потрапляємо лише при переході між мовами всередині застосунку
      setLanguage(lang);
    }
  }, [lang]);
  return children;
}

/**
 * Сигналізує vite-plugin-prerender (Puppeteer), що сторінку можна знімати:
 * чекаємо два кадри анімації після монтування, щоб гарантовано встигли
 * відпрацювати LangSync (i18n.changeLanguage) і повторний рендер
 * react-helmet-async з правильним <title>/<meta description> для цього
 * конкретного URL. У звичайному браузері (реальний користувач) цей
 * компонент просто нічого не робить — подія нікому не потрібна.
 */
function PrerenderSignal() {
  useEffect(() => {
    // Зазвичай — після двох кадрів (helmet уже записав <title>). Але пре-рендер
    // відкриває 2 вкладки паралельно, а у фоновій вкладці Chrome не викликає
    // requestAnimationFrame зовсім — тому запасний таймер (round 48: після
    // переходу на lazy-чанки збірка зрідка падала з "prerender-ready did not
    // occur within 30s").
    let fired = false;
    let raf2;
    const fire = () => {
      if (fired) return;
      fired = true;
      document.dispatchEvent(new Event("prerender-ready"));
    };
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(fire);
    });
    const timer = setTimeout(fire, 300);
    return () => {
      fired = true;
      cancelAnimationFrame(raf1);
      if (raf2) cancelAnimationFrame(raf2);
      clearTimeout(timer);
    };
  }, []);
  return null;
}

/**
 * "Ваші інструменти" (round 34): запам'ятовуємо відкриті сторінки
 * інструментів (лише localStorage цього браузера), щоб показати їх на
 * головній.
 */
function RecentToolsTracker({ pathname }) {
  useEffect(() => {
    const slug = findRouteByPath(ROUTES, pathname)?.slug;
    if (slug && toolBySlug(slug)) recordRecent(slug);
  }, [pathname]);
  return null;
}

function App() {
  const location = useLocation();
  return (
    <HelmetProvider>
      <AuthProvider>
        <div className="App">
          <Header />
          <LanguageSuggestionBanner />
          <div className="app-main">
            {/* key: після переходу на іншу сторінку межа помилок скидається */}
            <ErrorBoundary key={location.pathname}>
            {/* round 48: сторінки — lazy-чанки; чанк першої сторінки
                main.jsx вантажить заздалегідь, тож fallback видно лише
                на мить при переході між сторінками */}
            <Suspense fallback={null}>
            <Routes>
              {routesForLang(ROUTES, "uk").map(({ slug, uk, Component }) => (
                <Route
                  key={`uk-${slug}`}
                  path={uk}
                  element={
                    <LangSync lang="uk">
                      <Component />
                    </LangSync>
                  }
                />
              ))}
              {routesForLang(ROUTES, "en").map(({ slug, en, Component }) => (
                <Route
                  key={`en-${slug}`}
                  path={en}
                  element={
                    <LangSync lang="en">
                      <Component />
                    </LangSync>
                  }
                />
              ))}
              {routesForLang(ROUTES, "ru").map(({ slug, ru, Component }) => (
                <Route
                  key={`ru-${slug}`}
                  path={ru}
                  element={
                    <LangSync lang="ru">
                      <Component />
                    </LangSync>
                  }
                />
              ))}
              {routesForLang(ROUTES, "es").map(({ slug, es, Component }) => (
                <Route
                  key={`es-${slug}`}
                  path={es}
                  element={
                    <LangSync lang="es">
                      <Component />
                    </LangSync>
                  }
                />
              ))}
              {/* Тимчасові посилання на файл (round 34) — поза ROUTES:
                  не потрапляють у sitemap/hreflang/меню */}
              {[
                ["uk", "/s/:id"],
                ["en", "/en/s/:id"],
                ["ru", "/ru/s/:id"],
                ["es", "/es/s/:id"],
              ].map(([lang, path]) => (
                <Route
                  key={`share-${lang}`}
                  path={path}
                  element={
                    <LangSync lang={lang}>
                      <ShareView />
                    </LangSync>
                  }
                />
              ))}
              <Route path="*" element={<NotFound />} />
            </Routes>
            </Suspense>
            </ErrorBoundary>
          </div>
          <Footer />
          <ConsentBanner />
          <PrerenderSignal />
          <RecentToolsTracker pathname={location.pathname} />
        </div>
      </AuthProvider>
    </HelmetProvider>
  );
}

export default App;
