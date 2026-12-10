import { addMoney, formatPrice } from "@/lib/money";

describe("money", () => {
  it("formats cents", () => {
    expect(formatPrice({ amount: 1999, currency: "USD" })).toBe("$19.99");
  });
  it("adds same currency", () => {
    expect(addMoney({ amount: 1, currency: "EUR" }, { amount: 2, currency: "EUR" }).amount).toBe(3);
  });
});
