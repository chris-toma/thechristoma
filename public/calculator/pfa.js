/**
 * Romanian PFA (persoană fizică autorizată) taxes, "sistem real", per the Fiscal Code
 * (art. 148 CAS, art. 170 CASS). Contributions are computed on the annual net income;
 * all amounts are yearly, in RON.
 */
const INCOME_TAX_RATE = 0.1;
const CAS_RATE = 0.25; // pension contribution
const CASS_RATE = 0.1; // health contribution

// Contribution thresholds, expressed in minimum gross monthly wages.
const CAS_LOWER_WAGES = 12;
const CAS_UPPER_WAGES = 24;
const CASS_MIN_WAGES = 6;

/**
 * Per income year: minimum gross wage in force on 1 January and the CASS ceiling.
 * The CASS ceiling rose from 60 to 72 minimum wages starting with 2026 income.
 */
const RULES_BY_YEAR = [
  { year: 2024, minWage: 3700, cassMaxWages: 60 },
  { year: 2025, minWage: 4050, cassMaxWages: 60 },
  { year: 2026, minWage: 4050, cassMaxWages: 72 },
];

/** Rules for an income year: the latest known year that is not after it. */
export function pfaRules(year) {
  return RULES_BY_YEAR.findLast((rules) => rules.year <= year) ?? RULES_BY_YEAR[0];
}

/** Annual thresholds (plafoane) in RON for a minimum wage. */
export function pfaThresholds(minWage, cassMaxWages) {
  const casUpper = CAS_UPPER_WAGES * minWage;
  const cassMax = cassMaxWages * minWage;
  return {
    casLower: CAS_LOWER_WAGES * minWage,
    casUpper,
    cassMin: CASS_MIN_WAGES * minWage,
    cassMax,
    maxCas: casUpper * CAS_RATE,
    maxCass: cassMax * CASS_RATE,
  };
}

/** CAS base: none below 12 wages, 12 wages between 12 and 24, 24 wages from 24 up. */
function casBase(income, { casLower, casUpper }) {
  if (income < casLower) return 0;
  if (income < casUpper) return casLower;
  return casUpper;
}

/**
 * @param {number} gross yearly revenue in RON
 * @param {{ expenses?: number, minWage: number, cassMaxWages: number }} options
 */
export function pfaTaxes(gross, { expenses = 0, minWage, cassMaxWages }) {
  const thresholds = pfaThresholds(minWage, cassMaxWages);
  if (gross <= 0) {
    return { thresholds, gross: 0, expenses: 0, income: 0, casBase: 0, cas: 0, cassBase: 0, cass: 0, tax: 0, net: 0 };
  }

  const income = Math.max(gross - expenses, 0);
  const casBaseValue = casBase(income, thresholds);
  const cassBase = Math.min(Math.max(income, thresholds.cassMin), thresholds.cassMax);
  const cas = casBaseValue * CAS_RATE;
  const cass = cassBase * CASS_RATE;
  // CAS and CASS are deductible from the income tax base.
  const tax = Math.max(income - cas - cass, 0) * INCOME_TAX_RATE;
  const net = gross - expenses - cas - cass - tax;

  return { thresholds, gross, expenses, income, casBase: casBaseValue, cas, cassBase, cass, tax, net };
}
