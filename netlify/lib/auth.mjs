import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

const HOURS = 12;
const NAME = 'owner_session';
const hash = (v) => createHash('sha256').update(v).digest();
const same = (a, b) => timingSafeEqual(hash(a), hash(b));
const password = () => process.env.OWNER_PASSWORD || '';
export const ready = () => password().length >= 12;

// The signing key mixes a stored random secret with the password: changing the password signs every device out.
const key = async (store) => {
  let secret = await store.get('secret');
  if (!secret) {
    await store.set('secret', randomBytes(32).toString('hex'), { onlyIfNew: true });
    secret = await store.get('secret');
  }
  return createHmac('sha256', secret).update(password()).digest();
};
const sign = async (store, until) => createHmac('sha256', await key(store)).update(until).digest('hex');

export const correct = (given) => ready() && typeof given === 'string' && same(given, password());

const cookie = (req, value, age) => {
  const local = ['localhost', '127.0.0.1'].includes(new URL(req.url).hostname);
  return `${NAME}=${value}; Path=/api; HttpOnly; SameSite=Strict; Max-Age=${age}${local ? '' : '; Secure'}`;
};
export const signIn = async (req, store) => {
  const until = String(Date.now() + HOURS * 3600000);
  return cookie(req, `${until}.${await sign(store, until)}`, HOURS * 3600);
};
export const signOut = (req) => cookie(req, '', 0);

export const signedIn = async (req, store) => {
  if (!ready()) return false;
  const found = (req.headers.get('cookie') || '').split(/;\s*/).find((c) => c.startsWith(`${NAME}=`));
  const [until, mark] = (found || '').slice(NAME.length + 1).split('.');
  if (!mark || !/^\d+$/.test(until) || Number(until) < Date.now()) return false;
  return same(mark, await sign(store, until));
};
