import type { Metadata } from "next";
import Link from "next/link";
import { Gate, MeProvider, NavUser } from "@/components/MeProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Flashcards",
  description: "Flashcards with spoken or typed answers, mastery retesting and progress reports for parents and teachers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <MeProvider>
          <nav className="nav">
            <Link href="/" className="logo">
              Flash<span>cards</span>
            </Link>
            <div className="spacer" />
            <Link href="/" className="link">Home</Link>
            <NavUser />
          </nav>
          <Gate>{children}</Gate>
        </MeProvider>
      </body>
    </html>
  );
}
