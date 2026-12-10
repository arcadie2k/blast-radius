import { Text, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/ui";
import { useAuth } from "@/hooks/useAuth";

export default function AccountScreen() {
  const { token, signOut } = useAuth();
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <Text>{token ? "Signed in" : "Guest"}</Text>
      {token ? <Button title="Sign out" onPress={signOut} /> : <Button title="Sign in" onPress={() => router.push("/login")} />}
    </View>
  );
}
