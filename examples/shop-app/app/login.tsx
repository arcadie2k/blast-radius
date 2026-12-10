import { useState } from "react";
import { TextInput, View } from "react-native";
import { router } from "expo-router";
import { Button } from "@/components/ui/Button";
import { useAuth } from "@/hooks/useAuth";

export default function LoginScreen() {
  const [code, setCode] = useState("");
  const signIn = useAuth((s) => s.signIn);
  return (
    <View style={{ padding: 16, gap: 12 }}>
      <TextInput value={code} onChangeText={setCode} placeholder="One-time code" />
      <Button
        title="Continue"
        disabled={code.length < 4}
        onPress={async () => {
          await signIn(code);
          router.back();
        }}
      />
    </View>
  );
}
