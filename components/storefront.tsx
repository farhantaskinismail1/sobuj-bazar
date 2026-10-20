"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { Product, ProductCategory } from "@/data/products";
import { categories } from "@/data/products";
import { useProductStore } from "@/components/product-store";
import {
  calculateLineTotal,
  formatMoney,
  formatQuantity,
  getDefaultQuantity,
  getQuantityStep,
  isValidQuantity,
  normalizeQuantity,
} from "@/data/quantities";

type Cart = Record<string, number>;
type PaymentMethod = "bkash" | "nagad" | "rocket";
type CheckoutDetails = {
  name: string;
  phone: string;
  address: string;
  paymentMethod: PaymentMethod | "";
  senderPhone: string;
  transactionId: string;
};
type CheckoutTextField = Exclude<keyof CheckoutDetails, "paymentMethod">;
type CheckoutErrors = Partial<Record<keyof CheckoutDetails, string>>;
type CheckoutMessageType = "error" | "";
type SortOrder = "featured" | "price-asc" | "price-desc";
const CART_STORAGE_KEY = "sobuj-bazaar-cart-v2";
const LEGACY_CART_STORAGE_KEY = "sobuj-bazaar-cart-v1";
const READINESS_DIAGNOSTIC_BUILD = "sb-readiness-20261020-r2";
const PAYMENT_METHODS: { id: PaymentMethod; label: string }[] = [
  { id: "bkash", label: "bKash" },
  { id: "nagad", label: "Nagad" },
  { id: "rocket", label: "Rocket" },
];
const PAYMENT_NUMBERS: Record<PaymentMethod, string> = {
  bkash: process.env.NEXT_PUBLIC_BKASH_PAYMENT_NUMBER?.trim() || "01XXXXXXXXX",
  nagad: process.env.NEXT_PUBLIC_NAGAD_PAYMENT_NUMBER?.trim() || "01XXXXXXXXX",
  rocket: process.env.NEXT_PUBLIC_ROCKET_PAYMENT_NUMBER?.trim() || "01XXXXXXXXX",
};
const EMPTY_CHECKOUT_DETAILS: CheckoutDetails = {
  name: "",
  phone: "",
  address: "",
  paymentMethod: "",
  senderPhone: "",
  transactionId: "",
};

function formatPrice(value: number) {
  return formatMoney(value);
}

function readCart(value: string | null, products: Product[], legacy = false): Cart {
  if (!value) return {};
  const parsed: unknown = JSON.parse(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

  const cart: Cart = {};
  for (const [id, storedQuantity] of Object.entries(parsed)) {
    const product = products.find((item) => item.id === id);
    if (!product || typeof storedQuantity !== "number" || !Number.isInteger(storedQuantity) || storedQuantity <= 0) continue;
    const quantity = legacy && product.saleUnit === "kg" ? storedQuantity * 1000 : storedQuantity;
    cart[id] = normalizeQuantity(product, quantity);
  }
  return cart;
}

function Icon({
  name,
  size = 20,
}: {
  name: "leaf" | "search" | "cart" | "plus" | "minus" | "close" | "check" | "arrow";
  size?: number;
}) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
    focusable: false as const,
  };

  switch (name) {
    case "leaf":
      return <svg {...common}><path d="M20.5 3.5C11 3.3 5.4 5.3 4 10.5c-1 3.8 1.6 6.8 5 6.4 5.3-.6 8.6-5.7 11.5-13.4Z" /><path d="M3.5 21c2.9-6.1 7-9.1 12-11" /></svg>;
    case "search":
      return <svg {...common}><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 4.5 4.5" /></svg>;
    case "cart":
      return <svg {...common}><path d="M3 4h2l2.2 10.1a2 2 0 0 0 2 1.6h7.9a2 2 0 0 0 1.9-1.5L21 8H6" /><circle cx="9.5" cy="19.2" r="1.2" /><circle cx="17.3" cy="19.2" r="1.2" /></svg>;
    case "plus":
      return <svg {...common}><path d="M12 5v14M5 12h14" /></svg>;
    case "minus":
      return <svg {...common}><path d="M5 12h14" /></svg>;
    case "close":
      return <svg {...common}><path d="m6 6 12 12M18 6 6 18" /></svg>;
    case "check":
      return <svg {...common}><path d="m5 12.5 4.2 4.2L19 7" /></svg>;
    case "arrow":
      return <svg {...common}><path d="M5 12h14M13 6l6 6-6 6" /></svg>;
  }
}

function ProduceImage({ product, alt, priority = false }: { product?: Product; alt: string; priority?: boolean }) {
  return (
    <div className="produce-image">
      <span className="produce-image-fallback" aria-hidden="true">{product?.fallbackEmoji ?? "🥬"}</span>
      {product?.imageUrl && (
        <img
          src={product.imageUrl}
          alt={alt}
          loading={priority ? "eager" : "lazy"}
          fetchPriority={priority ? "high" : undefined}
          onError={(event) => { event.currentTarget.style.display = "none"; }}
        />
      )}
    </div>
  );
}

function QuantityControl({
  value,
  onDecrease,
  onIncrease,
  label,
  canDecrease = true,
  disabled = false,
}: {
  value: string;
  onDecrease: () => void;
  onIncrease: () => void;
  label: string;
  canDecrease?: boolean;
  disabled?: boolean;
}) {
  return (
    <div className="quantity-control" role="group" aria-label={`${label}: ${value}`}>
      <button type="button" onClick={onDecrease} aria-label={`${label} কমান`} disabled={disabled || !canDecrease}>
        <Icon name="minus" size={16} />
      </button>
      <output className="quantity-value" aria-live="polite">{value}</output>
      <button type="button" onClick={onIncrease} aria-label={`${label} বাড়ান`} disabled={disabled}>
        <Icon name="plus" size={16} />
      </button>
    </div>
  );
}

function ProductCard({
  product,
  quantity,
  onAdd,
  productsReady,
  cartReady,
}: {
  product: Product;
  quantity: number;
  onAdd: (quantity: number) => void;
  productsReady: boolean;
  cartReady: boolean;
}) {
  const [selectedQuantity, setSelectedQuantity] = useState(() => getDefaultQuantity(product));
  const [added, setAdded] = useState(false);
  const step = getQuantityStep(product);
  const canDecrease = isValidQuantity(product, selectedQuantity - step);

  useEffect(() => {
    setSelectedQuantity(getDefaultQuantity(product));
    setAdded(false);
  }, [product.id, product.saleUnit, product.minimumQuantity, product.quantityStep]);

  const previousSelectedQuantity = useRef(selectedQuantity);
  useEffect(() => {
    if (process.env.NODE_ENV === "development" && previousSelectedQuantity.current !== selectedQuantity) {
      console.debug("[sobuj interaction] quantity state committed", {
        previous: previousSelectedQuantity.current,
        current: selectedQuantity,
      });
    }
    previousSelectedQuantity.current = selectedQuantity;
  }, [selectedQuantity]);

  function changeSelectedQuantity(direction: -1 | 1) {
    if (!productsReady || !product.available) {
      if (process.env.NODE_ENV === "development") {
        console.debug("[sobuj interaction] quantity handler rejected", { productsReady, productAvailable: product.available });
      }
      return;
    }
    const nextQuantity = selectedQuantity + direction * step;
    const valid = isValidQuantity(product, nextQuantity);
    if (process.env.NODE_ENV === "development") {
      console.debug("[sobuj interaction] quantity handler", { direction, current: selectedQuantity, next: nextQuantity, valid });
    }
    if (valid) setSelectedQuantity(nextQuantity);
    setAdded(false);
  }

  return (
    <article className="product-card">
      <div className="product-card-image-wrap">
        <ProduceImage product={product} alt={product.name} />
        {product.popular && <span className="product-tag">জনপ্রিয়</span>}
        <span className={`product-stock-label ${product.available ? "in-stock" : "out-of-stock"}`}>
          <span aria-hidden="true" />{product.available ? "মজুত আছে" : "এখন নেই"}
        </span>
      </div>
      <div className="product-card-body">
        <div className="product-heading-row"><h3>{product.name}</h3></div>
        <p className="product-description">{product.description}</p>
        <div className="product-pricing">
          <p className="product-price"><strong>৳{formatPrice(product.price)}</strong><span> / {product.saleUnit === "kg" ? "কেজি" : product.unit}</span></p>
          <p className="product-selected-total"><span>এই পরিমাণে</span><strong>৳{formatPrice(calculateLineTotal(product, selectedQuantity))}</strong></p>
        </div>
        <div className="product-quantity-row">
          <span>পরিমাণ</span>
          <QuantityControl
            value={formatQuantity(product, selectedQuantity)}
            label={`${product.name} পরিমাণ`}
            canDecrease={canDecrease}
            disabled={!productsReady || !product.available}
            onDecrease={() => changeSelectedQuantity(-1)}
            onIncrease={() => changeSelectedQuantity(1)}
          />
        </div>
        {quantity > 0 && <p className="product-in-cart">ঝুড়িতে আছে: {formatQuantity(product, quantity)}</p>}
        <button
          className="add-button"
          type="button"
          onClick={() => {
            if (process.env.NODE_ENV === "development") {
              console.debug("[sobuj interaction] add handler", {
                productsReady,
                cartReady,
                productAvailable: product.available,
                quantity: selectedQuantity,
                quantityValid: isValidQuantity(product, selectedQuantity),
              });
            }
            if (!productsReady || !cartReady) return;
            onAdd(selectedQuantity);
            setAdded(true);
          }}
          disabled={!productsReady || !cartReady || !product.available}
          aria-label={`${product.name} ${formatQuantity(product, selectedQuantity)} ঝুড়িতে যোগ করুন`}
        >
          <Icon name="plus" size={17} />
          <span>ঝুড়িতে যোগ করুন</span>
        </button>
        {added && <p className="product-added-notice" role="status"><Icon name="check" size={14} /> ঝুড়িতে যোগ হয়েছে</p>}
      </div>
    </article>
  );
}

function Header({
  cartCount,
  onCartOpen,
  onSearchFocus,
}: {
  cartCount: number;
  onCartOpen: () => void;
  onSearchFocus: () => void;
}) {
  return (
    <>
      <div className="top-note">
        <div className="container top-note-inner">
          <span><Icon name="leaf" size={15} /> প্রতিদিনের বাজার, এখন আরও সহজ</span>
          <span className="top-note-right">সবজি বেছে নিন, নিজের মতো করে ঝুড়ি সাজান</span>
        </div>
      </div>
      <header className="site-header">
        <div className="container header-inner">
          <a className="brand" href="#home" aria-label="সবুজ বাজার হোম">
            <span className="brand-mark"><Icon name="leaf" size={24} /></span>
            <span className="brand-copy"><strong>সবুজ বাজার</strong><small>প্রতিদিনের সবজি</small></span>
          </a>
          <nav className="desktop-nav" aria-label="প্রধান নেভিগেশন">
            <a className="active" href="#home">হোম</a>
            <a href="#catalog">দোকান</a>
            <a href="#categories">ক্যাটাগরি</a>
          </nav>
          <div className="header-actions">
            <button className="header-search" type="button" onClick={onSearchFocus} aria-label="পণ্য খুঁজুন">
              <Icon name="search" size={20} /><span>খুঁজুন</span>
            </button>
            <button className="cart-trigger" type="button" onClick={onCartOpen} aria-label={`বাজারের ঝুড়ি, ${formatPrice(cartCount)}টি পণ্য`}>
              <Icon name="cart" size={20} />
              <span>ঝুড়ি</span>
              <span className="cart-count">{formatPrice(cartCount)}</span>
            </button>
          </div>
        </div>
        <nav className="mobile-nav" aria-label="মোবাইল নেভিগেশন">
          <a href="#home">হোম</a>
          <a href="#catalog">দোকান</a>
          <a href="#categories">ক্যাটাগরি</a>
          <button type="button" onClick={onSearchFocus}><Icon name="search" size={15} /> খুঁজুন</button>
        </nav>
      </header>
    </>
  );
}

function CartDrawer({
  open,
  products,
  cart,
  subtotal,
  onClose,
  onDecrease,
  onIncrease,
  onRemove,
  onBrowse,
  onOrderSuccessAcknowledge,
}: {
  open: boolean;
  products: Product[];
  cart: Cart;
  subtotal: number;
  onClose: () => void;
  onDecrease: (id: string) => void;
  onIncrease: (id: string) => void;
  onRemove: (id: string) => void;
  onBrowse: () => void;
  onOrderSuccessAcknowledge: () => void;
}) {
  const [showCheckoutForm, setShowCheckoutForm] = useState(false);
  const [checkoutDetails, setCheckoutDetails] = useState<CheckoutDetails>(EMPTY_CHECKOUT_DETAILS);
  const [checkoutErrors, setCheckoutErrors] = useState<CheckoutErrors>({});
  const [checkoutMessage, setCheckoutMessage] = useState("");
  const [checkoutMessageType, setCheckoutMessageType] = useState<CheckoutMessageType>("");
  const [isOrderSuccessOpen, setIsOrderSuccessOpen] = useState(false);
  const [paymentCopyMessage, setPaymentCopyMessage] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const savingRef = useRef(false);
  const orderSuccessButtonRef = useRef<HTMLButtonElement>(null);
  const cartProducts = products.filter((product) => (cart[product.id] ?? 0) > 0);
  const selectedPaymentMethod = PAYMENT_METHODS.find((method) => method.id === checkoutDetails.paymentMethod);
  const selectedPaymentNumber = checkoutDetails.paymentMethod ? PAYMENT_NUMBERS[checkoutDetails.paymentMethod] : "";
  const isSelectedPaymentNumberConfigured = /^(?:\+?88)?01[3-9]\d{8}$/.test(selectedPaymentNumber);

  useEffect(() => {
    if (!open) return;
    setShowCheckoutForm(false);
    setCheckoutDetails(EMPTY_CHECKOUT_DETAILS);
    setCheckoutErrors({});
    setCheckoutMessage("");
    setCheckoutMessageType("");
    setIsOrderSuccessOpen(false);
    setPaymentCopyMessage("");
  }, [open]);

  useEffect(() => {
    if (isOrderSuccessOpen) orderSuccessButtonRef.current?.focus();
  }, [isOrderSuccessOpen]);

  useEffect(() => {
    if (!open) return;
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isOrderSuccessOpen) onClose();
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [open, onClose, isOrderSuccessOpen]);

  function updateCheckoutField(field: CheckoutTextField, value: string) {
    setCheckoutDetails((current) => ({ ...current, [field]: value }));
    setCheckoutErrors((current) => ({ ...current, [field]: undefined }));
    setCheckoutMessage("");
    setCheckoutMessageType("");
  }

  function selectPaymentMethod(paymentMethod: PaymentMethod) {
    setCheckoutDetails((current) => ({ ...current, paymentMethod }));
    setCheckoutErrors((current) => ({ ...current, paymentMethod: undefined }));
    setCheckoutMessage("");
    setCheckoutMessageType("");
    setPaymentCopyMessage("");
  }

  async function copyPaymentNumber() {
    if (!checkoutDetails.paymentMethod) return;
    const paymentNumber = PAYMENT_NUMBERS[checkoutDetails.paymentMethod];
    if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(paymentNumber)) return;
    try {
      await navigator.clipboard.writeText(paymentNumber);
      setPaymentCopyMessage("পেমেন্ট নম্বর কপি হয়েছে।");
    } catch {
      setPaymentCopyMessage("নম্বর কপি করা যায়নি। অনুগ্রহ করে হাতে লিখুন।");
    }
  }

  async function confirmCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (savingRef.current || isOrderSuccessOpen) return;
    const phone = checkoutDetails.phone.replace(/[\s()-]/g, "");
    const errors: CheckoutErrors = {};

    if (!checkoutDetails.name.trim()) errors.name = "আপনার নাম লিখুন।";
    if (!phone) errors.phone = "আপনার ফোন নম্বর লিখুন।";
    else if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(phone)) errors.phone = "সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।";
    if (!checkoutDetails.address.trim()) errors.address = "সম্পূর্ণ ডেলিভারি ঠিকানা লিখুন।";
    if (!checkoutDetails.paymentMethod) errors.paymentMethod = "একটি পেমেন্ট মাধ্যম বেছে নিন।";
    if (!checkoutDetails.senderPhone.trim()) errors.senderPhone = "যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি লিখুন।";
    else if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(checkoutDetails.senderPhone.replace(/[\s()-]/g, ""))) errors.senderPhone = "সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।";
    if (!checkoutDetails.transactionId.trim()) errors.transactionId = "লেনদেনের TrxID লিখুন।";
    else if (checkoutDetails.transactionId.trim().length > 100) errors.transactionId = "TrxID সর্বোচ্চ ১০০ অক্ষরের হতে পারে।";

    setCheckoutErrors(errors);
    setCheckoutMessage("");
    setCheckoutMessageType("");
    if (Object.keys(errors).length > 0) return;

    savingRef.current = true;
    setIsSaving(true);
    try {
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            name: checkoutDetails.name.trim(),
            phone: checkoutDetails.phone.trim(),
            address: checkoutDetails.address.trim(),
          },
          paymentMethod: checkoutDetails.paymentMethod,
          senderPhone: checkoutDetails.senderPhone.trim(),
          transactionId: checkoutDetails.transactionId.trim(),
          items: cartProducts.map((product) => ({
            name: product.name,
            quantity: cart[product.id] ?? 0,
            quantityLabel: formatQuantity(product, cart[product.id] ?? 0),
            saleUnit: product.saleUnit,
            unitLabel: product.saleUnit === "kg" ? "কেজি" : product.unit,
            unitPrice: product.price,
          })),
        }),
      });
      const result = await response.json().catch(() => ({})) as { message?: string };
      if (!response.ok) {
        setCheckoutMessage(result.message || "অর্ডার সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
        setCheckoutMessageType("error");
        return;
      }
      setCheckoutMessage("");
      setCheckoutMessageType("");
      setIsOrderSuccessOpen(true);
    } catch {
      setCheckoutMessage("নেটওয়ার্ক সমস্যার কারণে অর্ডার সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।");
      setCheckoutMessageType("error");
    } finally {
      savingRef.current = false;
      setIsSaving(false);
    }
  }

  return (
    <div className={`cart-layer ${open ? "is-open" : ""}`} aria-hidden={!open}>
      <button className="cart-scrim" type="button" tabIndex={open ? 0 : -1} aria-label="বাজারের ঝুড়ি বন্ধ করুন" onClick={onClose} />
      <aside className="cart-drawer" role="dialog" aria-modal={open && !isOrderSuccessOpen || undefined} aria-labelledby="cart-title" aria-hidden={!open || isOrderSuccessOpen} inert={!open || isOrderSuccessOpen}>
        <div className="cart-drawer-header">
          <div><span className="eyebrow">{showCheckoutForm ? "অর্ডারের তথ্য" : "আপনার কেনাকাটা"}</span><h2 id="cart-title">{showCheckoutForm ? "অর্ডার নিশ্চিত করুন" : "বাজারের ঝুড়ি"}</h2></div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="বাজারের ঝুড়ি বন্ধ করুন"><Icon name="close" /></button>
        </div>
        {cartProducts.length === 0 ? (
          <div className="cart-empty">
            <span className="empty-basket" aria-hidden="true">🧺</span>
            <h3>ঝুড়ি এখনো খালি</h3>
            <p>পছন্দের সবজি বেছে নিয়ে আপনার বাজার শুরু করুন।</p>
            <button type="button" className="button-primary" onClick={onBrowse}>সবজি দেখুন <Icon name="arrow" size={17} /></button>
          </div>
        ) : showCheckoutForm ? (
          <div className="checkout-view">
            <button className="checkout-back" type="button" onClick={() => { setShowCheckoutForm(false); setCheckoutErrors({}); setCheckoutMessage(""); setCheckoutMessageType(""); }}>
              <Icon name="arrow" size={16} /> ঝুড়িতে ফিরে যান
            </button>
            <section className="checkout-section" aria-labelledby="checkout-summary-title">
              <h3 id="checkout-summary-title">আপনার বাজার</h3>
              <ul className="checkout-order-list">
                {cartProducts.map((product) => {
                  const quantity = cart[product.id] ?? 0;
                  const unit = product.saleUnit === "kg" ? "কেজি" : product.unit;
                  return (
                    <li className="checkout-order-row" key={product.id}>
                      <div>
                        <strong>{product.name}</strong>
                        <span>{formatQuantity(product, quantity)} · ৳{formatPrice(product.price)} / {unit}</span>
                      </div>
                      <strong>৳{formatPrice(calculateLineTotal(product, quantity))}</strong>
                    </li>
                  );
                })}
              </ul>
              <div className="checkout-amounts">
                <div className="checkout-amount-row"><span>অর্ডার সাবটোটাল</span><strong>৳{formatPrice(subtotal)}</strong></div>
                <div className="checkout-amount-row"><span>অগ্রিম (৫০%)</span><strong>৳{formatPrice(subtotal / 2)}</strong></div>
                <div className="checkout-amount-row"><span>বাকি (৫০%)</span><strong>৳{formatPrice(subtotal - subtotal / 2)}</strong></div>
              </div>
            </section>

            <form className="checkout-form" noValidate onSubmit={confirmCheckout} aria-busy={isSaving}>
              <label className="checkout-field" htmlFor="checkout-name">
                আপনার নাম
                <input
                  id="checkout-name"
                  name="name"
                  type="text"
                  required
                  autoComplete="name"
                  value={checkoutDetails.name}
                  onChange={(event) => updateCheckoutField("name", event.target.value)}
                  disabled={isSaving}
                  aria-invalid={Boolean(checkoutErrors.name)}
                  aria-describedby={checkoutErrors.name ? "checkout-name-error" : undefined}
                />
                {checkoutErrors.name && <span className="checkout-error" id="checkout-name-error">{checkoutErrors.name}</span>}
              </label>
              <label className="checkout-field" htmlFor="checkout-phone">
                ফোন নম্বর
                <input
                  id="checkout-phone"
                  name="tel"
                  type="tel"
                  required
                  inputMode="tel"
                  autoComplete="tel"
                  placeholder="01XXXXXXXXX"
                  value={checkoutDetails.phone}
                  onChange={(event) => updateCheckoutField("phone", event.target.value)}
                  disabled={isSaving}
                  aria-invalid={Boolean(checkoutErrors.phone)}
                  aria-describedby={checkoutErrors.phone ? "checkout-phone-error" : undefined}
                />
                {checkoutErrors.phone && <span className="checkout-error" id="checkout-phone-error">{checkoutErrors.phone}</span>}
              </label>
              <label className="checkout-field" htmlFor="checkout-address">
                সম্পূর্ণ ডেলিভারি ঠিকানা
                <textarea
                  id="checkout-address"
                  name="address"
                  required
                  autoComplete="street-address"
                  rows={3}
                  value={checkoutDetails.address}
                  onChange={(event) => updateCheckoutField("address", event.target.value)}
                  disabled={isSaving}
                  aria-invalid={Boolean(checkoutErrors.address)}
                  aria-describedby={checkoutErrors.address ? "checkout-address-error" : undefined}
                />
                {checkoutErrors.address && <span className="checkout-error" id="checkout-address-error">{checkoutErrors.address}</span>}
              </label>
              <fieldset className="checkout-field checkout-payment-field">
                <legend>পেমেন্ট মাধ্যম</legend>
                <div className="checkout-payment-options" aria-describedby={checkoutErrors.paymentMethod ? "checkout-method-error" : undefined}>
                  {PAYMENT_METHODS.map((method) => (
                    <button
                      className={`checkout-payment-option ${checkoutDetails.paymentMethod === method.id ? "is-selected" : ""}`}
                      type="button"
                      key={method.id}
                      aria-pressed={checkoutDetails.paymentMethod === method.id}
                      onClick={() => selectPaymentMethod(method.id)}
                      disabled={isSaving}
                    >
                      {method.label}
                    </button>
                  ))}
                </div>
                {checkoutErrors.paymentMethod && <span className="checkout-error" id="checkout-method-error">{checkoutErrors.paymentMethod}</span>}
                {selectedPaymentMethod && (
                  <div className="checkout-payment-details">
                    <span>{selectedPaymentMethod.label} নম্বর</span>
                    <div className="checkout-payment-number-row">
                      <strong dir="ltr">{selectedPaymentNumber}</strong>
                      <button
                        className="checkout-copy-button"
                        type="button"
                        onClick={() => void copyPaymentNumber()}
                        disabled={!isSelectedPaymentNumberConfigured || isSaving}
                        aria-label={`${selectedPaymentMethod.label} নম্বর কপি করুন`}
                      >
                        কপি
                      </button>
                    </div>
                    {!isSelectedPaymentNumberConfigured && <span className="checkout-payment-placeholder">বাস্তব নম্বর কনফিগার হলে এখানে দেখাবে।</span>}
                    {paymentCopyMessage && <span className="checkout-payment-copy-message" role="status">{paymentCopyMessage}</span>}
                  </div>
                )}
                <p className="checkout-payment-safety">PIN বা OTP দেবেন না। TrxID জমা দিলেই পেমেন্ট যাচাই সম্পন্ন হয় না।</p>
              </fieldset>
              <label className="checkout-field" htmlFor="checkout-sender-phone">
                টাকা পাঠানো মোবাইল নম্বর
                <input
                  id="checkout-sender-phone"
                  name="senderPhone"
                  type="tel"
                  required
                  inputMode="tel"
                  autoComplete="tel-national"
                  placeholder="01XXXXXXXXX"
                  value={checkoutDetails.senderPhone}
                  onChange={(event) => updateCheckoutField("senderPhone", event.target.value)}
                  disabled={isSaving}
                  aria-invalid={Boolean(checkoutErrors.senderPhone)}
                  aria-describedby={checkoutErrors.senderPhone ? "checkout-sender-phone-error" : undefined}
                />
                {checkoutErrors.senderPhone && <span className="checkout-error" id="checkout-sender-phone-error">{checkoutErrors.senderPhone}</span>}
              </label>
              <label className="checkout-field" htmlFor="checkout-transaction-id">
                Transaction ID (TrxID)
                <input
                  id="checkout-transaction-id"
                  name="transactionId"
                  type="text"
                  required
                  autoComplete="off"
                  maxLength={100}
                  value={checkoutDetails.transactionId}
                  onChange={(event) => updateCheckoutField("transactionId", event.target.value)}
                  disabled={isSaving}
                  aria-invalid={Boolean(checkoutErrors.transactionId)}
                  aria-describedby={checkoutErrors.transactionId ? "checkout-transaction-id-error" : undefined}
                />
                {checkoutErrors.transactionId && <span className="checkout-error" id="checkout-transaction-id-error">{checkoutErrors.transactionId}</span>}
              </label>
              <button className="button-primary checkout-confirm-button" type="submit" disabled={isSaving || isOrderSuccessOpen}>
                {isSaving ? "সংরক্ষণ হচ্ছে…" : "অর্ডার নিশ্চিত করুন"}
              </button>
              {checkoutMessage && <div className={`checkout-note checkout-note-${checkoutMessageType}`} role={checkoutMessageType === "error" ? "alert" : "status"}>{checkoutMessage}</div>}
            </form>
          </div>
        ) : (
          <>
            <div className="cart-items">
              {cartProducts.map((product) => {
                const quantity = cart[product.id] ?? 0;
                const step = getQuantityStep(product);
                return (
                  <div className="cart-item" key={product.id}>
                    <div className="cart-item-image"><ProduceImage product={product} alt="" /></div>
                    <div className="cart-item-info">
                      <div className="cart-item-top"><div><h3>{product.name}</h3><span>৳{formatPrice(product.price)} / {product.saleUnit === "kg" ? "কেজি" : product.unit}</span></div>
                        <button className="remove-button" type="button" onClick={() => onRemove(product.id)} aria-label={`${product.name} সরান`}>সরান</button>
                      </div>
                      <div className="cart-item-bottom">
                        <QuantityControl
                          value={formatQuantity(product, quantity)}
                          label={product.name}
                          canDecrease={isValidQuantity(product, quantity - step)}
                          onDecrease={() => onDecrease(product.id)}
                          onIncrease={() => onIncrease(product.id)}
                        />
                        <strong>৳{formatPrice(calculateLineTotal(product, quantity))}</strong>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="cart-summary">
              <div className="subtotal-row"><span>সাবটোটাল</span><strong>৳{formatPrice(subtotal)}</strong></div>
              <p>অর্ডার নিশ্চিত করার আগে ডেলিভারির তথ্য দিন।</p>
              <button type="button" className="button-primary checkout-button" onClick={() => { setShowCheckoutForm(true); setCheckoutErrors({}); setCheckoutMessage(""); setCheckoutMessageType(""); }}>
                চেকআউট <Icon name="arrow" size={17} />
              </button>
            </div>
          </>
        )}
      </aside>
      {isOrderSuccessOpen && (
        <div className="order-success-backdrop">
          <section
            className="order-success-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="order-success-title"
            aria-describedby="order-success-description"
          >
            <span className="order-success-icon" aria-hidden="true"><Icon name="check" size={34} /></span>
            <h2 id="order-success-title">শুভেচ্ছা! আপনার অর্ডারটি গ্রহণ করা হয়েছে। <span aria-hidden="true">🌿</span></h2>
            <p id="order-success-description">সবুজ বাজার থেকে কেনাকাটা করার জন্য ধন্যবাদ। আমাদের প্রতিনিধি খুব শিগগিরই আপনার সঙ্গে যোগাযোগ করবেন।</p>
            <button
              ref={orderSuccessButtonRef}
              className="button-primary order-success-button"
              type="button"
              onClick={() => {
                setIsOrderSuccessOpen(false);
                onOrderSuccessAcknowledge();
              }}
            >
              ঠিক আছে
            </button>
          </section>
        </div>
      )}
    </div>
  );
}

export function Storefront() {
  const { products, storageReady, storageStatus, storageErrorType } = useProductStore();
  const [activeCategory, setActiveCategory] = useState<ProductCategory | "all">("all");
  const [search, setSearch] = useState("");
  const [sortOrder, setSortOrder] = useState<SortOrder>("featured");
  const [availableOnly, setAvailableOnly] = useState(false);
  const [cart, setCart] = useState<Cart>({});
  const [cartReady, setCartReady] = useState(false);
  const [clientMounted, setClientMounted] = useState(false);
  const [clientBundleMarker, setClientBundleMarker] = useState("not executed");
  const [cartRestoreStatus, setCartRestoreStatus] = useState("pending");
  const [cartRestoreErrorType, setCartRestoreErrorType] = useState<string | null>(null);
  const [cartOpen, setCartOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const catalogRef = useRef<HTMLElement>(null);
  const cartLoadedRef = useRef(false);

  useEffect(() => {
    setClientMounted(true);
    setClientBundleMarker(READINESS_DIAGNOSTIC_BUILD);
    if (process.env.NODE_ENV === "development") {
      console.debug("[sobuj readiness] Storefront client effect ran", { build: READINESS_DIAGNOSTIC_BUILD });
    }
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;

    const selector = ".product-card .add-button, .product-card .quantity-control button";
    function logControlPointer(event: Event) {
      const pointerEvent = event as MouseEvent;
      const { clientX, clientY } = pointerEvent;
      const control = Array.from(document.querySelectorAll<HTMLButtonElement>(selector)).find((button) => {
        const rect = button.getBoundingClientRect();
        return clientX >= rect.left && clientX <= rect.right && clientY >= rect.top && clientY <= rect.bottom;
      });
      if (!control) return;

      const hit = document.elementFromPoint(clientX, clientY);
      const kind = control.classList.contains("add-button")
        ? "add"
        : control.parentElement?.lastElementChild === control ? "quantity-plus" : "quantity-minus";
      console.debug("[sobuj interaction] DOM pointer", {
        phase: event.type,
        control: kind,
        disabled: control.disabled,
        hitTag: hit?.tagName,
        hitClass: hit instanceof HTMLElement ? hit.className : "",
      });
    }

    document.addEventListener("pointerdown", logControlPointer, true);
    document.addEventListener("click", logControlPointer, true);
    return () => {
      document.removeEventListener("pointerdown", logControlPointer, true);
      document.removeEventListener("click", logControlPointer, true);
    };
  }, []);

  useEffect(() => {
    if (!storageReady || cartLoadedRef.current) return;
    cartLoadedRef.current = true;
    let cartResult = "empty";
    setCartRestoreStatus("reading");
    if (process.env.NODE_ENV === "development") {
      console.debug("[sobuj readiness] cart restore effect started");
    }
    try {
      const saved = window.localStorage.getItem(CART_STORAGE_KEY);
      const legacy = saved === null;
      const source = saved ?? window.localStorage.getItem(LEGACY_CART_STORAGE_KEY);
      setCart(readCart(source, products, legacy));
      cartResult = source === null ? "empty" : "restored";
    } catch (error) {
      cartResult = "invalid_or_storage_error";
      setCartRestoreErrorType(error instanceof Error ? error.name : typeof error);
      if (process.env.NODE_ENV === "development") {
        console.warn("[sobuj readiness] cart restore failed", {
          errorType: error instanceof Error ? error.name : typeof error,
        });
      }
      try {
        window.localStorage.removeItem(CART_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
      } catch {
        // Storage can be unavailable in restricted browser contexts.
      }
    } finally {
      setCartRestoreStatus(cartResult);
      setCartReady(true);
      if (process.env.NODE_ENV === "development") {
        console.debug("[sobuj readiness] cart restore effect completed", {
          cartReady: true,
          cartResult,
        });
      }
    }
  }, [products, storageReady]);

  useEffect(() => {
    if (!cartReady) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
      window.localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
    } catch {
      // The in-memory cart remains usable when browser storage is unavailable.
    }
    if (process.env.NODE_ENV === "development") {
      console.debug("[sobuj interaction] cart state committed", { itemCount: Object.keys(cart).length });
    }
  }, [cart, cartReady]);

  useEffect(() => {
    if (!cartReady) return;
    setCart((current) => {
      let changed = false;
      const next: Cart = {};
      for (const product of products) {
        const quantity = current[product.id];
        if (!quantity) continue;
        const normalized = normalizeQuantity(product, quantity);
        if (normalized !== quantity) changed = true;
        next[product.id] = normalized;
      }
      if (Object.keys(next).length !== Object.keys(current).length) changed = true;
      return changed ? next : current;
    });
  }, [products, cartReady]);

  const filteredProducts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    const matching = products.filter((product) => {
      const category = categories.find((item) => item.id === product.category);
      const matchesCategory = activeCategory === "all" || product.category === activeCategory;
      const matchesSearch = !query || [product.name, product.englishName, product.description, category?.name ?? "", category?.englishName ?? ""]
        .some((value) => value.toLocaleLowerCase().includes(query));
      return matchesCategory && matchesSearch && (!availableOnly || product.available);
    });

    if (sortOrder === "price-asc") return matching.sort((a, b) => a.price - b.price);
    if (sortOrder === "price-desc") return matching.sort((a, b) => b.price - a.price);
    return matching.sort((a, b) => Number(Boolean(b.popular)) - Number(Boolean(a.popular)));
  }, [activeCategory, availableOnly, products, search, sortOrder]);

  const cartCount = Object.values(cart).filter((quantity) => quantity > 0).length;
  const subtotal = products.reduce((total, product) => total + calculateLineTotal(product, cart[product.id] ?? 0), 0);
  const heroCarrot = products.find((product) => product.id === "carrot-local");
  const heroTomato = products.find((product) => product.id === "tomato-local");
  const heroEggplant = products.find((product) => product.id === "eggplant-purple");

  function addToCart(id: string, quantity: number) {
    const product = products.find((item) => item.id === id);
    if (!cartReady || !product?.available || !isValidQuantity(product, quantity)) return;
    setCart((current) => {
      const mergedQuantity = (current[id] ?? 0) + quantity;
      return isValidQuantity(product, mergedQuantity) ? { ...current, [id]: mergedQuantity } : current;
    });
  }

  function changeCartQuantity(id: string, direction: -1 | 1) {
    const product = products.find((item) => item.id === id);
    if (!product) return;
    const step = getQuantityStep(product);
    setCart((current) => {
      const nextQuantity = (current[id] ?? 0) + direction * step;
      if (!isValidQuantity(product, nextQuantity)) return current;
      return { ...current, [id]: nextQuantity };
    });
  }

  function removeFromCart(id: string) {
    setCart((current) => {
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  function acknowledgeOrderSuccess() {
    setCart({});
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, "{}");
      window.localStorage.removeItem(LEGACY_CART_STORAGE_KEY);
    } catch {
      // The in-memory cart is cleared before the page refresh.
    }
    setCartOpen(false);
    window.location.reload();
  }

  function focusSearch() {
    catalogRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    window.setTimeout(() => searchRef.current?.focus(), 300);
  }

  function selectCategory(category: ProductCategory | "all") {
    setActiveCategory(category);
    catalogRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <>
      <Header cartCount={cartCount} onCartOpen={() => setCartOpen(true)} onSearchFocus={focusSearch} />
      <main>
        <section className="hero-section" id="home">
          <div className="container hero-grid">
            <div className="hero-copy">
              <span className="hero-kicker"><span className="kicker-dot" /> প্রতিদিনের বাজার, নিজের মতো</span>
              <h1>রান্নার শুরু হোক<br /><em>টাটকা সবজিতে</em></h1>
              <p>পরিচিত সবজি, পরিষ্কার দাম আর সহজ কেনাকাটা—আপনার প্রতিদিনের বাজার এবার সাজান এক জায়গায়।</p>
              <div className="hero-actions">
                <a className="button-primary" href="#catalog">এখনই কিনুন <Icon name="arrow" size={17} /></a>
                <a className="button-text" href="#categories">ক্যাটাগরি দেখুন <span>↓</span></a>
              </div>
              <div className="hero-trust-row">
                <div><span className="trust-icon"><Icon name="check" size={15} /></span><span>সহজে সবজি বাছাই</span></div>
                <div><span className="trust-icon"><Icon name="check" size={15} /></span><span>দাম আগে থেকেই জানা</span></div>
              </div>
            </div>
            <div className="hero-visual" aria-label="তাজা সবজির ছবি">
              <div className="hero-visual-orbit orbit-one" />
              <div className="hero-visual-orbit orbit-two" />
              <div className="hero-photo hero-photo-large"><ProduceImage product={heroCarrot} alt="তাজা গাজর" priority /></div>
              <div className="hero-photo hero-photo-small hero-photo-top"><ProduceImage product={heroTomato} alt="পাকা টমেটো" /></div>
              <div className="hero-photo hero-photo-small hero-photo-bottom"><ProduceImage product={heroEggplant} alt="বেগুন" /></div>
              <div className="hero-stamp"><span>সবজির</span><strong>বাজার</strong><span className="stamp-leaf"><Icon name="leaf" size={16} /></span></div>
              <div className="hero-note"><span className="hero-note-emoji">🌿</span><span><strong>আজ কী রান্না?</strong><small>পছন্দের সবজি বেছে নিন</small></span></div>
            </div>
          </div>
          <div className="hero-bottom-line" />
        </section>

        <section className="category-section section-pad" id="categories">
          <div className="container">
            <div className="section-heading section-heading-row">
              <div><span className="eyebrow">বাজার ঘুরে দেখুন</span><h2>আপনার পছন্দের ক্যাটাগরি</h2></div>
              <button className="button-text category-all-link" type="button" onClick={() => selectCategory("all")}>সব পণ্য <Icon name="arrow" size={16} /></button>
            </div>
            <div className="category-strip">
              {categories.map((category) => {
                const imageProduct = products.find((product) => product.category === category.id);
                return (
                  <button
                    className={`category-card ${activeCategory === category.id ? "is-selected" : ""}`}
                    key={category.id}
                    type="button"
                    onClick={() => selectCategory(category.id)}
                    aria-pressed={activeCategory === category.id}
                  >
                    <span className="category-image">
                      <span className="category-emoji" aria-hidden="true">{category.emoji}</span>
                      {imageProduct?.imageUrl && <img src={imageProduct.imageUrl} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.display = "none"; }} />}
                    </span>
                    <span className="category-title">{category.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        <section className="catalog-section section-pad" id="catalog" ref={catalogRef}>
          <div className="container">
            <div className="section-heading catalog-heading">
              <div><span className="eyebrow">জনপ্রিয় সবজি</span><h2>সবজি পছন্দ করুন</h2><p>পরিচিত বাজারের পরিচিত সবজি—আপনার ঝুড়িতে যোগ করুন।</p></div>
              <button type="button" className="catalog-cart-link" onClick={() => setCartOpen(true)} aria-label={`বাজারের ঝুড়ি, ${formatPrice(cartCount)}টি পণ্য`}><Icon name="cart" size={18} /> ঝুড়ি <span>{formatPrice(cartCount)}</span></button>
            </div>
            {process.env.NODE_ENV === "development" && (
              <aside
                role="status"
                aria-live="polite"
                style={{ marginBottom: 16, padding: 12, border: "1px solid #d8b365", borderRadius: 10, background: "#fff9e9", color: "#513d12", font: "12px/1.5 monospace", overflowWrap: "anywhere" }}
              >
                <strong>Sobuj Bazaar readiness diagnostics</strong>
                <div>server markup build: {READINESS_DIAGNOSTIC_BUILD}</div>
                <div>client bundle marker: {clientBundleMarker}</div>
                <div>clientMounted: {String(clientMounted)}{!clientMounted ? " — React client effect has not run" : " — mounted"}</div>
                <div>productsReady/storageReady: {String(storageReady)} — {storageStatus}{storageErrorType ? ` (${storageErrorType})` : ""}</div>
                <div>cartReady: {String(cartReady)} — {cartRestoreStatus}{cartRestoreErrorType ? ` (${cartRestoreErrorType})` : ""}{!cartReady && !storageReady ? " — waiting for productsReady" : ""}</div>
                <div>In-stock quantity + disabled because: {!storageReady ? "productsReady=false" : "none (product availability is also checked)"}</div>
                <div>In-stock add disabled because: {!storageReady || !cartReady ? [!storageReady && "productsReady=false", !cartReady && "cartReady=false"].filter(Boolean).join(", ") : "none (product availability is also checked)"}</div>
              </aside>
            )}
            <div className="catalog-toolbar">
              <label className="search-field">
                <Icon name="search" size={19} />
                <input ref={searchRef} type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="সবজি খুঁজুন (বাংলা বা English)" aria-label="সবজি খুঁজুন" />
                {search && <button type="button" onClick={() => setSearch("")} aria-label="সার্চ মুছুন"><Icon name="close" size={16} /></button>}
              </label>
              <div className="toolbar-options">
                <label className="availability-filter"><input type="checkbox" checked={availableOnly} onChange={(event) => setAvailableOnly(event.target.checked)} /><span className="custom-checkbox"><Icon name="check" size={13} /></span> মজুত আছে</label>
                <label className="sort-select-label"><span>সাজান:</span>
                  <select value={sortOrder} onChange={(event) => setSortOrder(event.target.value as SortOrder)} aria-label="পণ্যের দাম অনুযায়ী সাজান">
                    <option value="featured">জনপ্রিয়</option>
                    <option value="price-asc">দাম: কম থেকে বেশি</option>
                    <option value="price-desc">দাম: বেশি থেকে কম</option>
                  </select>
                </label>
              </div>
            </div>
            <div className="active-filter-row" aria-live="polite">
              {activeCategory !== "all" && <button type="button" className="filter-chip" onClick={() => setActiveCategory("all")}>{categories.find((item) => item.id === activeCategory)?.name}<Icon name="close" size={13} /></button>}
              <span>{formatPrice(filteredProducts.length)}টি সবজি পাওয়া গেছে</span>
              {(search || availableOnly || activeCategory !== "all") && <button className="clear-filters" type="button" onClick={() => { setSearch(""); setAvailableOnly(false); setActiveCategory("all"); }}>ফিল্টার মুছুন</button>}
            </div>
            {filteredProducts.length > 0 ? (
              <div className="product-grid">
                {filteredProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    quantity={cart[product.id] ?? 0}
                    productsReady={storageReady}
                    cartReady={cartReady}
                    onAdd={(quantity) => addToCart(product.id, quantity)}
                  />
                ))}
              </div>
            ) : (
              <div className="empty-results">
                <span aria-hidden="true">🔎</span><h3>এই খোঁজে কোনো সবজি মেলেনি</h3>
                <p>অন্য নামে খুঁজে দেখুন অথবা ফিল্টার মুছে আবার চেষ্টা করুন।</p>
                <button className="button-outline" type="button" onClick={() => { setSearch(""); setAvailableOnly(false); setActiveCategory("all"); }}>সব সবজি দেখুন</button>
              </div>
            )}
          </div>
        </section>

        <section className="why-section section-pad">
          <div className="container">
            <div className="section-heading centered-heading"><span className="eyebrow">কেন সবুজ বাজার</span><h2>বাজারের অভিজ্ঞতা, আরও সহজ</h2><p>আপনার প্রতিদিনের বাজারের জন্য গুছানো একটি অনলাইন ঠিকানা।</p></div>
            <div className="benefits-grid">
              <article className="benefit-card"><span className="benefit-icon green-icon">✦</span><h3>সহজে বেছে নিন</h3><p>ক্যাটাগরি আর সার্চ ব্যবহার করে পছন্দের সবজি খুঁজে নিন।</p></article>
              <article className="benefit-card"><span className="benefit-icon cream-icon">৳</span><h3>দাম স্পষ্ট</h3><p>প্রতিটি পণ্যের দাম ও একক দেখে ঝুড়ি সাজান।</p></article>
              <article className="benefit-card"><span className="benefit-icon peach-icon">♡</span><h3>নিজের মতো পরিমাণ</h3><p>ঝুড়িতে পণ্যের পরিমাণ বাড়ান, কমান বা সরিয়ে দিন।</p></article>
            </div>
          </div>
        </section>

      </main>

      <footer className="site-footer">
        <div className="container footer-main">
          <div className="footer-brand-column">
            <a className="brand footer-brand" href="#home"><span className="brand-mark"><Icon name="leaf" size={23} /></span><span className="brand-copy"><strong>সবুজ বাজার</strong><small>প্রতিদিনের সবজি</small></span></a>
            <p>প্রতিদিনের সবজির বাজারকে আরও গুছিয়ে নিতেই আমাদের এই ছোট্ট উদ্যোগ।</p>
          </div>
          <div className="footer-links"><h3>দ্রুত লিংক</h3><a href="#catalog">সবজি দেখুন</a><a href="#categories">ক্যাটাগরি</a><a href="#how-it-works">কীভাবে কিনবেন</a></div>
          <div className="footer-contact"><h3>যোগাযোগ</h3><p>যোগাযোগের তথ্য পরবর্তী ধাপে যোগ করা হবে।</p><span>ব্যবসার ঠিকানা ও ফোন নম্বর এখনো নির্ধারিত নয়।</span></div>
        </div>
        <div className="container footer-bottom"><span>© ২০২৬ সবুজ বাজার</span><span>নমুনা পণ্য ও দাম প্রদর্শিত হচ্ছে</span></div>
      </footer>

      <CartDrawer
        open={cartOpen}
        products={products}
        cart={cart}
        subtotal={subtotal}
        onClose={() => setCartOpen(false)}
        onDecrease={(id) => changeCartQuantity(id, -1)}
        onIncrease={(id) => changeCartQuantity(id, 1)}
        onRemove={removeFromCart}
        onBrowse={() => { setCartOpen(false); catalogRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
        onOrderSuccessAcknowledge={acknowledgeOrderSuccess}
      />
    </>
  );
}
