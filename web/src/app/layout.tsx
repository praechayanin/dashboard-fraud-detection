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
  robots: {
    index: false,
    follow: false,
  },
};

const themeInitScript = `
(function() {
  try {
    var raw = localStorage.getItem('baac-fraud-ui-prefs');
    if (raw) {
      var p = JSON.parse(raw);
      if (p.theme === 'dark') document.documentElement.classList.add('dark');
      if (p.reduceMotion) document.documentElement.classList.add('reduce-motion');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th" className={sarabun.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="antialiased">{children}</body>
    </html>
  );
}
