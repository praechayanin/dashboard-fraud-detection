import type { Metadata } from "next";
import { Sarabun } from "next/font/google";
import "./globals.css";

const sarabun = Sarabun({
  subsets: ["thai", "latin"],
  weight: ["300", "400", "500", "600", "700"],
  variable: "--font-sarabun",
});

export const metadata: Metadata = {
  title: "BAAC Fraud & Anomaly Operations Center",
  description:
    "Professional Banking Operations Dashboard สำหรับเฝ้าระวังและตรวจจับความผิดปกติธุรกรรม ธ.ก.ส.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={sarabun.variable}>
      <body className="antialiased">{children}</body>
    </html>
  );
}
