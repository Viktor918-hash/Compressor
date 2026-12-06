// round 48: Merge/Split PDF, Compress GIF, Video to GIF — uk/en/es (ru пізніше).
// Ті самі правила, що й newTools.i18n.test.mjs, але для підмножини мов.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ROUTE_PATHS } from "../src/routes.config.js";
import { PAGE_META } from "../src/seoMeta.js";

const LANGS = ["uk", "en", "es"];
const SLUGS = { mergePdf: "/es/unir-pdf", splitPdf: "/es/dividir-pdf", compressGif: "/es/comprimir-gif", videoToGif: "/es/video-a-gif" };
// toolsCatalog.js використовує import.meta.env (Vite) — у Node читаємо як текст
const catalog = readFileSync("src/toolsCatalog.js", "utf8");
const read = (l) => JSON.parse(readFileSync(`src/i18n/locales/${l}/translation.json`, "utf8"));
const words = (s) => (String(s).match(/[\p{L}\p{N}'’-]+/gu) || []).length;
const walk = (x) => (typeof x === "string" ? [x] : Array.isArray(x) ? x.flatMap(walk) : x && typeof x === "object" ? Object.values(x).flatMap(walk) : []);
const flat = (o, p = "") => Object.entries(o).flatMap(([k, v]) => (typeof v === "string" ? [[p + k, v]] : v && typeof v === "object" ? flat(v, p + k + ".") : []));
const ph = (s) => (String(s).match(/\{\{\w+\}\}/g) || []).sort().join();

for (const [slug, es] of Object.entries(SLUGS)) {
  test(`${slug}: маршрут uk/en/es, метадані, SEO-текст, каталог`, () => {
    const r = ROUTE_PATHS.find((x) => x.slug === slug);
    assert.deepEqual(Object.keys(r).sort(), ["en", "es", "slug", "uk"]);
    assert.equal(r.en, "/en" + r.uk);
    assert.equal(r.es, es);
    assert.ok(catalog.includes(`slug: "${slug}", nameKey: "header.${slug}"`), "TOOLS");
    assert.match(catalog, new RegExp(`\\n  ${slug}: \\[`), "RELATED");
    for (const l of LANGS) {
      const m = PAGE_META[slug][l];
      assert.ok(m.title.length <= 60, `${l} title ${m.title.length}`);
      assert.ok(m.description.length >= 120 && m.description.length <= 160, `${l} description ${m.description.length}`);
      const tr = read(l);
      const seo = tr.seoContent[slug];
      const total = walk(seo).reduce((n, s) => n + words(s), 0);
      assert.ok(total >= 250 && total <= 500, `${l}: ${total} слів`);
      assert.equal(seo.benefits.length, 4);
      assert.ok(seo.faq.length >= 4 && seo.faq.length <= 6);
      assert.ok(seo.sections.length >= 2 && seo.sections.length <= 5);
      assert.ok(tr.header[slug] && tr.header[`${slug}Desc`], `${l} header`);
    }
  });

  test(`${slug}: ключі й {{плейсхолдери}} en/es збігаються з uk`, () => {
    const base = Object.fromEntries(flat(read("uk")[slug]));
    for (const l of ["en", "es"]) {
      const other = Object.fromEntries(flat(read(l)[slug]));
      assert.deepEqual(Object.keys(other).sort(), Object.keys(base).sort(), l);
      for (const [k, v] of Object.entries(base)) assert.equal(ph(other[k]), ph(v), `${l} ${k}`);
    }
  });
}
