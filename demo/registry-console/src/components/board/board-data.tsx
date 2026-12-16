"use client";

// The overview board's slower figures (province pace, queues, their last 24 hours, the daily
// statistics and the service dials), refreshed every twenty seconds while the tab is visible. The live provider carries the fast ones.

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { DailyStats, GateKey, GaugeReading, ProvincePace } from "@/lib/data/board";
import type { QueueRow } from "@/lib/data/overview";
import { withBase } from "@/lib/base-path";

export interface BoardState {
  now: string;
  pace: ProvincePace[];
  strips: Record<GateKey, number[]>;
  queues: QueueRow[];
  stats: DailyStats;
  gauges: GaugeReading[];
}

const REFRESH_MS = 20_000;
const BoardContext = createContext<BoardState | null>(null);

export function BoardData({ initial, children }: { initial: BoardState; children: ReactNode }) {
  const [state, setState] = useState(initial);

  useEffect(() => {
    let timer: number | undefined;
    let stopped = false;
    const load = async () => {
      if (!document.hidden) {
        try {
          const res = await fetch(withBase("/api/board"), { cache: "no-store" });
          if (res.ok) {
            const next = (await res.json()) as BoardState;
            if (!stopped) setState(next);
          }
        } catch {
          // Keep the last good board; the live clock already shows when the feed is down.
        }
      }
      if (!stopped) timer = window.setTimeout(load, REFRESH_MS);
    };
    timer = window.setTimeout(load, REFRESH_MS);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, []);

  return <BoardContext.Provider value={state}>{children}</BoardContext.Provider>;
}

export function useBoard(): BoardState {
  const value = useContext(BoardContext);
  if (!value) throw new Error("useBoard needs <BoardData>");
  return value;
}
