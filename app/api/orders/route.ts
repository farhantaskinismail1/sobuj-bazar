import { createSign } from "node:crypto";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

type OrderItem = {
  name: string;
  quantity: number;
  quantityLabel: string;
  saleUnit: "kg" | "piece";
  unitLabel: string;
  unitPrice: number;
  lineTotal: number;
};

const PAYMENT_METHODS = {
  bkash: "bKash",
  nagad: "Nagad",
  rocket: "Rocket",
} as const;
type PaymentMethod = keyof typeof PAYMENT_METHODS;
type GoogleFailureStage = "key_signing" | "oauth_transport" | "oauth_rejected" | "oauth_response" | "sheets_transport" | "sheets_rejected" | "unknown";
type SafeGoogleErrorDetail = {
  type?: string;
  reason?: string;
  domain?: string;
  fieldViolations?: string[];
};

class GoogleSheetsFailure extends Error {
  constructor(
    readonly stage: GoogleFailureStage,
    readonly status?: number,
    readonly providerCode?: string,
    readonly errorType?: string,
    readonly providerMessage?: string,
    readonly providerDetails?: SafeGoogleErrorDetail[],
  ) {
    super("Google Sheets request failed");
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function roundMoney(value: number) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function formatDhakaTimestamp(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Dhaka",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const part = (type: string) => parts.find((value) => value.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")} ${part("hour")}:${part("minute")}:${part("second")}`;
}

function safeErrorType(error: unknown) {
  const name = error instanceof Error ? error.name : "UnknownError";
  return /^[A-Za-z]+Error$/.test(name) ? name : "UnknownError";
}

async function getSafeGoogleErrorCode(response: Response) {
  try {
    const payload: unknown = await response.clone().json();
    const error = isRecord(payload) ? payload.error : undefined;
    const code = typeof error === "string" ? error : isRecord(error) && typeof error.status === "string" ? error.status : "";
    return /^[A-Za-z0-9_-]{1,60}$/.test(code) ? code : undefined;
  } catch {
    return undefined;
  }
}

function redactProviderMessage(message: string, sensitiveValues: unknown[]) {
  let sanitized = message.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 1000);
  const terms = [...new Set(sensitiveValues
    .filter((value) => typeof value === "string" || typeof value === "number")
    .map(String)
    .map((value) => value.replace(/[\u0000-\u001f\u007f]/g, " ").trim())
    .filter(Boolean))]
    .sort((left, right) => right.length - left.length);
  for (const term of terms) {
    const variants = new Set([term]);
    try {
      variants.add(encodeURIComponent(term));
    } catch {
      // Keep the plain term when a malformed surrogate cannot be URL-encoded.
    }
    for (const variant of variants) {
      const escaped = variant.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      sanitized = sanitized.replace(new RegExp(escaped, "giu"), "[redacted]");
    }
  }
  sanitized = sanitized.replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, "[redacted]");
  return sanitized.trim() || undefined;
}

function getSafeGoogleErrorDetails(error: unknown, sensitiveValues: unknown[]) {
  if (!isRecord(error)) return {};
  const code = typeof error.status === "string" ? error.status : "";
  const message = typeof error.message === "string" ? redactProviderMessage(error.message, sensitiveValues) : undefined;
  const rawDetails = Array.isArray(error.details) ? error.details : [];
  const details = rawDetails.flatMap((value): SafeGoogleErrorDetail[] => {
    if (!isRecord(value)) return [];
    const detail: SafeGoogleErrorDetail = {};
    const type = value["@type"];
    if (typeof type === "string" && /^type\.googleapis\.com\/[A-Za-z0-9._/-]{1,180}$/.test(type)) detail.type = type;
    if (typeof value.reason === "string" && /^[A-Z][A-Z0-9_]{0,79}$/.test(value.reason)) detail.reason = value.reason;
    if (typeof value.domain === "string" && /^[A-Za-z0-9.-]{1,120}$/.test(value.domain)) detail.domain = value.domain;
    if (Array.isArray(value.fieldViolations)) {
      detail.fieldViolations = value.fieldViolations.flatMap((violation) => {
        if (!isRecord(violation) || typeof violation.field !== "string") return [];
        return /^[A-Za-z0-9_.\[\]-]{1,120}$/.test(violation.field) ? [violation.field] : [];
      });
    }
    return Object.keys(detail).length ? [detail] : [];
  });
  return {
    providerCode: /^[A-Za-z0-9_-]{1,60}$/.test(code) ? code : undefined,
    providerMessage: message,
    providerDetails: details.length ? details : undefined,
  };
}

async function getSafeGoogleSheetsError(response: Response, sensitiveValues: unknown[]) {
  try {
    const payload: unknown = await response.clone().json();
    return getSafeGoogleErrorDetails(isRecord(payload) ? payload.error : undefined, sensitiveValues);
  } catch {
    return {};
  }
}

function createServiceAccountAssertion(email: string, privateKey: string) {
  const now = Math.floor(Date.now() / 1000);
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const unsigned = `${encode({ alg: "RS256", typ: "JWT" })}.${encode({
    iss: email,
    scope: "https://www.googleapis.com/auth/spreadsheets",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  })}`;
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  return `${unsigned}.${signer.sign(privateKey, "base64url")}`;
}

async function getAccessToken(email: string, privateKey: string) {
  let assertion: string;
  try {
    assertion = createServiceAccountAssertion(email, privateKey);
  } catch (error) {
    throw new GoogleSheetsFailure("key_signing", undefined, undefined, safeErrorType(error));
  }

  let response: Response;
  try {
    response = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      signal: AbortSignal.timeout(15000),
    });
  } catch (error) {
    throw new GoogleSheetsFailure("oauth_transport", undefined, undefined, safeErrorType(error));
  }
  if (!response.ok) {
    throw new GoogleSheetsFailure("oauth_rejected", response.status, await getSafeGoogleErrorCode(response));
  }

  let result: { access_token?: string };
  try {
    result = await response.json() as { access_token?: string };
  } catch (error) {
    throw new GoogleSheetsFailure("oauth_response", response.status, undefined, safeErrorType(error));
  }
  if (!result.access_token) throw new GoogleSheetsFailure("oauth_response", response.status, "missing_access_token");
  return result.access_token;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ message: "অর্ডারের তথ্য পড়া যায়নি। আবার চেষ্টা করুন।" }, { status: 400 });
  }

  if (!isRecord(body) || !isRecord(body.customer) || !Array.isArray(body.items) || body.items.length === 0) {
    return NextResponse.json({ message: "অর্ডারের তথ্য অসম্পূর্ণ।" }, { status: 400 });
  }

  const customer = body.customer;
  const name = typeof customer.name === "string" ? customer.name.trim() : "";
  const phoneInput = typeof customer.phone === "string" ? customer.phone.trim() : "";
  const phone = phoneInput.replace(/[\s()-]/g, "");
  const address = typeof customer.address === "string" ? customer.address.trim() : "";
  if (!name || name.length > 150 || !address || address.length > 1000) {
    return NextResponse.json({ message: "নাম ও সম্পূর্ণ ডেলিভারি ঠিকানা দিন।" }, { status: 400 });
  }
  if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(phone)) {
    return NextResponse.json({ message: "সঠিক বাংলাদেশি মোবাইল নম্বর লিখুন।" }, { status: 400 });
  }

  const paymentMethodInput = body.paymentMethod;
  if (typeof paymentMethodInput !== "string" || !Object.prototype.hasOwnProperty.call(PAYMENT_METHODS, paymentMethodInput)) {
    return NextResponse.json({ message: "একটি বৈধ পেমেন্ট মাধ্যম বেছে নিন।" }, { status: 400 });
  }
  const paymentMethod = PAYMENT_METHODS[paymentMethodInput as PaymentMethod];
  const senderPhoneInput = typeof body.senderPhone === "string" ? body.senderPhone.trim() : "";
  const senderPhone = senderPhoneInput.replace(/[\s()-]/g, "");
  if (!/^(?:\+?88)?01[3-9]\d{8}$/.test(senderPhone)) {
    return NextResponse.json({ message: "সঠিক টাকা পাঠানো মোবাইল নম্বর লিখুন।" }, { status: 400 });
  }
  const transactionId = typeof body.transactionId === "string" ? body.transactionId.trim() : "";
  if (!transactionId || transactionId.length > 100) {
    return NextResponse.json({ message: "সঠিক TrxID লিখুন (সর্বোচ্চ ১০০ অক্ষর)।" }, { status: 400 });
  }

  const items: OrderItem[] = [];
  for (const value of body.items) {
    if (!isRecord(value)) return NextResponse.json({ message: "পণ্যের তথ্য সঠিক নয়।" }, { status: 400 });
    const itemName = typeof value.name === "string" ? value.name.trim() : "";
    const quantityLabel = typeof value.quantityLabel === "string" ? value.quantityLabel.trim() : "";
    const unitLabel = typeof value.unitLabel === "string" ? value.unitLabel.trim() : "";
    const quantity = value.quantity;
    const unitPrice = value.unitPrice;
    const saleUnit = value.saleUnit;
    if (
      !itemName || itemName.length > 150 || !quantityLabel || quantityLabel.length > 50 ||
      !unitLabel || unitLabel.length > 30 || typeof quantity !== "number" || !Number.isInteger(quantity) || quantity <= 0 ||
      typeof unitPrice !== "number" || !Number.isFinite(unitPrice) || unitPrice <= 0 ||
      (saleUnit !== "kg" && saleUnit !== "piece")
    ) {
      return NextResponse.json({ message: "পণ্যের পরিমাণ বা দামের তথ্য সঠিক নয়।" }, { status: 400 });
    }
    const lineTotal = roundMoney(saleUnit === "kg" ? unitPrice * quantity / 1000 : unitPrice * quantity);
    items.push({ name: itemName, quantity, quantityLabel, saleUnit, unitLabel, unitPrice, lineTotal });
  }

  const spreadsheetId = process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim();
  const serviceAccountEmail = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim();
  const privateKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  if (!spreadsheetId || !serviceAccountEmail || !privateKey) {
    return NextResponse.json({
      message: "Google Sheets সংযোগ এখনো কনফিগার করা হয়নি।",
      code: "SHEETS_NOT_CONFIGURED",
    }, { status: 503 });
  }

  const subtotal = roundMoney(items.reduce((total, item) => total + item.lineTotal, 0));
  const advance = roundMoney(subtotal / 2);
  const remaining = roundMoney(subtotal - advance);
  const orderDate = formatDhakaTimestamp(new Date());

  try {
    const accessToken = await getAccessToken(serviceAccountEmail, privateKey);
    const range = encodeURIComponent("Orders!A:K");
    const endpoint = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}/values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`;
    let response: Response;
    try {
      response = await fetch(endpoint, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          majorDimension: "ROWS",
          values: [[
            orderDate,
            name,
            phone,
            address,
            JSON.stringify(items),
            subtotal,
            advance,
            remaining,
            paymentMethod,
            senderPhone,
            transactionId,
          ]],
        }),
        signal: AbortSignal.timeout(15000),
      });
    } catch (error) {
      throw new GoogleSheetsFailure("sheets_transport", undefined, undefined, safeErrorType(error));
    }
    if (!response.ok) {
      const providerError = await getSafeGoogleSheetsError(response, [
        spreadsheetId,
        serviceAccountEmail,
        privateKey,
        accessToken,
        orderDate,
        name,
        phone,
        address,
        ...items.flatMap((item) => [item.name, item.quantity, item.quantityLabel, item.unitLabel, item.unitPrice, item.lineTotal]),
        subtotal,
        advance,
        remaining,
        paymentMethod,
        senderPhone,
        transactionId,
      ]);
      throw new GoogleSheetsFailure(
        "sheets_rejected",
        response.status,
        providerError.providerCode,
        undefined,
        providerError.providerMessage,
        providerError.providerDetails,
      );
    }
    return NextResponse.json({ message: "আপনার অর্ডার Google Sheets-এ সংরক্ষণ হয়েছে।" });
  } catch (error) {
    const failure = error instanceof GoogleSheetsFailure
      ? error
      : new GoogleSheetsFailure("unknown", undefined, undefined, safeErrorType(error));
    console.error("[orders] Google Sheets append failed", {
      stage: failure.stage,
      status: failure.status,
      providerCode: failure.providerCode,
      providerMessage: failure.providerMessage,
      providerDetails: failure.providerDetails,
    });
    return NextResponse.json({ message: "অর্ডার Google Sheets-এ সংরক্ষণ করা যায়নি। পরে আবার চেষ্টা করুন।" }, { status: 502 });
  }
}
