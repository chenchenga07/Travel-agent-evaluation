import type { Metadata } from "next";
import "./globals.css";

const title = "Little Explorers — Family Destination Discovery";
const description =
  "An explainable Mainland China family destination discovery MVP.";

export const metadata: Metadata = {
  metadataBase: new URL("https://wayfinder-family-travel.pages.dev"),
  title,
  description,
  openGraph: {
    title,
    description,
    type: "website",
    images: [
      {
        url: "/og-v2.png",
        width: 1659,
        height: 948,
        alt: "Little Explorers — Family travel, with evidence.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: ["/og-v2.png"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
