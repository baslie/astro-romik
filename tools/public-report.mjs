import { gzipSync, gunzipSync } from 'node:zlib';

// Include only data used by the page. Keep calculation inputs and private
// working notes out of the public bundle.
const fields = ['name', 'birthDate', 'birthTime', 'place', 'coordinates', 'date',
  'ascendant', 'moon', 'sun', 'westernSun', 'highlights', 'comparison', 'theme'];

export function pack({ profile, body }) {
  const visible = Object.fromEntries(fields.filter(k => Object.hasOwn(profile, k)).map(k => [k, profile[k]]));
  return gzipSync(JSON.stringify({ profile: visible, body })).toString('base64');
}

export function unpack(data) {
  return JSON.parse(gunzipSync(Buffer.from(data, 'base64')).toString('utf8'));
}
