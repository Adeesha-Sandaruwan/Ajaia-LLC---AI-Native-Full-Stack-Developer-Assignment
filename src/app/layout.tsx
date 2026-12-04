import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Paper — a quiet place to write",
  description: "Create and edit your documents in a calm, focused workspace.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
