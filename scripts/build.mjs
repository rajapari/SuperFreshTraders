// Copies only the public website into dist/, so notes, tests and the owner/ folder can never be published.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const at = (...p) => path.join(root, ...p);
fs.rmSync(at('dist'), { recursive: true, force: true });
fs.mkdirSync(at('dist'));
for (const f of fs.readdirSync(root)) if (f.endsWith('.html')) fs.copyFileSync(at(f), at('dist', f));
fs.cpSync(at('assets'), at('dist', 'assets'), { recursive: true });

// The server needs the same products and prices as the website, so it never trusts a price sent by a browser.
const read = (f) => fs.readFileSync(at('assets/js', f), 'utf8');
const { CONFIG, PRODUCTS } = new Function(`${read('config.js')}\n${read('products.js')}\nreturn { CONFIG, PRODUCTS };`)();
const products = PRODUCTS.map(({ id, name, size, price }) => ({ id, name, size, price }));
fs.writeFileSync(at('netlify/lib/catalog.mjs'), `// Made by scripts/build.mjs. Do not edit.
export const products = ${JSON.stringify(products, null, 2)};
export const deliveryCharge = ${JSON.stringify(CONFIG.deliveryCharge ?? null)};
`);
console.log(`Built dist/ with ${products.length} products`);
