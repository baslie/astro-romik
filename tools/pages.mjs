import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { makeAccess, encryptReport, unlock, decryptReport } from '../vault.js';
import { checkSlug, metadata } from './metadata.mjs';
import { render, markdown } from '../reading.js';

const [command, arg, source] = process.argv.slice(2);
const read = file => readFileSync(file, 'utf8');
const readJSON = file => JSON.parse(read(file));
const writeNew = (file, data) => writeFileSync(file, data, { flag: 'wx', mode: 0o600 });
const password = () => readFileSync(0,'utf8').replace(/[\r\n]+$/, '');
const hash = file => createHash('sha256').update(read(file)).digest('hex').slice(0,10);

function draft(dir) {
  const report = { profile: readJSON(join(dir, 'profile.json')), body: read(join(dir, 'reading.md')) };
  render(report);
  markdown(report);
  return report;
}

function art(root) {
  return read('tools/art.html').trim().replaceAll('__ROOT__', root).replace('__DIAL__', hash('dial.svg'));
}

function page(slug, box, theme) {
  const file = join(slug, 'index.html');
  if (theme === undefined && existsSync(file)) theme = read(file).match(/data-theme="(taiga|azure)"/)?.[1];
  let template = read('tools/page.html');
  if (theme === 'taiga' || theme === 'azure') {
    const icon = theme + '/star.svg', css = theme + '/theme.css';
    template = template.replace('<html ', `<html data-theme="${theme}" `)
      .replaceAll('../star.svg?v=d40b2134e6', `../${icon}?v=${hash(icon)}`)
      .replace('</head>', `<link rel="stylesheet" href="../${css}?v=${hash(css)}">\n</head>`);
  }
  return template.replace('__METADATA__', metadata(slug, theme))
    .replace('__ART__', art('../')).replace('__CSS__',hash('style.css'))
    .replace('__JS__',hash('app.js')).replace('__REPORT__',JSON.stringify(box));
}

function readBox(slug) {
  checkSlug(slug);
  return JSON.parse(read(join(slug,'index.html')).match(/id="sealed" type="application\/json">([^<]+)</)[1]);
}

async function unpack(slug) {
  const key = await unlock(readJSON('access.json'), password());
  return decryptReport(key, readBox(slug), slug);
}

switch (command) {
  case 'init':
    if (existsSync('access.json')) throw Error('Общий ключ уже создан');
    writeNew('access.json', JSON.stringify(await makeAccess(password())) + '\n');
    break;
  case 'add': {
    if (!arg || !/^[a-z]+(?:-[a-z]+)*$/.test(arg)) throw Error('Укажите имя маленькими латинскими буквами');
    const slug = arg + '-' + randomBytes(6).toString('hex');
    const report = draft(source);
    const box = await encryptReport(readJSON('access.json'), report, slug);
    mkdirSync(slug);
    writeNew(join(slug, 'index.html'), page(slug, box, report.profile.theme));
    console.log(slug);
    break;
  }
  case 'edit': {
    const {profile, body} = await unpack(arg);
    mkdirSync(source, {mode:0o700});
    writeNew(join(source, 'profile.json'), JSON.stringify(profile,null,2)+'\n');
    writeNew(join(source, 'reading.md'), body);
    break;
  }
  case 'update': {
    readBox(arg);
    const report = draft(source);
    const box = await encryptReport(readJSON('access.json'), report, arg);
    writeFileSync(join(arg,'index.html'), page(arg, box, report.profile.theme));
    break;
  }
  case 'refresh':
    if (arg === undefined) {
      const home = read('index.html');
      const block = /<!-- metadata -->[\s\S]*?<!-- \/metadata -->/;
      const cover = /<!-- art -->[\s\S]*?<!-- \/art -->/;
      if (!block.test(home) || !cover.test(home)) throw Error('Не найден блок метаданных или иллюстрации');
      writeFileSync('index.html', home
        .replace(block, `<!-- metadata -->\n${metadata()}\n<!-- /metadata -->`)
        .replace(cover, `<!-- art -->\n${art('')}\n<!-- /art -->`)
        .replace(/style\.css\?v=[a-f0-9]+/, 'style.css?v=' + hash('style.css')));
      break;
    }
    writeFileSync(join(arg,'index.html'), page(arg, readBox(arg)));
    break;
  default:
    throw Error('Используйте add, edit, update или refresh. См. AGENTS.md');
}
