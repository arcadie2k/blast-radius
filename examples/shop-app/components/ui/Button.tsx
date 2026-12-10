import { Pressable, Text, StyleSheet } from "react-native";

export function Button({ title, onPress, disabled }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable style={[styles.btn, disabled && styles.disabled]} onPress={onPress} disabled={disabled}>
      <Text style={styles.label}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: { backgroundColor: "#111", padding: 14, borderRadius: 12, alignItems: "center" },
  disabled: { opacity: 0.4 },
  label: { color: "#fff", fontWeight: "600" },
});
