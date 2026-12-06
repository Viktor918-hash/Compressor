# CompressPhoto — compressphoto.org

Безкоштовні онлайн-інструменти для фото, відео й документів. Більшість
обробки відбувається в браузері користувача (файл нікуди не йде); відео- і
Word/PDF-конвертації йдуть через CloudConvert.

## Стек

- React 19 + Vite, react-router, i18next (uk — без префікса, `/en`, `/ru`, `/es`)
- Пре-рендер усіх сторінок Puppeteer-ом під час збірки (SEO)
- Vercel: статичний сайт + serverless-функції в `api/`
- Supabase: облік денних лімітів конвертацій, реєстрація, анонімна статистика інструментів
- Cloudflare R2: тимчасові посилання на файл (2 години)

## Команди

```bash
npm install
npm run dev        # локальний сервер Vite
npm test           # node --test tests/*.test.mjs
npm run lint
npm run build      # повна збірка з пре-рендером (потрібен Chrome)
SKIP_PRERENDER=1 npx vite build   # швидка збірка без пре-рендеру (перевірка бандла)
```

## Структура

- `src/routes.config.js` — єдине джерело URL усіх сторінок і мов; з нього
  генеруються маршрути, пре-рендер і `public/sitemap.xml`.
- `src/routes.jsx` — прив'язка сторінок до компонентів (кожна — окремий lazy-чанк).
- `src/toolsCatalog.js` — список інструментів для меню та «Схожих».
- `src/seoMeta.js`, `src/components/Seo/` — title/description/hreflang/JSON-LD.
- `src/components/PanelFile/Panel.jsx` — спільна панель обробки файлів (черга,
  прогрес, завантаження, ZIP, посилання).
- `src/i18n/locales/*/translation.json` — тексти інтерфейсу.
- `api/convert/*` — CloudConvert (init → прямий upload → status), `api/share/*` — R2.
- `tests/` — юніт-тести (`node:test`).

Імпорти пишіть із розширенням (`./watermark.js`, `./Watermark.jsx`): у кількох
папках є файли, що відрізняються лише регістром, а macOS його не розрізняє.

## Змінні середовища (Vercel)

| Змінна | Для чого |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | клієнт Supabase |
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | серверний облік лімітів |
| `LIMIT_HASH_SALT` | сіль для хешу IP гостей (задати випадковий рядок) |
| `CLOUDCONVERT_API_KEY` | відео й Word/PDF |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | посилання на 2 години |
| `CRON_SECRET` | захист щоденного `/api/share/cleanup` |

## Деплой

Push у `main` на GitHub → Vercel збирає й публікує автоматично (~3 хв).
Відкат — Vercel → Deployments → попередній деплой → Promote.

Історія змін — `CHANGES.md`.
