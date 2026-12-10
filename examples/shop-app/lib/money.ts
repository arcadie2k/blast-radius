export type Currency = "USD" | "EUR";

export interface Money {
  amount: number;
  currency: Currency;
}

export function formatPrice(money: Money): string {
  const symbol = money.currency === "EUR" ? "€" : "$";
  return `${symbol}${(money.amount / 100).toFixed(2)}`;
}

export function addMoney(a: Money, b: Money): Money {
  if (a.currency !== b.currency) throw new Error("currency mismatch");
  return { amount: a.amount + b.amount, currency: a.currency };
}
