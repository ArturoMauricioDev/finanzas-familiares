import { act, renderHook } from "@testing-library/react";

import { useFamilyRealtime } from "@/hooks/useFamilyRealtime";
import { refreshSession } from "@/lib/api";
import { getFamilyRealtimeUrl, parseFamilyRealtimeMessage } from "@/lib/realtime";

jest.mock("@/lib/api", () => {
  const actual = jest.requireActual("@/lib/api");
  return { ...actual, refreshSession: jest.fn() };
});

const mockRefreshSession = refreshSession as jest.Mock;

class MockWebSocket {
  static instances: MockWebSocket[] = [];
  readyState = 0;
  sent: unknown[] = [];
  closed: { code?: number; reason?: string } | null = null;
  onopen: (() => void) | null = null;
  onmessage: ((event: { data: string }) => void) | null = null;
  onclose: ((event: { code: number }) => void) | null = null;
  onerror: (() => void) | null = null;

  constructor(public url: string) {
    MockWebSocket.instances.push(this);
  }

  send(raw: string) {
    this.sent.push(JSON.parse(raw));
  }

  close(code = 1000, reason = "") {
    this.closed = { code, reason };
    this.readyState = 3;
  }

  open() {
    this.readyState = 1;
    this.onopen?.();
  }

  receive(message: unknown) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }

  serverClose(code: number) {
    this.readyState = 3;
    this.onclose?.({ code });
  }
}

function storeSession(accessToken = "access") {
  window.localStorage.setItem(
    "finanzas_familiares_session",
    JSON.stringify({ access_token: accessToken, refresh_token: "refresh" }),
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  MockWebSocket.instances = [];
  (globalThis as { WebSocket?: unknown }).WebSocket = MockWebSocket;
  storeSession();
  jest.spyOn(Math, "random").mockReturnValue(0);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  window.localStorage.clear();
  delete (document as { visibilityState?: string }).visibilityState;
});

describe("family realtime helpers", () => {
  it("derives ws and wss URLs from the API base URL", () => {
    expect(getFamilyRealtimeUrl("http://localhost:8000")).toBe(
      "ws://localhost:8000/api/v1/ws/family",
    );
    expect(getFamilyRealtimeUrl("https://api.example.com/")).toBe(
      "wss://api.example.com/api/v1/ws/family",
    );
    expect(() => getFamilyRealtimeUrl(" ")).toThrow();
  });

  it("parses server messages and ignores invalid payloads", () => {
    expect(parseFamilyRealtimeMessage('{"type":"pong"}')).toEqual({ type: "pong" });
    expect(parseFamilyRealtimeMessage({ type: "ready", protocol: 1, family_id: "f" })).toEqual({
      type: "ready",
      protocol: 1,
      family_id: "f",
    });
    expect(parseFamilyRealtimeMessage("not-json")).toBeNull();
    expect(parseFamilyRealtimeMessage({})).toBeNull();
    expect(parseFamilyRealtimeMessage(null)).toBeNull();
  });
});

describe("useFamilyRealtime (web)", () => {
  it("authenticates by message, emits invalidations, heartbeats and reconnects", () => {
    const callbacks = {
      onInvalidate: jest.fn(),
      onConnected: jest.fn(),
      onResume: jest.fn(),
      onForbidden: jest.fn(),
    };
    const { result, unmount } = renderHook(() =>
      useFamilyRealtime({ enabled: true, ...callbacks }),
    );

    expect(MockWebSocket.instances).toHaveLength(1);
    const first = MockWebSocket.instances[0];
    expect(first.url).toBe("ws://localhost:8000/api/v1/ws/family");

    act(() => first.open());
    expect(first.sent).toEqual([{ type: "auth", token: "access" }]);

    act(() => first.receive({ type: "ready", protocol: 1, family_id: "family-1" }));
    expect(result.current.status).toBe("open");
    expect(callbacks.onConnected).toHaveBeenCalledTimes(1);

    act(() => first.receive({ type: "family.changed", family_id: "family-1" }));
    act(() => first.receive({ type: "invitations.changed", family_id: "family-1" }));
    expect(callbacks.onInvalidate).toHaveBeenNthCalledWith(1, "family");
    expect(callbacks.onInvalidate).toHaveBeenNthCalledWith(2, "invitations");

    act(() => {
      jest.advanceTimersByTime(25_000);
    });
    expect(first.sent.at(-1)).toEqual({ type: "ping" });

    act(() => {
      jest.advanceTimersByTime(10_000);
    });
    expect(first.closed?.code).toBe(1000);
    expect(result.current.status).toBe("connecting");

    act(() => {
      jest.advanceTimersByTime(1_000);
    });
    expect(MockWebSocket.instances).toHaveLength(2);

    unmount();
  });

  it("refreshes the session once on 4401 and reconnects", async () => {
    mockRefreshSession.mockResolvedValue({ access_token: "new-access" });
    const { unmount } = renderHook(() =>
      useFamilyRealtime({ enabled: true, onInvalidate: jest.fn() }),
    );
    const first = MockWebSocket.instances[0];
    act(() => first.open());
    act(() => first.receive({ type: "ready", protocol: 1, family_id: "family-1" }));

    act(() => first.serverClose(4401));
    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(MockWebSocket.instances).toHaveLength(2);
    unmount();
  });

  it("stops reconnecting on 4403 and notifies forbidden", () => {
    const onForbidden = jest.fn();
    const { result, unmount } = renderHook(() =>
      useFamilyRealtime({ enabled: true, onInvalidate: jest.fn(), onForbidden }),
    );
    const first = MockWebSocket.instances[0];
    act(() => first.open());
    act(() => first.receive({ type: "ready", protocol: 1, family_id: "family-1" }));

    act(() => first.serverClose(4403));
    expect(onForbidden).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("closed");

    act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(MockWebSocket.instances).toHaveLength(1);
    unmount();
  });

  it("closes on hide and reconnects plus refreshes on return to visible", () => {
    let visibility: DocumentVisibilityState = "visible";
    Object.defineProperty(document, "visibilityState", {
      configurable: true,
      get: () => visibility,
    });
    const onResume = jest.fn();
    const { result, unmount } = renderHook(() =>
      useFamilyRealtime({ enabled: true, onInvalidate: jest.fn(), onResume }),
    );
    const first = MockWebSocket.instances[0];
    act(() => first.open());
    act(() => first.receive({ type: "ready", protocol: 1, family_id: "family-1" }));

    act(() => {
      visibility = "hidden";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(first.closed?.code).toBe(1000);
    expect(result.current.status).toBe("closed");

    act(() => {
      visibility = "visible";
      document.dispatchEvent(new Event("visibilitychange"));
    });
    expect(onResume).toHaveBeenCalledTimes(1);
    expect(MockWebSocket.instances).toHaveLength(2);

    unmount();
  });
});
