import type { Money } from "./money";

export const API_URL = "https://api.example-shop.dev";

export interface Product {
  id: string;
  title: string;
  price: Money;
  imageUrl: string;
}

export async function fetchJSON<T>(path: string, token?: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

export function getProducts(): Promise<Product[]> {
  return fetchJSON<Product[]>("/products");
}

export function getProduct(id: string): Promise<Product> {
  return fetchJSON<Product>(`/products/${id}`);
}

export function placeOrder(items: { productId: string; qty: number }[], token: string) {
  return fetchJSON<{ orderId: string }>(`/orders?items=${encodeURIComponent(JSON.stringify(items))}`, token);
}
