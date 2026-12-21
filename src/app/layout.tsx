import type { Metadata } from "next";
import SmoothScroll from "@/components/SmoothScroll";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quake / Lab — Simulasi Gedung & Tuned Mass Damper",
  description:
    "Simulator interaktif dinamika gedung bertingkat, respons gempa, dan optimasi Tuned Mass Damper untuk FI-3103 Metode Komputasi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="id"
      className="h-full antialiased"
    >
      <body className="min-h-full flex flex-col">
        <SmoothScroll />
        {children}
      </body>
    </html>
  );
}
