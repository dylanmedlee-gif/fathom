"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

function fmt(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return [h, m, sec].map((n) => String(n).padStart(2, "0")).join(":");
}

/** Live countdown to the next daily board; refreshes the page when it flips. */
export function Countdown({ resetsAt }: { resetsAt: string }) {
  const router = useRouter();
  const [left, setLeft] = useState<number | null>(null);
  useEffect(() => {
    const target = new Date(resetsAt).getTime();
    let refreshed = false;
    const tick = () => {
      const ms = target - Date.now();
      setLeft(ms);
      if (ms <= 0 && !refreshed) {
        refreshed = true;
        setTimeout(() => router.refresh(), 1500);
      }
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [resetsAt, router]);
  return (
    <span className="font-pixel text-xs text-pearl" suppressHydrationWarning>
      {left === null ? "--:--:--" : fmt(left)}
    </span>
  );
}
