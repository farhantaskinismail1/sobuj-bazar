import type { Product } from "@/data/products";

const quantityFormatter = new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 });

export function getQuantityStep(product: Product) {
  return Math.max(1, Math.floor(product.quantityStep || 1));
}

export function getMinimumQuantity(product: Product) {
  return Math.max(1, Math.floor(product.minimumQuantity || 1));
}

export function getDefaultQuantity(product: Product) {
  const step = getQuantityStep(product);
  const minimum = getMinimumQuantity(product);
  const target = product.saleUnit === "kg" ? Math.max(500, minimum) : minimum;
  return minimum + Math.ceil((target - minimum) / step) * step;
}

export function isValidQuantity(product: Product, quantity: number) {
  const step = getQuantityStep(product);
  const minimum = getMinimumQuantity(product);
  return Number.isInteger(quantity) && quantity >= minimum && (quantity - minimum) % step === 0;
}

export function normalizeQuantity(product: Product, quantity: number) {
  if (!Number.isFinite(quantity) || quantity <= 0) return 0;
  const step = getQuantityStep(product);
  const minimum = getMinimumQuantity(product);
  if (quantity < minimum) return getDefaultQuantity(product);
  return minimum + Math.floor((quantity - minimum) / step) * step;
}

export function formatQuantity(product: Product, quantity: number) {
  if (product.saleUnit === "kg") {
    return quantity < 1000
      ? `${quantityFormatter.format(quantity)} গ্রাম`
      : `${quantityFormatter.format(quantity / 1000)} কেজি`;
  }

  return `${quantityFormatter.format(quantity)} ${product.unit || "পিস"}`;
}

export function calculateLineTotal(product: Product, quantity: number) {
  return product.saleUnit === "kg"
    ? product.price * quantity / 1000
    : product.price * quantity;
}

export function formatMoney(value: number) {
  return new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 2 }).format(value);
}
