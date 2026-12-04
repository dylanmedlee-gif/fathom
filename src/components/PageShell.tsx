import Link from "next/link";
import { brand } from "@/lib/brand";

export function PageShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main id="main" className="mx-auto w-full max-w-3xl px-4 py-6 sm:py-10">
      <nav className="mb-6 flex items-center justify-between gap-3">
        <Link href="/" className="font-pixel text-sm text-cyan hover:underline">
          ← {brand().logo}
        </Link>
        <h1 className="font-pixel text-right text-sm sm:text-base">{title}</h1>
      </nav>
      {children}
    </main>
  );
}
