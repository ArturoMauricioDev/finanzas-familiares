"use client";

import { useEffect, useRef, useState } from "react";

import { getApiBaseUrl, refreshSession } from "@/lib/api";
import { getFamilyRealtimeUrl, parseFamilyRealtimeMessage, type FamilyRealtimeScope } from "@/lib/realtime";
import { getAccessToken } from "@/lib/session";

export type FamilyRealtimeStatus = "closed" | "connecting" | "open";

interface UseFamilyRealtimeOptions {
  enabled: boolean;
  onInvalidate: (scope: FamilyRealtimeScope) => void;
  onConnected?: () => void;
  onResume?: () => void;
  onForbidden?: () => void;
}

const AUTH_TIMEOUT_MS = 5000;
const HEARTBEAT_INTERVAL_MS = 25000;
const PONG_TIMEOUT_MS = 10000;
const MAX_RECONNECT_DELAY_MS = 30000;
const OPEN_READY_STATE = 1;

export function useFamilyRealtime({
  enabled,
  onInvalidate,
  onConnected,
  onResume,
  onForbidden,
}: UseFamilyRealtimeOptions): { status: FamilyRealtimeStatus; active: boolean } {
  const callbacksRef = useRef({ onInvalidate, onConnected, onResume, onForbidden });
  const enabledRef = useRef(enabled);

  useEffect(() => {
    callbacksRef.current = { onInvalidate, onConnected, onResume, onForbidden };
  }, [onInvalidate, onConnected, onResume, onForbidden]);

  useEffect(() => {
    enabledRef.current = enabled;
  }, [enabled]);

  const [active, setActive] = useState(() =>
    typeof document === "undefined" ? true : document.visibilityState !== "hidden",
  );
  const [status, setStatus] = useState<FamilyRealtimeStatus>("closed");

  useEffect(() => {
    if (typeof document === "undefined") return;
    const handleVisibility = () => {
      const nextActive = document.visibilityState !== "hidden";
      setActive(nextActive);
      if (nextActive && enabledRef.current) {
        callbacksRef.current.onResume?.();
      }
    };
    const handleFocus = () => {
      if (document.visibilityState !== "hidden" && enabledRef.current) {
        callbacksRef.current.onResume?.();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("focus", handleFocus);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("focus", handleFocus);
    };
  }, []);

  useEffect(() => {
    if (!enabled || !active) {
      setStatus("closed");
      return;
    }

    let disposed = false;
    let socket: WebSocket | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
    let pongTimer: ReturnType<typeof setTimeout> | null = null;
    let authTimer: ReturnType<typeof setTimeout> | null = null;
    let attempts = 0;
    let refreshAttempted = false;
    let ready = false;
    let generation = 0;

    const clearTimers = () => {
      if (reconnectTimer !== null) {
        clearTimeout(reconnectTimer);
        reconnectTimer = null;
      }
      if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
      if (pongTimer !== null) {
        clearTimeout(pongTimer);
        pongTimer = null;
      }
      if (authTimer !== null) {
        clearTimeout(authTimer);
        authTimer = null;
      }
    };

    const detachSocket = () => {
      const current = socket;
      socket = null;
      if (!current) return;
      current.onopen = null;
      current.onmessage = null;
      current.onclose = null;
      current.onerror = null;
      try {
        current.close(1000);
      } catch {
        // El socket ya estaba cerrado.
      }
    };

    const scheduleReconnect = () => {
      if (disposed) return;
      const delay =
        Math.min(MAX_RECONNECT_DELAY_MS, 1000 * 2 ** attempts) +
        Math.floor(Math.random() * 250);
      attempts += 1;
      setStatus("connecting");
      reconnectTimer = setTimeout(() => {
        reconnectTimer = null;
        connect();
      }, delay);
    };

    const handleClosed = async (code: number) => {
      clearTimers();
      ready = false;
      socket = null;
      if (disposed) return;
      if (code === 4403) {
        setStatus("closed");
        callbacksRef.current.onForbidden?.();
        return;
      }
      if (code === 4401) {
        if (refreshAttempted) {
          setStatus("closed");
          return;
        }
        refreshAttempted = true;
        setStatus("connecting");
        try {
          const refreshed = await refreshSession();
          if (disposed) return;
          if (refreshed) {
            attempts = 0;
            connect();
          } else {
            setStatus("closed");
          }
        } catch {
          if (!disposed) setStatus("closed");
        }
        return;
      }
      scheduleReconnect();
    };

    const startHeartbeat = () => {
      if (heartbeatTimer !== null) clearInterval(heartbeatTimer);
      heartbeatTimer = setInterval(() => {
        if (!socket || socket.readyState !== OPEN_READY_STATE) return;
        try {
          socket.send(JSON.stringify({ type: "ping" }));
        } catch {
          return;
        }
        if (pongTimer !== null) clearTimeout(pongTimer);
        pongTimer = setTimeout(() => {
          if (disposed) return;
          detachSocket();
          clearTimers();
          scheduleReconnect();
        }, PONG_TIMEOUT_MS);
      }, HEARTBEAT_INTERVAL_MS);
    };

    const connect = () => {
      if (disposed) return;
      let token: string | null = null;
      try {
        token = getAccessToken();
      } catch {
        token = null;
      }
      if (!token) {
        setStatus("closed");
        return;
      }

      let url: string;
      try {
        url = getFamilyRealtimeUrl(getApiBaseUrl());
      } catch {
        setStatus("closed");
        return;
      }

      detachSocket();
      clearTimers();
      const myGeneration = ++generation;
      setStatus("connecting");

      let current: WebSocket;
      try {
        current = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }
      socket = current;

      const isCurrent = () => !disposed && myGeneration === generation && socket === current;

      current.onopen = () => {
        if (!isCurrent()) return;
        try {
          current.send(JSON.stringify({ type: "auth", token }));
        } catch {
          detachSocket();
          scheduleReconnect();
          return;
        }
        authTimer = setTimeout(() => {
          if (!isCurrent()) return;
          detachSocket();
          clearTimers();
          scheduleReconnect();
        }, AUTH_TIMEOUT_MS);
      };

      current.onmessage = (event) => {
        if (!isCurrent()) return;
        const message = parseFamilyRealtimeMessage(event.data);
        if (!message) return;
        if (message.type === "ready") {
          if (authTimer !== null) {
            clearTimeout(authTimer);
            authTimer = null;
          }
          ready = true;
          attempts = 0;
          refreshAttempted = false;
          setStatus("open");
          startHeartbeat();
          callbacksRef.current.onConnected?.();
          return;
        }
        if (message.type === "pong") {
          if (pongTimer !== null) {
            clearTimeout(pongTimer);
            pongTimer = null;
          }
          return;
        }
        if (!ready) return;
        if (message.type === "family.changed") {
          callbacksRef.current.onInvalidate("family");
        } else if (message.type === "invitations.changed") {
          callbacksRef.current.onInvalidate("invitations");
        }
      };

      current.onerror = () => {
        // El navegador dispara onclose a continuación.
      };

      current.onclose = (event) => {
        if (!isCurrent()) return;
        void handleClosed(event.code);
      };
    };

    connect();

    return () => {
      disposed = true;
      generation += 1;
      clearTimers();
      detachSocket();
    };
  }, [enabled, active]);

  return { status, active };
}
