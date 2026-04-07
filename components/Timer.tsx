"use client";

import { useEffect, useState } from "react";

function getSecondsUntilMidnight(): number {
  const now = new Date();
  const midnight = new Date(now);
  midnight.setHours(24, 0, 0, 0);
  return Math.floor((midnight.getTime() - now.getTime()) / 1000);
}

function formatTime(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

interface TimerProps {
  onDayChange?: () => void;
}

export default function Timer({ onDayChange }: TimerProps) {
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    setSeconds(getSecondsUntilMidnight());
    const interval = setInterval(() => {
      const s = getSecondsUntilMidnight();
      setSeconds(s);
      if (s === 0 && onDayChange) onDayChange();
    }, 1000);
    return () => clearInterval(interval);
  }, [onDayChange]);

  if (seconds === null) return <span style={{ opacity: 0 }}>00:00:00</span>;

  return (
    <span
      style={{
        fontVariantNumeric: "tabular-nums",
        color: seconds < 3600 ? "var(--accent)" : "var(--ink-soft)",
        transition: "color 2s ease",
      }}
    >
      {formatTime(seconds)}
    </span>
  );
}
