import { Tabs } from "expo-router";
import { CartBadge } from "@/components/CartBadge";

export default function TabsLayout() {
  return (
    <Tabs>
      <Tabs.Screen name="index" options={{ title: "Shop" }} />
      <Tabs.Screen name="account" options={{ title: "Account", headerRight: () => <CartBadge /> }} />
    </Tabs>
  );
}
