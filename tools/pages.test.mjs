import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAccess, unlock, decryptReport, encryptReport } from '../vault.js';
import { render, markdown } from '../reading.js';

const fixture = {
  profile: {
    name: 'Тест', birthDate:'2000-02-29', birthTime:'01:23', place:'Город',
    date:'2030-10-01', ascendant:'Лев', moon:'Рак', sun:'Телец'
  },
  body: ['## А\nВведение\n### Б\nТекст','## В\n### Г\nТекст','## Д\n### Е\nТекст',
         '## Ж\n### 2030\n#### Весна · Тема\nТекст','## З\n### И\nТекст'].join('\n\n')
};

test('independent encrypted reports with one shared password', async () => {
  const pw = crypto.randomUUID();
  const access = await makeAccess(pw);
  const a = await encryptReport(access,fixture,'a');
  const b = await encryptReport(access,{other:true},'b');
  assert.notEqual(a.key,b.key);
  assert(!JSON.stringify(access).includes(pw));
  await assert.rejects(unlock(access,'incorrect'));
  const key = await unlock(access,pw);
  assert.deepEqual(await decryptReport(key,a,'a'),fixture);
  assert.deepEqual(await decryptReport(key,b,'b'),{other:true});
  await assert.rejects(decryptReport(key,a,'b'));
  await assert.rejects(decryptReport(key,{...a,ciphertext:b.ciphertext},'a'));
});

test('data-driven calendar, escaped text, Markdown header and draft validation', () => {
  const html = render({...fixture, body:fixture.body+'\n\n<img src=x> [link](javascript:test)'});
  assert.match(html,/data-year="2030"/);
  assert(!html.includes('<img') && !html.includes('href="javascript:'));
  assert.match(markdown(fixture),/29 февраля 2000, 01:23/);
  assert.throws(()=>render({...fixture,body:'## Введение'}));
  assert.throws(()=>render({...fixture,profile:{...fixture.profile,birthDate:'2001-02-29'}}));
});

test('public reports preserve reading content without internal calculation inputs', async () => {
  const { pack, unpack } = await import('./public-report.mjs');
  const data = pack({ ...fixture, profile: { ...fixture.profile, latitude: 42, longitude: 13, timezone: 'UTC', privateNote: 'test' } });
  assert.deepEqual(unpack(data), fixture);
});

test('all published pages use the public reader and contain valid readings', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { unpack } = await import('./public-report.mjs');
  for (const dir of readdirSync('.').filter(name => /-[a-f0-9]{12}$/.test(name))) {
    const html = readFileSync(dir + '/index.html', 'utf8');
    assert.ok(!/парол|id="gate"|type="password"|id="lock"|id="sealed"|access\.json/i.test(html));
    const data = html.match(/id="reading-data" type="application\/gzip">([^<]+)</);
    assert.ok(data);
    const report = unpack(data[1]);
    assert.ok(render(report).includes('id="main"'));
    assert.ok(markdown(report).includes(report.body.trim()));
  }
});

test('optional western Sun survives export without replacing the Jyotish Sun', async () => {
  const { pack, unpack } = await import('./public-report.mjs');
  const report = unpack(pack({ ...fixture, profile: { ...fixture.profile, westernSun: 'Близнецы' } }));
  assert.equal(report.profile.sun, 'Телец');
  assert.equal(report.profile.westernSun, 'Близнецы');
  assert.match(markdown(report), /западному зодиаку знак Солнца — Близнецы, по джйотиш — Телец/);
  assert.doesNotMatch(markdown(fixture), /западному зодиаку|undefined/);
  report.profile.westernSun = 'Телец';
  assert.match(markdown(report), /один и тот же — Телец/);
});
