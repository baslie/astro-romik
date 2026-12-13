import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { metadata } from './metadata.mjs';

const root = 'https://roman-purtow.ru/astro-romik/';

test('published HTML contains static social cards with self-canonical URLs', () => {
  const folders = readdirSync('.').filter(name => /-[a-f0-9]{12}$/.test(name));
  for (const slug of ['', ...folders]) {
    const head = readFileSync(join(slug, 'index.html'), 'utf8').split('</head>')[0];
    const url = slug ? root + slug + '/' : root;
    const theme = head.match(/data-theme="(taiga|azure)"/)?.[1] || '';
    assert.ok(head.includes(metadata(slug, theme)));
    if (theme) assert.ok(head.includes(`href="../${theme}/theme.css?v=`));
    assert.match(head, /name="robots" content="noindex,nofollow/);
    assert.ok(head.includes(`rel="canonical" href="${url}"`));
    const tags = new Map();
    for (const [, key, value] of head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)">/g)) {
      assert.ok(!tags.has(key), 'duplicate tag ' + key);
      tags.set(key, value);
    }
    const schema = JSON.parse(head.match(/<script type="application\/ld\+json">(.+)<\/script>/)[1]);
    assert.equal(schema.url, url);
    assert.equal(tags.get('og:url'), url);
    assert.equal(tags.get('twitter:card'), 'summary_large_image');
    assert.equal(tags.get('description'), schema.description);
    for (const key of ['og', 'twitter']) {
      assert.equal(tags.get(key + ':title'), schema.name);
      assert.equal(tags.get(key + ':description'), schema.description);
      assert.equal(tags.get(key + ':image'), root + (theme ? theme + '/' : '') + 'og-card.png');
      assert.ok(tags.get(key + ':image:alt'));
    }
  }
});

test('personal cards differ only by address', () => {
  const a = 'test-0123456789ab', b = 'other-abcdef012345';
  assert.equal(metadata(a).replaceAll(a, b), metadata(b));
  assert.throws(() => metadata('"><script>'));
});

for (const file of ['og-card.png', 'taiga/og-card.png', 'azure/og-card.png']) test(file + ' is a 1200 by 630 PNG matching the declared dimensions', () => {
  const png = readFileSync(file);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  const width = png.readUInt32BE(16), height = png.readUInt32BE(20);
  assert.deepEqual([width, height], [1200, 630]);
  assert.ok(metadata().includes(`property="og:image:width" content="${width}"`));
  assert.ok(metadata().includes(`property="og:image:height" content="${height}"`));
});
