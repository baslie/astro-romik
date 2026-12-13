// The same small Markdown format drives both the website and its download.
// All author input is plain text. Only explicit HTTPS links become anchors.
const esc = s => s.replaceAll('&', '&amp;').replaceAll('<', '&lt;')
                  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const inline = s => esc(s)
  .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')
  .replace(/\[([^\]]+)\]\((https:\/\/[^\s)]+)\)/g, '<a href="$2" rel="noreferrer">$1</a>');

export function dateRu(iso) {
  const d = new Date(iso + 'T00:00:00Z');
  if (d.toISOString().slice(0, 10) !== iso) throw Error('Неверная дата');
  return d.toLocaleDateString('ru-RU', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'
  }).replace(/\s*г\.$/, '');
}

export function zodiacNote(p) {
  const signs = p.westernSun === p.sun
    ? `В обеих системах знак Солнца один и тот же — ${p.sun}.`
    : `По западному зодиаку знак Солнца — ${p.westernSun}, по джйотиш — ${p.sun}.`;
  return signs + ' Солнце в момент рождения было в одной и той же точке. В этих двух системах по-разному проводят границы знаков.';
}

export function markdown({ profile: p, body }) {
  return [
    '# Натальная карта · ' + p.name,
    dateRu(p.birthDate) + ', ' + p.birthTime + ' (местное время)  \n' +
      p.place + (p.coordinates ? '  \n' + p.coordinates : ''),
    'Джйотиш · ' + dateRu(p.date),
    ...(p.westernSun ? [zodiacNote(p)] : []),
    (p.westernSun ? 'Джйотиш · ' : '') + 'Асцендент — ' + p.ascendant + ', Луна — ' + p.moon + ', Солнце — ' + p.sun + '.',
    body.trim() + '\n'
  ].join('\n\n');
}

function table(lines) {
  const cells = line => line.slice(1, -1).split('|').map(v => v.trim());
  const header = cells(lines[0]);
  const row = (cells, tag) => '<tr>' + cells.map(c => {
    const value = inline(c).replace(/, (?=\d{2}\.\d{2}\.\d{4})/g, '<br>');
    return '<' + tag + '>' + value + '</' + tag + '>';
  }).join('') + '</tr>';
  const rows = lines.slice(2).map(cells);
  if (!rows.length || rows.some(r => r.length !== header.length)) throw Error('Ошибка таблицы');
  return '<div class="scroll" tabindex="0"><table><thead>' + row(header, 'th') +
    '</thead><tbody>' + rows.map(r => row(r, 'td')).join('') + '</tbody></table></div>';
}

function block(text, cls = '') {
  const lines = text.split('\n');
  if (text.startsWith('|')) return table(lines);
  if (text.startsWith('- ')) return '<ul>' + lines.map(l => '<li>' + inline(l.slice(2)) + '</li>').join('') + '</ul>';
  if (text.startsWith('Баллы по домам с первого по двенадцатый — ')) {
    const points = text.match(/\d+/g)?.map(Number);
    if (points?.length !== 12 || points.reduce((a,b) => a+b, 0) !== 337) throw Error('Ошибка аштакаварги');
    const bars = points.map((n, i) => `<span class="${n === Math.max(...points) ? 'high' : ''}" style="--v:${n}">${n}<small>${i+1}</small></span>`);
    return '<figure><figcaption>Баллы по домам · сарваштакаварга</figcaption><div class="bars">' + bars.join('') + '</div></figure>';
  }
  if (/[→↔]/.test(text)) cls = 'chain';
  return '<p class="' + cls + '">' + inline(text) + '</p>';
}

function paragraphs(text, first = '') {
  return text.trim().split(/\n\s*\n/).filter(Boolean).map((t, i) => block(t, i ? '' : first)).join('\n');
}

function parts(text, heading) {
  const [intro, ...rest] = text.trim().split(heading);
  return [intro, rest.map(t => {
    const [title, ...lines] = t.trim().split('\n');
    if (!title || !lines.join('').trim()) throw Error('Пустой раздел');
    return [title, lines.join('\n').trim()];
  })];
}

function calendar(content, profile) {
  const [intro, years] = parts(content, /^### /m);
  const numbers = years.map(([year]) => year);
  if (!years.length || numbers.some(y => !/^\d{4}$/.test(y)) || new Set(numbers).size !== years.length) {
    throw Error('Каждому году нужен отдельный заголовок');
  }
  const buttons = numbers.map(y => `<button data-year="${y}">${y}</button>`).join('');
  const articles = years.map(([year, text]) => {
    const [lead, periods] = parts(text, /^#### /m);
    if (lead || !periods.length) throw Error('Под годом нужны периоды');
    const entries = periods.map(([heading, body], i) => {
      const [when, title] = heading.split(' · ');
      if (!title) throw Error('Ожидается «Месяц · Заголовок»');
      const key = profile.highlights?.includes(year + '-' + (i+1)) ? 'key' : '';
      return `<div class="${key}"><time>${esc(when)}</time><section><h4>${esc(title)}</h4>${paragraphs(body)}</section></div>`;
    });
    return `<article id="y${year}"><h3>${year}</h3>${entries.join('')}</article>`;
  });
  return paragraphs(intro,'note') +
    '<div class="years ready" role="group" aria-label="Выберите год">' + buttons + '</div>' +
    '<div id="schedule" aria-live="polite">' + articles.join('') + '</div>' +
    (profile.comparison ? '<p><a href="#jupiter">Сравнить прохождения Юпитера</a></p>' : '') +
    '<p class="fine">Даты в календаре рассчитаны по положению планет. Они не предсказывают события в жизни.</p>';
}

const chapters = [
  ['main', 'Главное'], ['insights', 'Наблюдения'], ['life', 'Сферы жизни'],
  ['periods', 'Календарь'], ['data', 'Расчёты']
];

export function render({ profile, body }) {
  for (const key of ['name','birthDate','birthTime','place','ascendant','moon','sun','date']) {
    if (!profile[key]?.trim()) throw Error('Заполните поле ' + key);
  }
  dateRu(profile.birthDate);
  dateRu(profile.date);
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(profile.birthTime)) throw Error('Проверьте время');
  const [prefix, sections] = parts(body, /^## /m);
  if (prefix || sections.length !== chapters.length) throw Error('Нужны пять разделов второго уровня');
  return sections.map(([title, text], i) => {
    const [id, label] = chapters[i];
    const head = `<div class="label">0${i+1} &nbsp; / &nbsp; ${label}</div><h2>${esc(title)}</h2>`;
    if (id === 'periods') return '<section id="periods" class="calendar"><div class="wrap chapter">' +
      head + calendar(text, profile) + '</div></section>';
    const [intro, topics] = parts(text, /^### /m);
    if (!topics.length) throw Error('Нужны подразделы в «' + label + '»');
    const isData = id === 'data';
    if (isData && profile.comparison && !topics[profile.comparison - 1]) throw Error('Нет раздела сравнения');
    const details = topics.map(([topic, body], j) => {
      const opened = (id === 'insights' || id === 'life') && j === 0;
      const anchor = isData && j + 1 === profile.comparison ? ' id="jupiter"' : '';
      return `<details${opened ? ' open' : ''}${anchor}><summary>${esc(topic)}</summary>${paragraphs(body)}</details>`;
    }).join('\n');
    const start = id === 'main'
      ? `<div class="columns">${paragraphs(intro,'lead')}<p><a href="#insights">Наблюдения</a> · <a href="#life">Сферы жизни</a> · <a href="#periods">Календарь</a></p></div>`
      : paragraphs(intro,'note');
    return `<section class="chapter wrap" id="${id}">${head}${start}<div class="topics">${details}</div></section>`;
  }).join('\n');
}
