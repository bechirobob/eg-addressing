"use client";

// One poller for the whole console. It asks /api/live for events after the last one it has seen,
// plus the headline counts, and shares both with every component that wants to move with the
// register: the rail's pulse, the overview figures, the activity feed and the map pulses.
// It stops while the tab is hidden and catches up when it comes back.

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { withBase } from "@/lib/base-path";

export interface LiveEvent {
  id: number;
  at: string;
  subjectKind: string;
  subjectRef: string;
  fromState: string | null;
  toState: string;
  decisionType: string | null;
  actorKind: string;
  actorName: string | null;
  district: string | null;
  lng: number | null;
  lat: number | null;
  href: string | null;
}

export interface LiveCounts {
  register: number;
  addedToday: number;
  public: number;
  reserved: number;
  inProgress: number;
  receivedToday: number;
  received: number;
  visit: number;
  evidence: number;
  visitsToday: number;
  agentsOut: number;
}

export interface LiveState {
  heartbeat: string | null;
  serverNow: string | null;
  counts: LiveCounts | null;
  events: LiveEvent[];
  connected: boolean;
}

const POLL_MS = 4000;
const KEEP = 60;

const LiveContext = createContext<LiveState>({ heartbeat: null, serverNow: null, counts: null, events: [], connected: false });

export function LiveProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<LiveState>({ heartbeat: null, serverNow: null, counts: null, events: [], connected: false });
  const lastId = useRef(0);

  useEffect(() => {
    let timer: number | undefined;
    let controller: AbortController | null = null;
    let stopped = false;

    const poll = async () => {
      if (document.hidden) {
        timer = window.setTimeout(poll, POLL_MS);
        return;
      }
      controller = new AbortController();
      try {
        const res = await fetch(withBase(`/api/live?after=${lastId.current}`), { signal: controller.signal, cache: "no-store" });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { heartbeat: string | null; now: string; counts: LiveCounts; events: LiveEvent[] };
        if (body.events.length) lastId.current = Math.max(lastId.current, ...body.events.map((e) => e.id));
        setState((prev) => ({
          heartbeat: body.heartbeat,
          serverNow: body.now,
          counts: body.counts,
          events: body.events.length ? [...body.events.slice().reverse(), ...prev.events].slice(0, KEEP) : prev.events,
          connected: true,
        }));
      } catch {
        if (!stopped) setState((prev) => ({ ...prev, connected: false }));
      }
      if (!stopped) timer = window.setTimeout(poll, POLL_MS);
    };

    const onVisible = () => {
      if (!document.hidden) {
        window.clearTimeout(timer);
        poll();
      }
    };
    poll();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      controller?.abort();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return <LiveContext.Provider value={state}>{children}</LiveContext.Provider>;
}

export function useLive() {
  return useContext(LiveContext);
}

/** Seconds since the simulator last committed a tick, against the server's clock. */
export function heartbeatAge(state: LiveState): number | null {
  if (!state.heartbeat || !state.serverNow) return null;
  return Math.max(0, Math.round((new Date(state.serverNow).getTime() - new Date(state.heartbeat).getTime()) / 1000));
}
