import { getConsent } from "../utils/consent";
import { ROUTE_PATHS } from "../routes.config.js";
import { findRouteByPath } from "../utils/routeLangs.js";
import { toolBySlug } from "../toolsCatalog.js";

// round 48: анонімна статистика інструментів (api/track.js → Supabase
// tool_usage). Окремо від Google Analytics: лише "інструмент + подія",
// без IP/cookie/ідентифікаторів, тож не потребує згоди й рахує всіх.
// GA-подія → подія лічильника (інші GA-події лічильник не цікавлять).
const USAGE_EVENT_BY_GA = {
  photo_process_start: "start",
  merge_start: "start",
  photo_compressed: "done",
  merge_done: "done",
  process_error: "error",
  limit_reached: "limit",
};

export function sendToolUsage(event, pathname = window.location.pathname) {
  try {
    // Пре-рендер (Puppeteer) і боти без JS не рахуються
    if (navigator.webdriver) return;
    const slug = findRouteByPath(ROUTE_PATHS, pathname)?.slug;
    if (!slug || !toolBySlug(slug)) return;
    const body = JSON.stringify({ tool: slug, event });
    const blob = new Blob([body], { type: "application/json" });
    if (!navigator.sendBeacon?.("/api/track", blob)) {
      fetch("/api/track", { method: "POST", body, headers: { "Content-Type": "application/json" }, keepalive: true }).catch(() => {});
    }
  } catch {
    /* статистика ніколи не ламає роботу інструмента */
  }
}

// Відправка подій у Google Analytics — тільки після згоди користувача.
// УВАГА: не передавайте в params імена файлів чи інші персональні дані.
export const trackEvent = (eventName, eventParams = {}) => {
  const usageEvent = USAGE_EVENT_BY_GA[eventName];
  if (usageEvent && typeof window !== "undefined") sendToolUsage(usageEvent);

  if (
    typeof window !== "undefined" &&
    window.gtag &&
    getConsent() === "granted"
  ) {
    window.gtag("event", eventName, eventParams);
  }
};
