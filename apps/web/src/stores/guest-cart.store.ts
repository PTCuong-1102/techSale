import { create } from "zustand";
import { persist } from "zustand/middleware";

export interface GuestCartItem {
  variant_id: string;
  quantity: number;
}

interface GuestCartState {
  items: GuestCartItem[];
  addItem: (variantId: string, quantity: number, maxStock?: number) => void;
  updateQuantity: (variantId: string, quantity: number) => void;
  removeItem: (variantId: string) => void;
  clear: () => void;
}

export const useGuestCartStore = create<GuestCartState>()(
  persist(
    (set) => ({
      items: [],
      addItem: (variantId, quantity, maxStock) =>
        set((state) => {
          const existing = state.items.find((i) => i.variant_id === variantId);
          const nextQty = (existing?.quantity || 0) + quantity;
          const clamped =
            typeof maxStock === "number" ? Math.min(nextQty, maxStock) : nextQty;
          if (clamped <= 0) return state;
          if (existing) {
            return {
              items: state.items.map((i) =>
                i.variant_id === variantId ? { ...i, quantity: clamped } : i
              ),
            };
          }
          return { items: [...state.items, { variant_id: variantId, quantity: clamped }] };
        }),
      updateQuantity: (variantId, quantity) =>
        set((state) => ({
          items:
            quantity <= 0
              ? state.items.filter((i) => i.variant_id !== variantId)
              : state.items.map((i) =>
                  i.variant_id === variantId ? { ...i, quantity } : i
                ),
        })),
      removeItem: (variantId) =>
        set((state) => ({
          items: state.items.filter((i) => i.variant_id !== variantId),
        })),
      clear: () => set({ items: [] }),
    }),
    {
      name: "guest_cart",
    }
  )
);
