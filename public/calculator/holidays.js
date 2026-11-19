const DAY_MS = 24 * 60 * 60 * 1000;

const utcDate = (year, month, day) => new Date(Date.UTC(year, month - 1, day));
const addDays = (date, days) => new Date(date.getTime() + days * DAY_MS);
const toIso = (date) => date.toISOString().slice(0, 10);
const isWeekday = (date) => date.getUTCDay() !== 0 && date.getUTCDay() !== 6;

/** Orthodox Easter (Meeus Julian algorithm), converted to the Gregorian calendar. */
export function orthodoxEaster(year) {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31);
  const day = ((d + e + 114) % 31) + 1;
  const julianOffset = Math.floor(year / 100) - Math.floor(year / 400) - 2; // 13 days for 1900-2099
  return addDays(utcDate(year, month, day), julianOffset);
}

const NAGER_URL = 'https://date.nager.at/api/v3/PublicHolidays';
const holidayCache = new Map();

/** Groups holidays by date (some coincide, e.g. Rusalii Monday on June 1) and flags weekdays. */
function mergeByDate(entries) {
  const byDate = new Map();
  for (const { date, name } of entries) {
    const entry = byDate.get(date) ?? { date, names: [], weekday: isWeekday(new Date(`${date}T00:00:00Z`)) };
    if (!entry.names.includes(name)) entry.names.push(name);
    byDate.set(date, entry);
  }

  return [...byDate.values()]
    .sort((x, y) => x.date.localeCompare(y.date))
    .map(({ date, names, weekday }) => ({ date, name: names.join(' / '), weekday }));
}

/** Romanian public holidays from the Nager.Date API, cached per year; falls back to local calculation. */
export async function getHolidays(year) {
  if (holidayCache.has(year)) return holidayCache.get(year);

  try {
    const response = await fetch(`${NAGER_URL}/${year}/RO`, { signal: AbortSignal.timeout(5000) });
    if (!response.ok) throw new Error(`Nager.Date responded with ${response.status}`);
    const entries = (await response.json())
      .filter((h) => h.types?.includes('Public'))
      .map((h) => ({ date: h.date, name: h.localName }));

    const result = { source: 'Nager.Date', holidays: mergeByDate(entries) };
    holidayCache.set(year, result);
    return result;
  } catch (error) {
    console.warn(`Could not fetch holidays for ${year} (${error.message}); using local calculation.`);
    return { source: 'local', holidays: romanianHolidays(year) };
  }
}

/** Legal public holidays in Romania (Codul Muncii, art. 139) — offline fallback. */
export function romanianHolidays(year) {
  const easter = orthodoxEaster(year);
  const holidays = [
    [utcDate(year, 1, 1), 'Anul Nou'],
    [utcDate(year, 1, 2), 'Anul Nou (a doua zi)'],
    [utcDate(year, 1, 24), 'Ziua Unirii Principatelor Române'],
    [addDays(easter, -2), 'Vinerea Mare'],
    [easter, 'Paștele Ortodox'],
    [addDays(easter, 1), 'Paștele Ortodox (a doua zi)'],
    [utcDate(year, 5, 1), 'Ziua Muncii'],
    [utcDate(year, 6, 1), 'Ziua Copilului'],
    [addDays(easter, 49), 'Rusaliile'],
    [addDays(easter, 50), 'Rusaliile (a doua zi)'],
    [utcDate(year, 8, 15), 'Adormirea Maicii Domnului'],
    [utcDate(year, 11, 30), 'Sfântul Andrei'],
    [utcDate(year, 12, 1), 'Ziua Națională a României'],
    [utcDate(year, 12, 25), 'Crăciunul'],
    [utcDate(year, 12, 26), 'Crăciunul (a doua zi)'],
  ];

  if (year >= 2024) {
    holidays.push(
      [utcDate(year, 1, 6), 'Botezul Domnului (Boboteaza)'],
      [utcDate(year, 1, 7), 'Sfântul Ioan Botezătorul'],
    );
  }

  return mergeByDate(holidays.map(([date, name]) => ({ date: toIso(date), name })));
}

export function weekdaysInYear(year) {
  let count = 0;
  for (let d = utcDate(year, 1, 1); d.getUTCFullYear() === year; d = addDays(d, 1)) {
    if (isWeekday(d)) count += 1;
  }
  return count;
}
