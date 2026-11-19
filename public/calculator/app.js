import { pfaRules, pfaTaxes } from './pfa.js';
import { srlTaxes } from './srl.js';
import { getHolidays, weekdaysInYear } from './holidays.js';

const $ = (id) => document.getElementById(id);
const CURRENCIES = ['RON', 'EUR', 'USD'];
const PERIODS = [
  { key: 'hourly', label: 'Hourly' },
  { key: 'daily', label: 'Daily' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'yearly', label: 'Yearly' },
];
const MONTHS_PER_YEAR = 12;

// The last edited cell stays fixed; every other cell is derived from it.
const state = {
  calendar: null,
  source: { period: 'hourly', currency: 'USD', value: 70 },
};

const dateFormatter = new Intl.DateTimeFormat('ro-RO', {
  weekday: 'short', day: 'numeric', month: 'long', timeZone: 'UTC',
});

const moneyFormatter = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 2, maximumFractionDigits: 2,
});

const round2 = (value) => Math.round(value * 100) / 100;
const money = (value, currency = 'RON') => `${moneyFormatter.format(value)} ${currency}`;
/** Parses a user-typed amount that may contain thousands separators. */
const parseAmount = (text) => {
  const value = Number(text.replaceAll(',', ''));
  return Number.isFinite(value) && value >= 0 ? value : 0;
};
const cellId = (period, currency) => `${period}-${currency}`;

const num = (id) => {
  const value = Number($(id).value);
  return Number.isFinite(value) && value >= 0 ? value : 0;
};

/** Signed number (adjustments may be negative). */
const signedNum = (id) => {
  const value = Number($(id).value);
  return Number.isFinite(value) ? value : 0;
};

/** Value of 1 unit of each currency in RON. */
const ronPer = () => ({ RON: 1, EUR: num('rateEurRon'), USD: num('rateUsdRon') });

async function loadCalendar() {
  const year = num('year');
  if (!Number.isInteger(year) || year < 1900 || year > 2099) return;
  const { source, holidays } = await getHolidays(year);
  state.calendar = { year, source, weekdays: weekdaysInYear(year), holidays };
  renderHolidays();
  calculate();
}

const FALLBACK_RATES = { date: null, source: 'fallback', EUR: 5.09, USD: 4.6 };

/** Rates come from rates.json, generated before each deploy (npm run rates). */
async function fetchRates() {
  try {
    const response = await fetch('rates.json', { cache: 'no-cache' });
    if (!response.ok) throw new Error(`rates.json responded with ${response.status}`);
    return await response.json();
  } catch (error) {
    console.warn(`Could not load rates (${error.message}); using fallback.`);
    return FALLBACK_RATES;
  }
}

async function loadRates() {
  const rates = await fetchRates();
  $('rateEurRon').value = rates.EUR.toFixed(4);
  $('rateUsdRon').value = rates.USD.toFixed(4);
  $('ratesSource').textContent = rates.date ? `(${rates.source}, ${rates.date})` : `(${rates.source})`;
}

function workingDays() {
  const { weekdays, holidays } = state.calendar;
  const holidayDays = $('includeHolidays').checked ? holidays.filter((h) => h.weekday).length : 0;
  const vacation = num('vacationDays');
  const sick = num('sickDays');
  return {
    weekdays,
    holidayDays,
    vacation,
    sick,
    worked: Math.max(weekdays - holidayDays - vacation - sick, 0),
  };
}

function renderTable() {
  $('results').innerHTML = PERIODS
    .map(({ key, label }) => {
      const cells = CURRENCIES.map((c) => {
        const id = cellId(key, c);
        return `
        <td>
          <input id="${id}" data-period="${key}" data-currency="${c}"
            type="text" inputmode="decimal" autocomplete="off" aria-label="${label} ${c}">
          <div class="extra adj" id="${id}-adj"></div>
          <div class="extra net" id="${id}-net"></div>
          <div class="extra srl" id="${id}-srl"></div>
        </td>`;
      });
      return `<tr><th>${label}</th>${cells.join('')}</tr>`;
    })
    .join('');

  $('results').addEventListener('input', (event) => {
    const { period, currency } = event.target.dataset;
    if (!period) return;
    state.source = { period, currency, value: parseAmount(event.target.value) };
    calculate();
    saveSettings();
  });

  // Reformat the edited cell with separators once the user leaves it.
  $('results').addEventListener('focusout', (event) => {
    if (event.target.dataset.period) event.target.value = moneyFormatter.format(state.source.value);
  });
}

function calculate() {
  if (!state.calendar) return;

  const days = workingDays();
  const hoursPerYear = days.worked * num('hoursPerDay');
  const rates = ronPer();
  const { period, currency, value } = state.source;

  // How many of each period fit in a year.
  const perYear = {
    hourly: hoursPerYear,
    daily: days.worked,
    monthly: MONTHS_PER_YEAR,
    yearly: 1,
  };

  const yearlyRon = value * perYear[period] * rates[currency];
  const adjustment = signedNum('adjustment');
  const adjFactor = 1 + adjustment / 100;
  const pfa = pfaTaxes(yearlyRon, {
    expenses: num('expenses'),
    minWage: num('minWage'),
    cassMaxWages: pfaRules(num('year')).cassMaxWages,
  });
  const srl = srlTaxes(yearlyRon, {
    year: num('year'),
    minWage: num('minWage'),
    expenses: num('expenses'),
    monthlySalary: num('srlSalary'),
    ownerIsEmployee: $('srlOwnerEmployee').checked,
  });

  const adjLabel = `${adjustment >= 0 ? '+' : '−'}${Math.abs(adjustment)}%`;
  const extra = (label, amount) => `<span>${label}</span> ${moneyFormatter.format(amount)}`;

  for (const { key } of PERIODS) {
    for (const c of CURRENCIES) {
      const id = cellId(key, c);
      const input = $(id);
      const valid = perYear[key] && rates[c];
      const toCell = (ron) => ron / perYear[key] / rates[c];
      const isSource = key === period && c === currency;

      input.classList.toggle('source', isSource);
      if (!isSource) input.value = valid ? moneyFormatter.format(toCell(yearlyRon)) : '';
      $(`${id}-adj`).innerHTML = valid ? extra(adjLabel, toCell(yearlyRon * adjFactor)) : '';
      $(`${id}-net`).innerHTML = valid ? extra('PFA net', toCell(pfa.net)) : '';
      $(`${id}-srl`).innerHTML = valid ? extra('SRL net', toCell(srl.ownerNet)) : '';
    }
  }

  renderPfa(pfa);
  renderSrl(srl, pfa.net);

  $('breakdown').innerHTML = `
    <span>${days.weekdays} weekdays</span>
    <span>− ${days.holidayDays} public holidays</span>
    <span>− ${days.vacation} vacation</span>
    <span>− ${days.sick} sick leave</span>
    <strong>= ${days.worked} working days · ${hoursPerYear} hours</strong>`;
}

/** Explains which CAS / CASS threshold applies to the annual net income. */
function contributionNotes({ income, casBase, cassBase, thresholds }, minWage, cassMaxWages) {
  const { casLower, casUpper, cassMin, cassMax } = thresholds;
  const wages = (amount) => (minWage ? `${round2(amount / minWage)} minimum wages` : '—');

  const cas = casBase === 0
    ? `income below ${money(casLower)} (12 minimum wages) — not mandatory`
    : `base ${money(casBase)} = ${wages(casBase)}${casBase === casUpper ? ' (cap)' : ''}`;

  let cassRule = 'actual net income, between 6 and the cap';
  if (income < cassMin) cassRule = 'minimum base';
  else if (income > cassMax) cassRule = `cap of ${cassMaxWages} minimum wages`;
  const cass = `base ${money(cassBase)} = ${wages(cassBase)} (${cassRule})`;

  return { cas, cass };
}

/** Total taxes as a share of gross, and each tax as a share of that total. */
function renderTaxSummary({ gross, cas, cass, tax }) {
  const total = cas + cass + tax;
  const percent = (part, whole) => (whole ? `${round2((part / whole) * 100)}%` : '0%');
  const parts = [['CAS', cas], ['CASS', cass], ['Income tax', tax]]
    .map(([label, amount]) => `<dt class="sub">${label}</dt>
      <dd class="sub">${money(amount)} <small>${percent(amount, total)} of taxes</small></dd>`)
    .join('');
  return `<dt class="taxes">Total taxes</dt>
    <dd class="taxes">${money(total)} <small>${percent(total, gross)} of gross</small></dd>
    ${parts}`;
}

function renderPfa(pfa) {
  const { gross, expenses, income, cas, cass, tax, net, thresholds } = pfa;
  const share = (amount) => (gross ? ` <small>${round2((amount / gross) * 100)}%</small>` : '');
  const { cassMaxWages } = pfaRules(num('year'));
  const notes = contributionNotes(pfa, num('minWage'), cassMaxWages);
  const deductions = [
    ['Deductible expenses', expenses],
    [`CAS — pension (25%)<small>${notes.cas}</small>`, cas],
    [`CASS — health (10%)<small>${notes.cass}</small>`, cass],
    ['Income tax (10%)<small>on net income − CAS − CASS</small>', tax],
  ];
  $('pfa').innerHTML = `<dt>Gross revenue</dt><dd>${money(gross)}</dd>
    <dt>Annual net income</dt><dd>${money(income)}</dd>
    ${deductions
    .map(([label, amount]) => `<dt>${label}</dt><dd class="negative">− ${money(amount)}${share(amount)}</dd>`)
    .join('')}
    <dt class="total">Net income</dt><dd class="total">${money(net)}${share(net)}</dd>
    ${renderTaxSummary({ gross, cas, cass, tax })}`;

  $('pfaThresholds').innerHTML = `
    <tr><th>CAS mandatory from (12 wages)</th><td>${money(thresholds.casLower)}</td></tr>
    <tr><th>CAS base cap (24 wages)</th><td>${money(thresholds.casUpper)}</td></tr>
    <tr><th>CASS minimum base (6 wages)</th><td>${money(thresholds.cassMin)}</td></tr>
    <tr><th>CASS base cap (${cassMaxWages} wages)</th><td>${money(thresholds.cassMax)}</td></tr>
    <tr><th>Maximum CAS · CASS</th><td>${money(thresholds.maxCas)} · ${money(thresholds.maxCass)}</td></tr>`;
}

const percentOf = (part, whole) => (whole ? `${round2((part / whole) * 100)}%` : '0%');

/** One <dt>/<dd> pair; deductions are shown with a minus sign. */
function row(label, amount, { note = '', deduction = false, share = '', cls = '' } = {}) {
  const value = `${deduction ? '− ' : ''}${money(amount)}`;
  const classes = [cls, deduction ? 'negative' : ''].filter(Boolean).join(' ');
  return `<dt class="${cls}">${label}${note ? `<small>${note}</small>` : ''}</dt>
    <dd class="${classes}">${value}${share ? ` <small>${share}</small>` : ''}</dd>`;
}

const quarterRange = (from, to) => (from === to ? `Q${from}` : `Q${from}–Q${to}`);

function renderSrl(srl, pfaNet) {
  const { rules, capRon, switchQuarter, revenue, expenses, employee, microTax, profitTax } = srl;
  const { dividends, dividendTax, dividendCass, ownerIsEmployee, ownerNet } = srl;
  const ofRevenue = (amount) => percentOf(amount, revenue);
  const minWage = num('minWage');
  const dividendRate = `${rules.dividendTaxRate * 100}%`;

  const exceeded = switchQuarter !== null;
  $('srlRegime').textContent = exceeded
    ? `Cap exceeded in Q${switchQuarter} — profit tax 16%`
    : 'Micro regime';
  $('srlRegime').classList.toggle('warn', exceeded);

  const microQuarters = exceeded ? switchQuarter - 1 : 4;
  const microNote = microQuarters ? `on revenue, ${quarterRange(1, microQuarters)}` : 'not applicable';
  const cassNote = dividendCass.tierWages
    ? `base ${money(dividendCass.base)} = ${dividendCass.tierWages} minimum wages (tier)`
    : `net dividends below ${money(6 * minWage)} (6 minimum wages)`;

  const salaryTaxes = employee.cas + employee.cass + employee.tax + (employee.employerCost - employee.gross);
  const taxes = [
    ['Micro tax', microTax],
    ['Profit tax', profitTax],
    ['Dividend tax', dividendTax],
    ['CASS on dividends', dividendCass.cass],
    ...(ownerIsEmployee ? [['Salary taxes (CAS, CASS, income tax, CAM)', salaryTaxes]] : []),
  ].filter(([, amount]) => amount > 0);
  const totalTaxes = taxes.reduce((sum, [, amount]) => sum + amount, 0);
  const diff = ownerNet - pfaNet;

  $('srl').innerHTML = [
    row('Gross revenue', revenue),
    row('Deductible expenses', expenses, { deduction: true, share: ofRevenue(expenses) }),
    row('Employee cost', employee.employerCost, {
      deduction: true,
      share: ofRevenue(employee.employerCost),
      note: `${money(employee.gross / 12)} gross / month + 2.25% CAM`,
    }),
    row('Micro tax', microTax, { deduction: true, share: ofRevenue(microTax), note: microNote }),
    exceeded ? row('Profit tax (16%)', profitTax, {
      deduction: true,
      share: ofRevenue(profitTax),
      note: `on profit, ${quarterRange(switchQuarter, 4)}`,
    }) : '',
    row('Dividends paid out', dividends),
    row(`Dividend tax (${dividendRate})`, dividendTax, { deduction: true, share: ofRevenue(dividendTax) }),
    row('CASS on dividends (10%)', dividendCass.cass, {
      deduction: true, share: ofRevenue(dividendCass.cass), note: cassNote,
    }),
    ownerIsEmployee ? row('Owner net salary', employee.net, {
      note: 'after 25% CAS, 10% CASS, 10% income tax', share: ofRevenue(employee.net),
    }) : '',
    row('Net to owner', ownerNet, { cls: 'total', share: ofRevenue(ownerNet) }),
    row('Total taxes', totalTaxes, { cls: 'taxes', share: `${ofRevenue(totalTaxes)} of gross` }),
    ...taxes.map(([label, amount]) => row(label, amount, {
      cls: 'sub', share: `${percentOf(amount, totalTaxes)} of taxes`,
    })),
    row(diff >= 0 ? 'SRL pays more by' : 'PFA pays more by', Math.abs(diff), { cls: diff >= 0 ? 'better' : 'worse' }),
  ].join('');

  const tiers = [6, 12, 24].map((wages) => `<tr><th>CASS on dividends from ${wages} wages</th>
    <td>${money(wages * minWage)} → ${money(wages * minWage * 0.1)}</td></tr>`).join('');
  const higherRate = rules.microRates.find(({ fromEur }) => fromEur > 0);
  $('srlThresholds').innerHTML = `
    <tr><th>Micro cap (€${moneyFormatter.format(rules.capEur)} × ${rules.eurRate})</th><td>${money(capRon)}</td></tr>
    ${higherRate ? `<tr><th>3% micro tax above €${moneyFormatter.format(higherRate.fromEur)}</th>
      <td>${money(higherRate.fromEur * rules.eurRate)}</td></tr>` : ''}
    <tr><th>Dividend tax</th><td>${dividendRate}</td></tr>
    ${tiers}`;
}

function renderHolidays() {
  const { year, holidays, source } = state.calendar;
  $('holidayYear').textContent = `${year} (${source})`;
  $('holidayList').innerHTML = holidays
    .map((h) => {
      const label = dateFormatter.format(new Date(`${h.date}T00:00:00Z`));
      const tag = h.weekday ? '' : ' <em>(weekend)</em>';
      return `<li class="${h.weekday ? '' : 'weekend'}"><span>${label}</span> ${h.name}${tag}</li>`;
    })
    .join('');
}

/*
 * User edits are remembered per browser. Only fields the user actually changed are stored,
 * so untouched ones keep following their defaults (e.g. fresh BNR rates, the year's minimum wage).
 */
const SETTINGS_KEY = 'calculatorSettings';
const SETTING_FIELDS = [
  'year', 'hoursPerDay', 'vacationDays', 'sickDays', 'includeHolidays', 'rateEurRon', 'rateUsdRon',
  'adjustment', 'expenses', 'minWage', 'srlSalary', 'srlOwnerEmployee',
];
const YEAR_DEPENDENT_FIELDS = ['minWage', 'srlSalary'];

function loadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY));
    return { fields: saved?.fields ?? {}, source: saved?.source ?? null };
  } catch {
    return { fields: {}, source: null };
  }
}

const settings = loadSettings();

function saveSettings() {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify({ fields: settings.fields, source: state.source }));
  } catch {
    // Storage unavailable: edits still work, they just aren't remembered.
  }
}

const isValidSource = (source) => PERIODS.some(({ key }) => key === source?.period)
  && CURRENCIES.includes(source?.currency)
  && Number.isFinite(source?.value) && source.value >= 0;

const fieldValue = (input) => (input.type === 'checkbox' ? input.checked : input.value);

function restoreField(id) {
  if (!(id in settings.fields)) return;
  const input = $(id);
  if (input.type === 'checkbox') input.checked = Boolean(settings.fields[id]);
  else input.value = String(settings.fields[id]);
}

if (isValidSource(settings.source)) state.source = settings.source;

renderTable();
const { period, currency, value } = state.source;
$(cellId(period, currency)).value = moneyFormatter.format(value);

$('year').value = new Date().getFullYear();
restoreField('year');
const applyYearRules = () => {
  const { minWage } = pfaRules(num('year'));
  $('minWage').value = minWage;
  $('srlSalary').value = minWage;
};
applyYearRules();
$('year').addEventListener('change', () => {
  // A new year brings its own minimum wage, replacing any earlier override.
  for (const id of YEAR_DEPENDENT_FIELDS) delete settings.fields[id];
  saveSettings();
  applyYearRules();
  loadCalendar();
});
for (const id of SETTING_FIELDS) {
  $(id).addEventListener('input', () => {
    settings.fields[id] = fieldValue($(id));
    saveSettings();
    if (id !== 'year') calculate();
  });
}

$('resetSettings').addEventListener('click', () => {
  try {
    localStorage.removeItem(SETTINGS_KEY);
  } catch {
    // Nothing stored.
  }
  window.location.reload();
});

/** Remembers which cards are open or collapsed (per browser; storage may be unavailable). */
function persistCardState() {
  const KEY = 'cardState';
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) ?? {};
  } catch {
    // Storage blocked or corrupt: keep the default layout.
  }
  for (const card of document.querySelectorAll('details.card[data-card]')) {
    if (card.dataset.card in saved) card.open = saved[card.dataset.card];
    card.addEventListener('toggle', () => {
      saved[card.dataset.card] = card.open;
      try {
        localStorage.setItem(KEY, JSON.stringify(saved));
      } catch {
        // Ignore: collapsing still works, it just isn't remembered.
      }
    });
  }
}

persistCardState();
await loadRates();
// Restore after the defaults and fetched rates are in place, so saved edits win.
SETTING_FIELDS.filter((id) => id !== 'year').forEach(restoreField);
await loadCalendar();
