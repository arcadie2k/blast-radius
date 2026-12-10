import { Text } from "react-native";
import { formatPrice, type Money } from "@/lib/money";

export function PriceTag({ price, strong }: { price: Money; strong?: boolean }) {
  return <Text style={{ fontWeight: strong ? "700" : "400" }}>{formatPrice(price)}</Text>;
}
