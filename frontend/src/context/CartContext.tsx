"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Extra, Paquete } from "@/types/studio";

const CART_STORAGE_KEY = "jhophoto_cart";
const CART_EVENT = "jhophoto:cart-change";

export interface CartState {
  paquete: Paquete | null;
  esDomicilio: boolean;
  extras: Extra[];
}

const DEFAULT_CART: CartState = {
  paquete: null,
  esDomicilio: false,
  extras: [],
};

let cachedRawCart: string | null = null;
let cachedParsedCart: CartState = DEFAULT_CART;

function getCartSnapshot(): CartState {
  if (typeof window === "undefined") {
    return DEFAULT_CART;
  }
  const raw = window.localStorage.getItem(CART_STORAGE_KEY);
  if (raw === cachedRawCart) {
    return cachedParsedCart;
  }
  cachedRawCart = raw;
  if (!raw) {
    cachedParsedCart = DEFAULT_CART;
    return cachedParsedCart;
  }
  try {
    const parsed = JSON.parse(raw) as Partial<CartState>;
    cachedParsedCart = {
      paquete: parsed.paquete ?? null,
      esDomicilio: Boolean(parsed.esDomicilio),
      extras: Array.isArray(parsed.extras) ? parsed.extras : [],
    };
  } catch {
    cachedParsedCart = DEFAULT_CART;
  }
  return cachedParsedCart;
}

function getServerCartSnapshot(): CartState {
  return DEFAULT_CART;
}

function subscribeCart(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => {};
  }
  const handleStorage = (event: StorageEvent) => {
    if (event.key === CART_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", handleStorage);
  window.addEventListener(CART_EVENT, callback);
  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(CART_EVENT, callback);
  };
}

function writeCart(next: CartState): void {
  if (typeof window === "undefined") return;
  const serialized = JSON.stringify(next);
  cachedRawCart = serialized;
  cachedParsedCart = next;
  window.localStorage.setItem(CART_STORAGE_KEY, serialized);
  window.dispatchEvent(new Event(CART_EVENT));
}

interface CartContextValue {
  paquete: Paquete | null;
  esDomicilio: boolean;
  extras: Extra[];
  itemCount: number;
  subtotalPaqueteUsd: number;
  recargoDomicilioUsd: number;
  extrasTotalUsd: number;
  totalUsd: number;
  selectPaquete: (paquete: Paquete) => void;
  setDomicilio: (value: boolean) => void;
  toggleDomicilio: () => void;
  toggleExtra: (extra: Extra) => void;
  removeExtra: (extraId: number) => void;
  clearCart: () => void;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: ReactNode }) {
  const cart = useSyncExternalStore(
    subscribeCart,
    getCartSnapshot,
    getServerCartSnapshot,
  );

  const selectPaquete = useCallback(
    (paquete: Paquete) => {
      writeCart({
        ...cart,
        paquete,
      });
    },
    [cart],
  );

  const setDomicilio = useCallback(
    (value: boolean) => {
      writeCart({
        ...cart,
        esDomicilio: value,
      });
    },
    [cart],
  );

  const toggleDomicilio = useCallback(() => {
    writeCart({
      ...cart,
      esDomicilio: !cart.esDomicilio,
    });
  }, [cart]);

  const toggleExtra = useCallback(
    (extra: Extra) => {
      const exists = cart.extras.some((item) => item.id === extra.id);
      const nextExtras = exists
        ? cart.extras.filter((item) => item.id !== extra.id)
        : [...cart.extras, extra];
      writeCart({
        ...cart,
        extras: nextExtras,
      });
    },
    [cart],
  );

  const removeExtra = useCallback(
    (extraId: number) => {
      writeCart({
        ...cart,
        extras: cart.extras.filter((item) => item.id !== extraId),
      });
    },
    [cart],
  );

  const clearCart = useCallback(() => {
    writeCart(DEFAULT_CART);
  }, []);

  const totals = useMemo(() => {
    const subtotalPaqueteUsd = cart.paquete ? Number(cart.paquete.precio_usd) : 0;
    const pctDomicilio = cart.paquete ? Number(cart.paquete.porcentaje_domicilio) : 0;
    const recargoDomicilioUsd =
      cart.paquete && cart.esDomicilio && pctDomicilio > 0
        ? Number(((subtotalPaqueteUsd * pctDomicilio) / 100).toFixed(2))
        : 0;
    const extrasTotalUsd = Number(
      cart.extras.reduce((acc, item) => acc + Number(item.precio_usd), 0).toFixed(2),
    );
    const totalUsd = Number(
      (subtotalPaqueteUsd + recargoDomicilioUsd + extrasTotalUsd).toFixed(2),
    );

    return {
      subtotalPaqueteUsd,
      recargoDomicilioUsd,
      extrasTotalUsd,
      totalUsd,
      itemCount: (cart.paquete ? 1 : 0) + cart.extras.length,
    };
  }, [cart]);

  return (
    <CartContext.Provider
      value={{
        paquete: cart.paquete,
        esDomicilio: cart.esDomicilio,
        extras: cart.extras,
        ...totals,
        selectPaquete,
        setDomicilio,
        toggleDomicilio,
        toggleExtra,
        removeExtra,
        clearCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error("useCart debe usarse dentro de CartProvider.");
  }
  return ctx;
}
