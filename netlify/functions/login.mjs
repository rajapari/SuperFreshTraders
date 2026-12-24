import { open, json, readBody, sameSite } from '../lib/store.mjs';
import { correct, ready, signIn, signOut } from '../lib/auth.mjs';

export default async (req, context) => {
  if (!sameSite(req)) return json({ error: 'Not allowed' }, 403);
  if (req.method === 'DELETE') return json({ ok: true }, 200, { 'set-cookie': signOut(req) });
  if (req.method !== 'POST') return json({ error: 'Not allowed' }, 405);
  if (!ready()) return json({ error: 'setup' }, 503);
  const body = await readBody(req, 2000);
  if (!correct(body?.password)) {
    await new Promise((r) => setTimeout(r, 500));
    return json({ error: 'Wrong password' }, 401);
  }
  return json({ ok: true }, 200, { 'set-cookie': await signIn(req, open(context)) });
};

// Five tries a minute from one address, to stop password guessing.
export const config = { path: '/api/login', rateLimit: { windowLimit: 5, windowSize: 60, aggregateBy: ['ip', 'domain'] } };
