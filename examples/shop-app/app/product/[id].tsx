import { ScrollView, Text } from "react-native";
import { useLocalSearchParams } from "expo-router";
import { Button, PriceTag } from "@/components/ui";
import { useProduct } from "@/hooks/useProducts";
import { useCart } from "@/hooks/useCart";

export default function ProductScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const product = useProduct(id);
  const { add } = useCart();
  if (!product) return null;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      <Text style={{ fontSize: 22 }}>{product.title}</Text>
      <PriceTag price={product.price} strong />
      <Button title="Add to cart" onPress={() => add(product)} />
    </ScrollView>
  );
}
