import { Text, View } from "react-native";
import type { CartLine } from "@/context/CartContext";
import { PriceTag } from "./PriceTag";
import { Button } from "./ui/Button";

export function CartLineRow({ line, onRemove }: { line: CartLine; onRemove: () => void }) {
  return (
    <View style={{ flexDirection: "row", justifyContent: "space-between", paddingVertical: 8 }}>
      <Text>
        {line.qty} x {line.product.title}
      </Text>
      <PriceTag price={{ ...line.product.price, amount: line.product.price.amount * line.qty }} />
      <Button title="Remove" onPress={onRemove} />
    </View>
  );
}
