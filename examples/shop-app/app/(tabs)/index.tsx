import { ActivityIndicator, FlatList } from "react-native";
import { ProductCard } from "@/components/ProductCard";
import { useProducts } from "@/hooks/useProducts";

export default function ShopScreen() {
  const { products, loading } = useProducts();
  if (loading) return <ActivityIndicator />;
  return <FlatList data={products} keyExtractor={(p) => p.id} renderItem={({ item }) => <ProductCard product={item} />} />;
}
