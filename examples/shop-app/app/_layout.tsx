import { useEffect } from "react";
import { Stack } from "expo-router";
import { CartProvider } from "@/context/CartContext";
import { useAuth } from "@/hooks/useAuth";

export default function RootLayout() {
  const restore = useAuth((s) => s.restore);
  useEffect(() => {
    restore();
  }, [restore]);
  return (
    <CartProvider>
      <Stack />
    </CartProvider>
  );
}
