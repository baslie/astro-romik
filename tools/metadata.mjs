const root = 'https://roman-purtow.ru/astro-romik/';
const alt = 'Натальная карта. Персональный разбор джйотиш. Луна в центре зодиакального круга.';

export function checkSlug(slug) {
  if (!/^[a-z]+(?:-[a-z]+)*-[a-f0-9]{12}$/.test(slug)) throw Error('Некорректный адрес');
}

// Social crawlers read the initial HTML. Keep all report data out of this function.
export function metadata(slug = '', theme = '') {
  const dark = theme === 'taiga' || theme === 'azure';
  const image = root + (dark ? theme + '/' : '') + 'og-card.png';
  if (slug) checkSlug(slug);
  const url = slug ? root + slug + '/' : root;
  const title = slug ? 'Натальная карта · Джйотиш' : 'Джйотиш · Личные разборы';
  const description = slug
    ? 'Персональный разбор натальной карты в традиции джйотиш. Для просмотра нужен пароль.'
    : 'Персональные разборы натальных карт в традиции джйотиш. Чтобы открыть свой разбор, используйте личную ссылку и пароль.';
  const schema = {
    '@context': 'https://schema.org',
    '@type': slug ? 'WebPage' : 'WebSite',
    name: title, description, url, image, inLanguage: 'ru-RU'
  };

  return `<title>${title}</title>
<meta name="description" content="${description}">
<meta name="theme-color" content="${theme === 'azure' ? '#071e4a' : dark ? '#082d25' : '#fcfcfe'}">
<meta name="color-scheme" content="${dark ? 'dark light' : 'light'}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:locale" content="ru_RU">
<meta property="og:site_name" content="Джйотиш">
<meta property="og:title" content="${title}">
<meta property="og:description" content="${description}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${title}">
<meta name="twitter:description" content="${description}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${alt}">
<script type="application/ld+json">${JSON.stringify(schema)}</script>`;
}
