"use client";

import Link from "next/link";
import { useState } from "react";
import type { FormEvent } from "react";
import { categories } from "@/data/products";
import type { Product, ProductCategory, ProductSaleUnit } from "@/data/products";
import { useProductStore } from "@/components/product-store";

type ProductDraft = {
  name: string;
  category: ProductCategory;
  price: string;
  unit: string;
  saleUnit: ProductSaleUnit;
  minimumQuantity: number;
  quantityStep: number;
  imageUrl: string;
  available: boolean;
};

const EMPTY_DRAFT: ProductDraft = {
  name: "",
  category: categories[0].id,
  price: "",
  unit: "কেজি",
  saleUnit: "kg",
  minimumQuantity: 500,
  quantityStep: 500,
  imageUrl: "",
  available: true,
};

function createProductId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `product-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function ProductThumbnail({ product }: { product: Product }) {
  return (
    <span className="admin-product-thumb">
      <span aria-hidden="true">{product.fallbackEmoji}</span>
      {product.imageUrl && (
        <img
          src={product.imageUrl}
          alt=""
          loading="lazy"
          onError={(event) => { event.currentTarget.style.display = "none"; }}
        />
      )}
    </span>
  );
}

export default function ProductManagementPage() {
  const { products, setProducts } = useProductStore();
  const [draft, setDraft] = useState<ProductDraft>(EMPTY_DRAFT);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  function updateDraft<Key extends keyof ProductDraft>(key: Key, value: ProductDraft[Key]) {
    setDraft((current) => ({ ...current, [key]: value }));
    setError("");
    setNotice("");
  }

  function resetForm() {
    setDraft(EMPTY_DRAFT);
    setEditingId(null);
    setError("");
    setNotice("");
  }

  function updateSaleUnit(choice: "kg" | "piece" | "bundle") {
    setDraft((current) => {
      const saleUnit: ProductSaleUnit = choice === "kg" ? "kg" : "piece";
      const unit = choice === "kg" ? "কেজি" : choice === "bundle" ? "আঁটি" : "পিস";
      if (saleUnit === current.saleUnit) return { ...current, unit };
      return {
        ...current,
        saleUnit,
        unit,
        minimumQuantity: saleUnit === "kg" ? 500 : 1,
        quantityStep: saleUnit === "kg" ? 500 : 1,
      };
    });
    setError("");
    setNotice("");
  }

  function updateWeightSetting(key: "minimumQuantity" | "quantityStep", value: number) {
    setDraft((current) => {
      if (key === "minimumQuantity") {
        return {
          ...current,
          minimumQuantity: value,
          quantityStep: value === 250 && current.quantityStep === 500 ? 250 : current.quantityStep,
        };
      }
      return {
        ...current,
        quantityStep: value,
        minimumQuantity: value === 500 && current.minimumQuantity === 250 ? 500 : current.minimumQuantity,
      };
    });
    setError("");
    setNotice("");
  }

  function setQuarterKiloEnabled(enabled: boolean) {
    setDraft((current) => ({
      ...current,
      minimumQuantity: enabled ? 250 : 500,
      quantityStep: enabled ? 250 : 500,
    }));
    setError("");
    setNotice("");
  }

  function editProduct(product: Product) {
    setDraft({
      name: product.name,
      category: product.category,
      price: String(product.price),
      unit: product.unit,
      saleUnit: product.saleUnit,
      minimumQuantity: product.minimumQuantity,
      quantityStep: product.quantityStep,
      imageUrl: product.imageUrl,
      available: product.available,
    });
    setEditingId(product.id);
    setError("");
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function saveProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = draft.name.trim();
    const priceText = draft.price.trim();
    const price = Number(priceText);

    if (!name) {
      setError("সবজির নাম লিখুন।");
      return;
    }

    if (!priceText || !Number.isFinite(price) || !Number.isInteger(price) || price <= 0) {
      setError("দাম ১ বা তার বেশি পূর্ণসংখ্যা লিখুন।");
      return;
    }

    const imageUrl = draft.imageUrl.trim();
    if (editingId) {
      setProducts((current) => current.map((product) => product.id === editingId
        ? {
            ...product,
            name,
            category: draft.category,
            price,
            unit: draft.unit,
            saleUnit: draft.saleUnit,
            minimumQuantity: draft.minimumQuantity,
            quantityStep: draft.quantityStep,
            imageUrl,
            available: draft.available,
          }
        : product));
      setNotice("পণ্যের তথ্য আপডেট হয়েছে।");
    } else {
      const category = categories.find((item) => item.id === draft.category) ?? categories[0];
      const newProduct: Product = {
        id: createProductId(),
        name,
        englishName: category.englishName,
        category: draft.category,
        price,
        unit: draft.unit,
        saleUnit: draft.saleUnit,
        minimumQuantity: draft.minimumQuantity,
        quantityStep: draft.quantityStep,
        imageUrl,
        fallbackEmoji: category.emoji,
        description: "প্রতিদিনের রান্নার জন্য তাজা সবজি।",
        available: draft.available,
      };
      setProducts((current) => [...current, newProduct]);
      setNotice("নতুন সবজি যোগ হয়েছে।");
    }

    setDraft(EMPTY_DRAFT);
    setEditingId(null);
    setError("");
  }

  function deleteProduct(product: Product) {
    if (!window.confirm(`“${product.name}” মুছে ফেলতে চান?`)) return;
    setProducts((current) => current.filter((item) => item.id !== product.id));
    if (editingId === product.id) {
      setDraft(EMPTY_DRAFT);
      setEditingId(null);
    }
    setError("");
    setNotice("পণ্যটি মুছে ফেলা হয়েছে।");
  }

  function toggleAvailability(id: string) {
    if (editingId === id) {
      setDraft((current) => ({ ...current, available: !current.available }));
    }
    setProducts((current) => current.map((product) => product.id === id
      ? { ...product, available: !product.available }
      : product));
  }

  return (
    <main className="admin-page">
      <header className="admin-topbar">
        <div className="admin-topbar-inner">
          <Link className="admin-brand" href="/">
            <span className="admin-brand-mark" aria-hidden="true">সবু</span>
            <span><strong>সবুজ বাজার</strong><small>পণ্য ব্যবস্থাপনা</small></span>
          </Link>
          <Link className="admin-back-link" href="/">দোকানে ফিরুন <span aria-hidden="true">↗</span></Link>
        </div>
      </header>

      <div className="admin-content">
        <div className="admin-page-heading">
          <div>
            <span className="admin-eyebrow">স্থানীয় প্রোটোটাইপ</span>
            <h1>সবজি ব্যবস্থাপনা</h1>
            <p>দোকানের পণ্যের নাম, দাম ও মজুতের তথ্য এখান থেকে বদলান।</p>
          </div>
          <span className="admin-product-count">{new Intl.NumberFormat("bn-BD").format(products.length)}টি পণ্য</span>
        </div>

        <section className="admin-form-card" aria-labelledby="product-form-title">
          <div className="admin-card-heading">
            <div>
              <span className="admin-eyebrow">পণ্যের তথ্য</span>
              <h2 id="product-form-title">{editingId ? "পণ্য সম্পাদনা করুন" : "নতুন সবজি যোগ করুন"}</h2>
            </div>
            {editingId && <button className="admin-cancel-link" type="button" onClick={resetForm}>সম্পাদনা বাতিল</button>}
          </div>

          <form className="admin-product-form" onSubmit={saveProduct} noValidate>
            <label className="admin-field admin-field-name">
              <span>সবজির বাংলা নাম <b>*</b></span>
              <input value={draft.name} onChange={(event) => updateDraft("name", event.target.value)} placeholder="যেমন: দেশি আলু" autoComplete="off" />
            </label>

            <label className="admin-field">
              <span>ক্যাটাগরি</span>
              <select value={draft.category} onChange={(event) => updateDraft("category", event.target.value as ProductCategory)}>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>

            <label className="admin-field">
              <span>দাম (টাকা)</span>
              <input type="number" inputMode="numeric" step="any" value={draft.price} onChange={(event) => updateDraft("price", event.target.value)} placeholder="যেমন: ৫০" />
            </label>

            <label className="admin-field">
              <span>বিক্রির একক</span>
              <select
                value={draft.saleUnit === "kg" ? "kg" : draft.unit === "আঁটি" ? "bundle" : "piece"}
                onChange={(event) => updateSaleUnit(event.target.value as "kg" | "piece" | "bundle")}
              >
                <option value="kg">কেজি ভিত্তিক</option>
                <option value="piece">পিস</option>
                <option value="bundle">আঁটি</option>
              </select>
            </label>

            {draft.saleUnit === "kg" && (
              <>
                <label className="admin-field">
                  <span>সর্বনিম্ন পরিমাণ</span>
                  <select value={draft.minimumQuantity} onChange={(event) => updateWeightSetting("minimumQuantity", Number(event.target.value))}>
                    <option value={250}>২৫০ গ্রাম</option>
                    <option value={500}>৫০০ গ্রাম</option>
                  </select>
                </label>

                <label className="admin-field">
                  <span>পরিমাণ বাড়ানোর ধাপ</span>
                  <select value={draft.quantityStep} onChange={(event) => updateWeightSetting("quantityStep", Number(event.target.value))}>
                    <option value={250}>২৫০ গ্রাম</option>
                    <option value={500}>৫০০ গ্রাম</option>
                  </select>
                </label>

                <label className="admin-availability-field admin-quarter-kilo-field">
                  <input
                    type="checkbox"
                    checked={draft.minimumQuantity === 250 && draft.quantityStep === 250}
                    onChange={(event) => setQuarterKiloEnabled(event.target.checked)}
                  />
                  <span className="admin-checkbox" aria-hidden="true">✓</span>
                  <span>২৫০ গ্রাম কেনা যাবে</span>
                </label>
              </>
            )}

            <label className="admin-field admin-field-image">
              <span>ছবির URL <small>(ঐচ্ছিক)</small></span>
              <input type="text" value={draft.imageUrl} onChange={(event) => updateDraft("imageUrl", event.target.value)} placeholder="https://example.com/vegetable.jpg" />
            </label>

            <label className="admin-availability-field">
              <input type="checkbox" checked={draft.available} onChange={(event) => updateDraft("available", event.target.checked)} />
              <span className="admin-checkbox" aria-hidden="true">✓</span>
              <span>এখন মজুত আছে</span>
            </label>

            <div className="admin-form-footer">
              <div className="admin-form-message" aria-live="polite">
                {error && <span className="admin-error" role="alert">{error}</span>}
                {!error && notice && <span className="admin-success" role="status">{notice}</span>}
              </div>
              <button type="submit" className="button-primary admin-submit-button">{editingId ? "তথ্য সংরক্ষণ করুন" : "সবজি যোগ করুন"}</button>
            </div>
          </form>
        </section>

        <section className="admin-list-section" aria-labelledby="product-list-title">
          <div className="admin-list-heading">
            <div><span className="admin-eyebrow">দোকানের তালিকা</span><h2 id="product-list-title">সব পণ্য</h2></div>
            <span>{new Intl.NumberFormat("bn-BD").format(products.length)}টি</span>
          </div>

          {products.length ? (
            <div className="admin-product-list">
              {products.map((product) => {
                const category = categories.find((item) => item.id === product.category);
                return (
                  <article className="admin-product-card" key={product.id}>
                    <ProductThumbnail product={product} />
                    <div className="admin-product-info">
                      <div className="admin-product-title-row">
                        <h3>{product.name}</h3>
                        <span className={`admin-status ${product.available ? "is-available" : "is-unavailable"}`}>
                          {product.available ? "মজুত আছে" : "মজুত নেই"}
                        </span>
                      </div>
                      <p>{category?.name ?? "অন্যান্য সবজি"} <span>·</span> {product.unit}</p>
                      <strong>৳{new Intl.NumberFormat("bn-BD", { maximumFractionDigits: 0 }).format(product.price)}</strong>
                    </div>
                    <div className="admin-product-actions">
                      <button type="button" className="admin-availability-toggle" aria-pressed={product.available} onClick={() => toggleAvailability(product.id)}>
                        {product.available ? "মজুত বন্ধ করুন" : "মজুত করুন"}
                      </button>
                      <button type="button" className="admin-edit-button" onClick={() => editProduct(product)}>সম্পাদনা</button>
                      <button type="button" className="admin-delete-button" onClick={() => deleteProduct(product)}>মুছুন</button>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="admin-empty-state">এখনো কোনো পণ্য যোগ করা হয়নি।</div>
          )}
        </section>

        <p className="admin-prototype-note">পণ্যের তথ্য এই ব্রাউজারের localStorage-এ থাকে। এটি নিরাপদ বা প্রকাশ্য admin ব্যবস্থা নয়।</p>
      </div>
    </main>
  );
}
