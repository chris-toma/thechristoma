// Saves today's BNR exchange rates for the calculator; runs before every deploy.
import { writeFile } from 'node:fs/promises';
import { getRates } from './rates.js';

const target = new URL('../public/calculator/rates.json', import.meta.url);
const rates = await getRates();
await writeFile(target, `${JSON.stringify(rates, null, 2)}\n`);

console.log(`Saved exchange rates (${rates.source}${rates.date ? `, ${rates.date}` : ''})`);
