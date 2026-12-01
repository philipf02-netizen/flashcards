import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Flashcards",
  description: "Flashcards with spoken or typed answers, mastery retesting and progress reports for parents and teachers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <nav className="nav">
          <Link href="/" className="logo">
            Flash<span>cards</span>
          </Link>
          <div className="spacer" />
          <Link href="/" className="link">My sets</Link>
          <Link href="/sets/new" className="link">Create</Link>
          <Link href="/settings" className="link">Settings</Link>
        </nav>
        {children}
      </body>
    </html>
  );
}
