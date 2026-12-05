import type { ReactNode } from "react";

export const metadata = {
  title: "Health score service",
  description: "Score and model endpoints for the mobile app.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
