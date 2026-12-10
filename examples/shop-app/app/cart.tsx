import { FlatList, View } from "react-native";
import { router } from "expo-router";
import { CartLineRow } from "@/components/CartLineRow";
import { Button, PriceTag } from "@/components/ui";
import { useCart } from "@/hooks/useCart";

export default function CartScreen() {
  const { lines, remove, total, count } = useCart();
  return (
    <View style={{ flex: 1, padding: 16 }}>
      <FlatList
        data={lines}
        keyExtractor={(l) => l.product.id}
        renderItem={({ item }) => <CartLineRow line={item} onRemove={() => remove(item.product.id)} />}
      />
      <PriceTag price={total} strong />
      <Button title="Checkout" disabled={count === 0} onPress={() => router.push("/checkout")} />
    </View>
  );
}
