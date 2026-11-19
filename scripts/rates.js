const BNR_URL = 'https://curs.bnr.ro/nbrfxrates.xml';
const TTL_MS = 60 * 60 * 1000;
const FALLBACK = { date: null, source: 'fallback', EUR: 5.09, USD: 4.6 };

let cache = { fetchedAt: 0, data: null };

const extractRate = (xml, currency) => {
  const match = xml.match(new RegExp(`<Rate currency="${currency}"(?: multiplier="(\\d+)")?>([\\d.]+)</Rate>`));
  if (!match) throw new Error(`Missing ${currency} rate in BNR feed`);
  const [, multiplier = '1', rate] = match;
  return Number(rate) / Number(multiplier);
};

/** Official BNR exchange rates (RON per 1 unit), cached; falls back to cached or static values. */
export async function getRates() {
  if (cache.data && Date.now() - cache.fetchedAt < TTL_MS) return cache.data;

  try {
    const response = await fetch(BNR_URL, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`BNR responded with ${response.status}`);
    const xml = await response.text();

    const data = {
      date: xml.match(/<Cube date="(\d{4}-\d{2}-\d{2})"/)?.[1] ?? null,
      source: 'BNR',
      EUR: extractRate(xml, 'EUR'),
      USD: extractRate(xml, 'USD'),
    };
    cache = { fetchedAt: Date.now(), data };
    return data;
  } catch (error) {
    console.warn(`Could not fetch BNR rates (${error.message}); using fallback.`);
    return cache.data ?? FALLBACK;
  }
}
