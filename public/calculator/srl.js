/**
 * Romanian SRL taxed as a microenterprise (Fiscal Code art. 47–54), with all profit paid
 * out as dividends to a single owner. All amounts are yearly, in RON.
 *
 * Revenue is assumed to be earned evenly across the year. When cumulative revenue crosses
 * the micro cap, the company moves to 16% profit tax starting with that quarter.
 */
const PROFIT_TAX_RATE = 0.16;
const CAM_RATE = 0.0225; // employer's work insurance contribution
const SALARY_CAS_RATE = 0.25;
const SALARY_CASS_RATE = 0.1;
const SALARY_TAX_RATE = 0.1;
const DIVIDEND_CASS_RATE = 0.1;
const DIVIDEND_CASS_TIERS = [24, 12, 6]; // minimum wages, highest first
const QUARTERS = 4;

/**
 * Per income year. capEur and microRates thresholds are converted to RON at the BNR rate
 * on the last banking day of the previous year (eurRate).
 */
const RULES_BY_YEAR = [
  {
    year: 2024,
    capEur: 500000,
    eurRate: 4.9746,
    microRates: [{ fromEur: 0, rate: 0.01 }, { fromEur: 60000, rate: 0.03 }],
    dividendTaxRate: 0.08,
  },
  {
    year: 2025,
    capEur: 250000,
    eurRate: 4.9741,
    microRates: [{ fromEur: 0, rate: 0.01 }, { fromEur: 60000, rate: 0.03 }],
    dividendTaxRate: 0.1,
  },
  {
    year: 2026,
    capEur: 100000,
    eurRate: 5.0985,
    microRates: [{ fromEur: 0, rate: 0.01 }],
    dividendTaxRate: 0.16,
  },
];

/** Rules for an income year: the latest known year that is not after it. */
export function srlRules(year) {
  return RULES_BY_YEAR.findLast((rules) => rules.year <= year) ?? RULES_BY_YEAR[0];
}

/** Micro rate for cumulative revenue (RON): the highest tier reached. */
const microRate = (cumulative, { microRates, eurRate }) =>
  microRates.findLast(({ fromEur }) => cumulative > fromEur * eurRate || fromEur === 0).rate;

/** CASS on dividends: 10% of the highest 6 / 12 / 24 minimum-wage tier reached. */
function dividendCass(netDividends, minWage) {
  const tierWages = DIVIDEND_CASS_TIERS.find((wages) => netDividends >= wages * minWage) ?? 0;
  const base = tierWages * minWage;
  return { tierWages, base, cass: base * DIVIDEND_CASS_RATE };
}

/** Yearly cost and net of a monthly gross salary (no personal deduction or reliefs). */
function salary(monthlyGross) {
  const gross = monthlyGross * 12;
  const cas = gross * SALARY_CAS_RATE;
  const cass = gross * SALARY_CASS_RATE;
  const tax = (gross - cas - cass) * SALARY_TAX_RATE;
  return { gross, employerCost: gross * (1 + CAM_RATE), cas, cass, tax, net: gross - cas - cass - tax };
}

/**
 * @param {number} revenue yearly revenue in RON
 * @param {{
 *   year: number, minWage: number, expenses?: number, monthlySalary?: number, ownerIsEmployee?: boolean
 * }} options ownerIsEmployee adds the employee's net salary to the owner's income
 */
export function srlTaxes(revenue, {
  year, minWage, expenses = 0, monthlySalary = 0, ownerIsEmployee = true,
}) {
  const rules = srlRules(year);
  const capRon = rules.capEur * rules.eurRate;
  const employee = salary(monthlySalary);
  const costs = expenses + employee.employerCost;

  // Walk the quarters: micro tax on revenue until the cap is crossed, then profit tax.
  const quarterRevenue = revenue / QUARTERS;
  const quarterProfit = (revenue - costs) / QUARTERS;
  let microTax = 0;
  let profitBase = 0;
  let switchQuarter = null;
  for (let quarter = 1; quarter <= QUARTERS; quarter += 1) {
    const cumulative = quarterRevenue * quarter;
    if (switchQuarter === null && cumulative > capRon) switchQuarter = quarter;
    if (switchQuarter === null) microTax += quarterRevenue * microRate(cumulative, rules);
    else profitBase += quarterProfit;
  }
  const profitTax = Math.max(profitBase, 0) * PROFIT_TAX_RATE;

  const dividends = Math.max(revenue - costs - microTax - profitTax, 0);
  const dividendTax = dividends * rules.dividendTaxRate;
  const cass = dividendCass(dividends - dividendTax, minWage);
  const ownerDividends = dividends - dividendTax - cass.cass;
  const ownerNet = ownerDividends + (ownerIsEmployee ? employee.net : 0);

  return {
    rules,
    capRon,
    switchQuarter,
    revenue,
    expenses,
    employee,
    microTax,
    profitTax,
    dividends,
    dividendTax,
    dividendCass: cass,
    ownerDividends,
    ownerIsEmployee,
    ownerNet,
  };
}
