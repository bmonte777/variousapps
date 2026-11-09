import Decimal from 'decimal.js';

// 40 significant digits is far more than any unit factor needs, so results are exact to
// the digits a person would ever read, with no floating-point noise.
Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_EVEN, toExpNeg: -9, toExpPos: 30 });

export { Decimal };
