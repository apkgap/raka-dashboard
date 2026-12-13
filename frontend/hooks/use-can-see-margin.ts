"use client";

import { useAuthStore } from "@/stores/auth";

/**
 * Cost and profit are for the owner only: the API removes those fields from
 * every response for other roles, so a screen must not draw a column or a card
 * that would print a zero in their place.
 */
export function useCanSeeMargin(): boolean {
  return useAuthStore((state) => state.user?.role === "owner");
}