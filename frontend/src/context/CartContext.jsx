import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";

import { CartContext } from "./cartContextObject";

const STORAGE_KEY = "ticketsystem_cart";

export function CartProvider({ children }) {
  const [items, setItems] = useState(() => {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  });

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  }, [items]);

  const itemCount = useMemo(() => items.reduce((total, item) => total + item.quantity, 0), [items]);
  const total = useMemo(() => items.reduce((sum, item) => sum + item.price * item.quantity, 0), [items]);

  function addItem(payload) {
    setItems((current) => {
      const existingIndex = current.findIndex(
        (item) => item.eventSlug === payload.eventSlug && item.ticketTypeId === payload.ticketTypeId,
      );

      if (existingIndex === -1) return [...current, payload];

      return current.map((item, index) =>
        index === existingIndex ? { ...item, quantity: item.quantity + payload.quantity } : item,
      );
    });

    toast.success("Ticket agregado al carrito");
  }

  function removeItem(ticketTypeId) {
    setItems((current) => current.filter((item) => item.ticketTypeId !== ticketTypeId));
  }

  function clearCart() {
    setItems([]);
  }

  return (
    <CartContext.Provider value={{ items, itemCount, total, addItem, removeItem, clearCart }}>
      {children}
    </CartContext.Provider>
  );
}
