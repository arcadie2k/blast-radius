import { Image, Pressable, Text, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { router } from "expo-router";
import type { Product } from "@/lib/api";
import { PriceTag } from "./ui";

export function ProductCard({ product }: { product: Product }) {
  return (
    <Animated.View entering={FadeIn}>
      <Pressable onPress={() => router.push(`/product/${product.id}`)}>
        <Image source={{ uri: product.imageUrl }} style={{ height: 160, borderRadius: 12 }} />
        <View style={{ paddingVertical: 8 }}>
          <Text numberOfLines={1}>{product.title}</Text>
          <PriceTag price={product.price} />
        </View>
      </Pressable>
    </Animated.View>
  );
}
