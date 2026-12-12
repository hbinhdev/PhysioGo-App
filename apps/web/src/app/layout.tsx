import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "App Start-Up",
  description: "Full-stack Next.js + NestJS + React Native + PostgreSQL",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
