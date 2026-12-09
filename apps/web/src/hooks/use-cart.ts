"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, extractApiError, type ApiSchemas } from "@/lib/api-client";
import { useAuth } from "@/hooks/use-auth";
import { useGuestCartStore } from "@/stores/guest-cart.store";
import { toast } from "sonner";

export type CartItemView = ApiSchemas["CartItemDto"];
export type CartView = ApiSchemas["CartDto"];

export function useCart() {
  const queryClient = useQueryClient();
  const { isAuthenticated } = useAuth();
  const guestItems = useGuestCartStore((s) => s.items);
  const addGuestItem = useGuestCartStore((s) => s.addItem);
  const updateGuestQty = useGuestCartStore((s) => s.updateQuantity);
  const removeGuestItem = useGuestCartStore((s) => s.removeItem);

  const dbCartQuery = useQuery<CartView>({
    queryKey: ["cart", "db"],
    enabled: isAuthenticated,
    queryFn: async () => {
      const { data, error } = await api.GET("/api/v1/cart");
      if (error || !data) {
        throw new Error(extractApiError(error).message);
      }
      return data.data;
    },
  });

  const guestCartQuery = useQuery<CartView>({
    queryKey: ["cart", "guest", guestItems],
    enabled: !isAuthenticated,
    queryFn: async () => {
      if (guestItems.length === 0) {
        return {
          items: [],
          subtotal: 0,
          total_items: 0,
          has_unavailable_items: false,
        };
      }
      const { data, error } = await api.POST(
        "/api/v1/products/variants/validate",
        {
          body: { variant_ids: guestItems.map((i) => i.variant_id) },
        }
      );
      if (error || !data) {
        throw new Error(extractApiError(error).message);
      }
      const validatedMap = new Map(data.data.map((v) => [v.variant_id, v]));
      const items: CartItemView[] = [];
      let subtotal = 0;
      let totalItems = 0;
      let hasUnavailable = false;

      for (const gi of guestItems) {
        const v = validatedMap.get(gi.variant_id);
        if (!v) {
          hasUnavailable = true;
          continue;
        }
        const available = v.is_available && gi.quantity <= v.stock_quantity;
        if (!available) hasUnavailable = true;
        const lineTotal = v.sale_price * gi.quantity;
        if (available) subtotal += lineTotal;
        totalItems += gi.quantity;

        items.push({
          variant_id: v.variant_id,
          product_id: v.product_id,
          product_name: v.product_name,
          slug: v.slug,
          thumbnail_url: v.thumbnail_url,
          sku: v.sku,
          color: v.color ?? null,
          configuration: v.configuration ?? null,
          original_price: v.original_price,
          sale_price: v.sale_price,
          quantity: gi.quantity,
          stock_quantity: v.stock_quantity,
          is_available: v.is_available,
          line_total: lineTotal,
        });
      }

      return {
        items,
        subtotal,
        total_items: totalItems,
        has_unavailable_items: hasUnavailable,
      };
    },
  });

  const addMutation = useMutation({
    mutationFn: async (input: {
      variant_id: string;
      quantity: number;
      maxStock?: number;
    }) => {
      if (!isAuthenticated) {
        addGuestItem(input.variant_id, input.quantity, input.maxStock);
        return;
      }
      const { error } = await api.POST("/api/v1/cart/items", {
        body: { variant_id: input.variant_id, quantity: input.quantity },
      });
      if (error) {
        throw new Error(extractApiError(error).message);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      toast.success("Đã thêm sản phẩm vào giỏ hàng");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (input: { variant_id: string; quantity: number }) => {
      if (!isAuthenticated) {
        updateGuestQty(input.variant_id, input.quantity);
        return;
      }
      const { error } = await api.PATCH("/api/v1/cart/items/{variant_id}", {
        params: { path: { variant_id: input.variant_id } },
        body: { quantity: input.quantity },
      });
      if (error) {
        throw new Error(extractApiError(error).message);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (variantId: string) => {
      if (!isAuthenticated) {
        removeGuestItem(variantId);
        return;
      }
      const { error } = await api.DELETE("/api/v1/cart/items/{variant_id}", {
        params: { path: { variant_id: variantId } },
      });
      if (error) {
        throw new Error(extractApiError(error).message);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["cart"] });
      toast.success("Đã xóa sản phẩm khỏi giỏ hàng");
    },
    onError: (err: Error) => {
      toast.error(err.message);
    },
  });

  const cart: CartView = isAuthenticated
    ? dbCartQuery.data ?? {
        items: [],
        subtotal: 0,
        total_items: 0,
        has_unavailable_items: false,
      }
    : guestCartQuery.data ?? {
        items: [],
        subtotal: 0,
        total_items: 0,
        has_unavailable_items: false,
      };

  return {
    cart,
    isLoading: isAuthenticated
      ? dbCartQuery.isLoading
      : guestCartQuery.isLoading,
    addItem: addMutation.mutateAsync,
    isAdding: addMutation.isPending,
    updateQuantity: updateMutation.mutateAsync,
    removeItem: removeMutation.mutateAsync,
  };
}
