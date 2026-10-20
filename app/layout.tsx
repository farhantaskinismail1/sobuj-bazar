import type { Metadata } from "next";
import type { ReactNode } from "react";
import { ProductStoreProvider } from "@/components/product-store";
import "./globals.css";

export const metadata: Metadata = {
  title: "সবুজ বাজার | প্রতিদিনের সবজি",
  description: "সবজি বেছে নিন, দাম দেখুন, আর আপনার বাজারের ঝুড়ি সাজান।",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: ReactNode;
}>) {
  return (
    <html lang="bn">
      <body>
        <ProductStoreProvider>{children}</ProductStoreProvider>
      </body>
    </html>
  );
}
