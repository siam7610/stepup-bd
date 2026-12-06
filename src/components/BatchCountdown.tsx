"use client";

import { useEffect, useState } from "react";

/** Days/hours until the expected arrival date (midnight Dhaka time). */
export function BatchCountdown({ expectedArrival }: { expectedArrival: string }) {
  const target = new Date(`${expectedArrival}T00:00:00+06:00`).getTime();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);
  if (now === null) return <span className="text-gray-400">—</span>;
  const ms = Math.max(0, target - now);
  const days = Math.floor(ms / 86_400_000);
  const hours = Math.floor((ms % 86_400_000) / 3_600_000);
  if (ms === 0) return <span className="font-semibold text-emerald-300">Arriving any day now</span>;
  return (
    <span className="font-display font-bold text-white">
      {days}d {hours}h <span className="font-sans text-sm font-normal text-gray-400">to arrival</span>
    </span>
  );
}
