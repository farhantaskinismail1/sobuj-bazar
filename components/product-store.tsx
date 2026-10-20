"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import type { Dispatch, ReactNode, SetStateAction } from "react";
import { categories, products as sampleProducts } from "@/data/products";
import type { Product } from "@/data/products";

const PRODUCT_STORAGE_KEY = "sobuj-bazaar-products-v1";

type ProductStoreValue = {
  products: Product[];
  setProducts: Dispatch<SetStateAction<Product[]>>;
  storageReady: boolean;
  storageStatus: "pending" | "empty" | "stored" | "invalid" | "read_error";
  storageErrorType: string | null;
};

const ProductStoreContext = createContext<ProductStoreValue | null>(null);

function normalizeStoredProduct(value: unknown): Product | null {
  if (!value || typeof value !== "object") return null;

  const product = value as Record<string, unknown>;
  const hasBaseFields = (
    typeof product.id === "string" && product.id.trim().length > 0 &&
    typeof product.name === "string" &&
    typeof product.englishName === "string" &&
    categories.some((category) => category.id === product.category) &&
    typeof product.price === "number" && Number.isFinite(product.price) && product.price > 0 &&
    typeof product.unit === "string" &&
    typeof product.imageUrl === "string" &&
    typeof product.fallbackEmoji === "string" &&
    typeof product.description === "string" &&
    typeof product.available === "boolean" &&
    (product.popular === undefined || typeof product.popular === "boolean")
  );
  if (!hasBaseFields) return null;

  const saleUnit = product.saleUnit === "kg" || product.saleUnit === "piece"
    ? product.saleUnit
    : product.unit === "কেজি" ? "kg" : "piece";
  const defaultQuantity = saleUnit === "kg" ? 500 : 1;
  const minimumQuantity = typeof product.minimumQuantity === "number" && Number.isInteger(product.minimumQuantity) && product.minimumQuantity > 0
    ? product.minimumQuantity
    : defaultQuantity;
  let quantityStep = typeof product.quantityStep === "number" && Number.isInteger(product.quantityStep) && product.quantityStep > 0
    ? product.quantityStep
    : defaultQuantity;
  if (saleUnit === "kg" && minimumQuantity === 250 && quantityStep === 500) quantityStep = 250;

  return {
    ...(product as unknown as Product),
    saleUnit,
    minimumQuantity,
    quantityStep,
  };
}

function parseProducts(value: string | null): Product[] | null {
  if (value === null) return null;

  try {
    const parsed: unknown = JSON.parse(value);
    if (!Array.isArray(parsed)) return null;
    const normalized = parsed.map(normalizeStoredProduct);
    return normalized.every((product): product is Product => product !== null) ? normalized : null;
  } catch {
    return null;
  }
}

export function ProductStoreProvider({ children }: { children: ReactNode }) {
  const [products, setProducts] = useState<Product[]>(sampleProducts);
  const [storageReady, setStorageReady] = useState(false);
  const [storageStatus, setStorageStatus] = useState<ProductStoreValue["storageStatus"]>("pending");
  const [storageErrorType, setStorageErrorType] = useState<string | null>(null);

  useEffect(() => {
    let storageResult: "empty" | "stored" | "invalid" | "read_error" = "empty";
    if (process.env.NODE_ENV === "development") {
      console.debug("[sobuj readiness] ProductStore effect started");
    }
    try {
      const rawProducts = window.localStorage.getItem(PRODUCT_STORAGE_KEY);
      const storedProducts = parseProducts(rawProducts);
      if (storedProducts) {
        setProducts(storedProducts);
        storageResult = "stored";
      } else if (rawProducts !== null) {
        storageResult = "invalid";
      }
    } catch (error) {
      storageResult = "read_error";
      if (process.env.NODE_ENV === "development") {
        console.warn("[sobuj readiness] ProductStore read failed", {
          errorType: error instanceof Error ? error.name : typeof error,
        });
      }
      setStorageErrorType(error instanceof Error ? error.name : typeof error);
      // The in-memory sample catalog remains usable when browser storage is unavailable.
    } finally {
      setStorageStatus(storageResult);
      setStorageReady(true);
      if (process.env.NODE_ENV === "development") {
        console.debug("[sobuj readiness] ProductStore effect completed", {
          storageReady: true,
          storageResult,
        });
      }
    }
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    try {
      window.localStorage.setItem(PRODUCT_STORAGE_KEY, JSON.stringify(products));
    } catch {
      // The current tab still works when browser storage is unavailable.
    }
  }, [products, storageReady]);

  useEffect(() => {
    function syncProducts(event: StorageEvent) {
      if (event.key !== PRODUCT_STORAGE_KEY && event.key !== null) return;
      if (event.key === null) {
        setProducts(sampleProducts);
        return;
      }

      const storedProducts = parseProducts(event.newValue);
      if (storedProducts) setProducts(storedProducts);
    }

    window.addEventListener("storage", syncProducts);
    return () => window.removeEventListener("storage", syncProducts);
  }, []);

  const value = useMemo(
    () => ({ products, setProducts, storageReady, storageStatus, storageErrorType }),
    [products, storageReady, storageStatus, storageErrorType],
  );

  return <ProductStoreContext.Provider value={value}>{children}</ProductStoreContext.Provider>;
}

export function useProductStore() {
  const store = useContext(ProductStoreContext);
  if (!store) throw new Error("useProductStore must be used within ProductStoreProvider");
  return store;
}
