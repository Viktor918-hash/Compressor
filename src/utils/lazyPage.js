import { createElement, lazy, useState } from "react";

// round 48: сторінки інструментів вантажаться окремими чанками (раніше всі
// 26 інструментів сиділи в одному бандлі ~880 КБ на кожній сторінці).
//
// preload() — щоб main.jsx встиг завантажити чанк поточної сторінки ДО
// першого рендеру. Уже завантажену сторінку рендеримо НАПРЯМУ, а не через
// React.lazy: lazy-компонент на першому рендері все одно "призупиняється"
// (навіть із готовим промісом), а React 19 показує вміст Suspense із
// затримкою ~300 мс — пре-рендер (Puppeteer) встигав зняти сторінку без
// вмісту й без <title>, а користувач бачив би мигання.
export function lazyPage(loader, exportName = "default") {
  let Loaded = null;
  let promise;
  const load = () => {
    if (!promise) {
      promise = loader().then((mod) => {
        Loaded = mod[exportName];
        return { default: Loaded };
      });
      // невдале завантаження (мережа) не кешуємо — наступна спроба повторить
      promise.catch(() => {
        promise = undefined;
      });
    }
    return promise;
  };
  const LazyComponent = lazy(load);

  function Page(props) {
    // Тип компонента фіксуємо на весь час життя екземпляра: якщо між
    // рендерами чанк довантажився, перемикання lazy → готовий компонент
    // перемонтувало б сторінку й скинуло її стан (додані файли тощо).
    const [Component] = useState(() => Loaded || LazyComponent);
    return createElement(Component, props);
  }
  Page.preload = load;
  return Page;
}
