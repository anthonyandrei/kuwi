import { currencyPrecision, parseAmountToMinorUnits, type CurrencyCode } from "./ledger.ts";

// Retain the fraction through division and round once, when converting to minor units.
export function calculateExpense(expression: string, currency: CurrencyCode): number | null {
  if (!expression || expression.length > 64) return null;
  const tokens = expression.split(/([+\-*/])/);
  const first = parseAmountToMinorUnits(tokens[0], currency);
  if (first === null) return null;
  const scale = 10n ** BigInt(currencyPrecision[currency]);
  let numerator = BigInt(first);
  let denominator = 1n;
  let sum = 0n;
  let divisor = 1n;
  for (let i = 1; i < tokens.length; i += 2) {
    const value = parseAmountToMinorUnits(tokens[i + 1], currency);
    if (value === null) return null;
    const n = BigInt(value);
    switch (tokens[i]) {
      case "*":
        numerator *= n;
        denominator *= scale;
        break;
      case "/":
        if (!n) return null;
        numerator *= scale;
        denominator *= n;
        break;
      default:
        sum = sum * denominator + numerator * divisor;
        divisor *= denominator;
        numerator = tokens[i] === "+" ? n : -n;
        denominator = 1n;
    }
  }
  sum = sum * denominator + numerator * divisor;
  divisor *= denominator;
  if (sum < 0n) return null;
  const result = Number((sum + divisor / 2n) / divisor);
  return Number.isSafeInteger(result) ? result : null;
}
