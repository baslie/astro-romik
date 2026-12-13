// The public key lets an editor add a page without knowing the readers' password.
// Only the encrypted private key is published. Each report has its own AES key.
const { subtle } = globalThis.crypto;
const text = new TextEncoder();
const random = length => crypto.getRandomValues(new Uint8Array(length));
const rsa = { name: 'RSA-OAEP', hash: 'SHA-256' };
const aes = { name: 'AES-GCM', length: 256 };

function encode(buffer) {
  const bytes = new Uint8Array(buffer);
  let str = '';
  for (let i = 0; i < bytes.length; i += 8192) {
    str += String.fromCharCode(...bytes.subarray(i, i + 8192));
  }
  return btoa(str);
}
const decode = str => Uint8Array.from(atob(str), char => char.charCodeAt(0));

async function passwordKey(password, salt) {
  const material = await subtle.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveKey']);
  return subtle.deriveKey({
    name: 'PBKDF2', salt, iterations: 600000, hash: 'SHA-256'
  }, material, aes, false, ['encrypt', 'decrypt']);
}

async function seal(key, data, context) {
  const iv = random(12);
  const bytes = await subtle.encrypt({ name: aes.name, iv, additionalData: text.encode(context) }, key, data);
  return { iv: encode(iv), ciphertext: encode(bytes) };
}

function open(key, box, context) {
  return subtle.decrypt({
    name: aes.name, iv: decode(box.iv), additionalData: text.encode(context)
  }, key, decode(box.ciphertext));
}

export async function makeAccess(password) {
  if (!password) throw Error('Нужен пароль');
  const pair = await subtle.generateKey({
    ...rsa, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1])
  }, true, ['encrypt', 'decrypt']);
  const salt = random(16);
  const key = await passwordKey(password, salt);
  const publicKey = encode(await subtle.exportKey('spki', pair.publicKey));
  const privateKey = await seal(key, await subtle.exportKey('pkcs8', pair.privateKey), publicKey);
  return { publicKey, salt: encode(salt), privateKey };
}

export async function unlock(access, password) {
  const key = await passwordKey(password, decode(access.salt));
  const bytes = await open(key, access.privateKey, access.publicKey);
  return subtle.importKey('pkcs8', bytes, rsa, false, ['decrypt']);
}

export async function encryptReport(access, report, slug) {
  const publicKey = await subtle.importKey('spki', decode(access.publicKey), rsa, false, ['encrypt']);
  const key = await subtle.generateKey(aes, true, ['encrypt']);
  const wrapped = await subtle.encrypt(rsa, publicKey, await subtle.exportKey('raw', key));
  return { key: encode(wrapped), ...await seal(key, text.encode(JSON.stringify(report)), slug) };
}

export async function decryptReport(privateKey, box, slug) {
  const raw = await subtle.decrypt(rsa, privateKey, decode(box.key));
  const key = await subtle.importKey('raw', raw, aes, false, ['decrypt']);
  const data = await open(key, box, slug);
  return JSON.parse(new TextDecoder().decode(data));
}
