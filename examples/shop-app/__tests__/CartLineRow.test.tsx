import { render } from "@testing-library/react-native";
import { CartLineRow } from "@/components/CartLineRow";

test("shows quantity and title", () => {
  const line = { qty: 2, product: { id: "1", title: "Mug", imageUrl: "", price: { amount: 500, currency: "USD" as const } } };
  const screen = render(<CartLineRow line={line} onRemove={() => {}} />);
  expect(screen.getByText("2 x Mug")).toBeTruthy();
});
