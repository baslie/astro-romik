import { unlock, decryptReport } from './vault.js';
import { dateRu, render, markdown } from './reading.js';

const $ = selector => document.querySelector(selector);
const form = $('#gate');
const input = $('#password');
const submit = form.querySelector('button');
const status = $('#message');
const title = document.title;
const slug = location.pathname.split('/').at(-2);
let downloadURL;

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
  const signs = [p.ascendant, p.moon, p.sun];
  document.querySelectorAll('.facts strong').forEach((el, i) => el.textContent = signs[i]);
  setupCalendar();
  downloadURL = URL.createObjectURL(new Blob([markdown(report)], { type: 'text/markdown;charset=utf-8' }));
  $('#download').href = downloadURL;
  $('#download').download = 'Jyotish-' + slug + '.md';
  form.hidden = true;
  for (const el of document.querySelectorAll('nav, #report, #birth, #read, footer')) el.hidden = false;
  $('#read').focus({ preventScroll: true });
  scrollTo(0, 0);
  followAnchor();
}

function lock() {
  if (!form.hidden) return;
  URL.revokeObjectURL(downloadURL);
  $('#download').removeAttribute('href');
  $('#report').querySelectorAll('section.chapter, .calendar').forEach(section => section.remove());
  $('#report').querySelectorAll('.facts strong').forEach(el => el.textContent = '');
  for (const el of document.querySelectorAll('nav, #report, #birth, #read, footer')) el.hidden = true;
  $('#birth').replaceChildren();
  $('#name').textContent = 'Персональный разбор';
  $('#name').classList.remove('personal');
  document.title = title;
  form.hidden = false;
}

$('#lock').addEventListener('click', () => {
  lock();
  history.replaceState(null, '', location.pathname + location.search);
  scrollTo(0, 0);
  input.focus({ preventScroll: true });
});
window.addEventListener('pagehide', lock);
window.addEventListener('hashchange', followAnchor);
document.addEventListener('click', event => {
  const anchor = event.target.closest('a[href^="#"]');
  if (!anchor) return;
  const target = document.getElementById(anchor.hash.slice(1));
  if (target?.matches('details')) target.open = true;
  if (anchor.hash === location.hash) followAnchor();
});

if (window.crypto?.subtle) {
  submit.disabled = false;
} else {
  status.textContent = 'Для открытия нужен современный браузер и соединение по HTTPS.';
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  status.textContent = 'Открываем разбор…';
  try {
    const response = await fetch('../access.json', { cache: 'no-store' });
    if (!response.ok) throw Error();
    const access = await response.json();
    let key;
    try {
      key = await unlock(access, input.value);
    } catch {
      status.textContent = 'Пароль не подошёл. Попробуйте ещё раз.';
      input.focus();
      return;
    }
    const box = JSON.parse($('#sealed').textContent);
    show(await decryptReport(key, box, slug));
    status.textContent = '';
  } catch {
    status.textContent = 'Не удалось открыть разбор. Проверьте соединение и обновите страницу.';
  } finally {
    input.value = '';
    submit.disabled = false;
  }
});
