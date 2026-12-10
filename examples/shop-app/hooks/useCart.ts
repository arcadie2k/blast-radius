import { useCartContext } from "@/context/CartContext";
import { addMoney, type Money } from "@/lib/money";

export function useCart() {
  const cart = useCartContext();
  const total: Money = cart.lines.reduce<Money>(
    (sum, line) => addMoney(sum, { amount: line.product.price.amount * line.qty, currency: sum.currency }),
    { amount: 0, currency: "USD" },
  );
  const count = cart.lines.reduce((n, l) => n + l.qty, 0);
  return { ...cart, total, count };
}
