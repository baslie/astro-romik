import { dateRu, render, markdown, zodiacNote } from './reading.js?v=2';

const $ = selector => document.querySelector(selector);
const slug = location.pathname.split('/').at(-2);

function followAnchor() {
  const section = document.getElementById(location.hash.slice(1));
  if (!section) return;
  if (section.matches('details')) section.open = true;
  section.scrollIntoView();
}

function setupCalendar() {
  const buttons = [...document.querySelectorAll('[data-year]')];
  function select(button) {
    for (const b of buttons) {
      b.setAttribute('aria-pressed', b === button);
      $('#y' + b.dataset.year).hidden = b !== button;
    }
  }
  for (const b of buttons) b.addEventListener('click', () => select(b));
  const year = new Date().getFullYear();
  select(buttons.find(b => Number(b.dataset.year) >= year) || buttons.at(-1));
}

function show(report) {
  const p = report.profile;
  $('#report').insertAdjacentHTML('beforeend', render(report));
  $('#name').textContent = p.name;
  $('#name').classList.add('personal');
  document.title = p.name + ' · Натальная карта';
  const birth = $('#birth');
  birth.replaceChildren(dateRu(p.birthDate) + ' · ' + p.birthTime, document.createElement('br'), p.place);
  if (p.coordinates) {
    const coords = document.createElement('small');
    coords.textContent = p.coordinates;
    birth.append(coords);
  }
  if (p.westernSun) {
    $('#read').href = '#report';
    $('#western strong').textContent = p.westernSun;
    $('#western').hidden = false;
    $('.signs p').textContent = zodiacNote(p);
    $('.signs').hidden = false;
  }
  const signs = [p.ascendant, p.moon, p.sun];
  document.querySelectorAll('.facts strong').forEach((el, i) => el.textContent = signs[i]);
  setupCalendar();
  const downloadURL = URL.createObjectURL(new Blob([markdown(report)], { type: 'text/markdown;charset=utf-8' }));
  $('#download').href = downloadURL;
  $('#download').download = 'Jyotish-' + slug + '.md';
  for (const el of document.querySelectorAll('nav, #report, #birth, #read, footer')) el.hidden = false;
  followAnchor();
}

window.addEventListener('hashchange', followAnchor);
document.addEventListener('click', event => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor) return;
  const target = document.getElementById(anchor.hash.slice(1));
  if (target?.matches('details')) target.open = true;
  if (anchor.hash === location.hash) followAnchor();
});

// The embedded reading is compressed for transport and publicly readable.
async function openReading() {
  const bytes = Uint8Array.from(atob($('#reading-data').textContent), c => c.charCodeAt(0));
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  const report = await new Response(stream).json();
  show(report);
}

openReading().catch(() => {
  $('#message').textContent = 'Не удалось открыть разбор. Обновите страницу в современном браузере.';
});
