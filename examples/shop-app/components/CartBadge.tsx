import { Text, View } from "react-native";
import Animated, { ZoomIn } from "react-native-reanimated";
import { useCart } from "@/hooks/useCart";

export function CartBadge() {
  const { count } = useCart();
  if (count === 0) return null;
  return (
    <Animated.View entering={ZoomIn}>
      <View style={{ backgroundColor: "crimson", borderRadius: 10, paddingHorizontal: 6 }}>
        <Text style={{ color: "#fff", fontSize: 12 }}>{count}</Text>
      </View>
    </Animated.View>
  );
}
