import { useEffect, useState } from "react";
import { getProduct, getProducts, type Product } from "@/lib/api";

export function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    getProducts().then(setProducts).finally(() => setLoading(false));
  }, []);
  return { products, loading };
}

export function useProduct(id: string) {
  const [product, setProduct] = useState<Product | null>(null);
  useEffect(() => {
    getProduct(id).then(setProduct);
  }, [id]);
  return product;
}
