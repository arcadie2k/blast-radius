import { useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { Button, PriceTag } from "@/components/ui";
import { useCart } from "@/hooks/useCart";
import { useAuth } from "@/hooks/useAuth";
import { placeOrder } from "@/lib/api";

export default function CheckoutScreen() {
  const { lines, total, clear } = useCart();
  const token = useAuth((s) => s.token);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    if (!token) return router.push("/login");
    try {
      await placeOrder(lines.map((l) => ({ productId: l.product.id, qty: l.qty })), token);
      clear();
      router.replace("/");
    } catch (e) {
      setError(String(e));
    }
  }

  return (
    <View style={{ padding: 16, gap: 12 }}>
      <PriceTag price={total} strong />
      {error && <Text style={{ color: "crimson" }}>{error}</Text>}
      <Button title="Place order" onPress={submit} />
    </View>
  );
}
