import { act, renderHook } from "@testing-library/react-native";
import { AppState } from "react-native";

import { useFamilyRealtime } from "../hooks/useFamilyRealtime";
import { refreshSession } from "../lib/api";
import { getFamilyRealtimeUrl, parseFamilyRealtimeMessage } from "../lib/realtime";

jest.mock("../lib/session", () => ({
  getAccessToken: jest.fn(async () => "access"),
}));

jest.mock("../lib/api", () => ({
  getApiBaseUrl: jest.fn(() => "http://localhost:8000"),
  refreshSession: jest.fn(),
}));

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

async function flushPromises() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

let appStateListener: ((next: string) => void) | null = null;

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  MockWebSocket.instances = [];
  appStateListener = null;
  (globalThis as { WebSocket?: unknown }).WebSocket = MockWebSocket;
  jest.spyOn(Math, "random").mockReturnValue(0);
  jest
    .spyOn(AppState, "addEventListener")
    .mockImplementation(((type: string, listener: (next: string) => void) => {
      if (type === "change") appStateListener = listener;
      return { remove: jest.fn() } as ReturnType<typeof AppState.addEventListener>;
    }) as typeof AppState.addEventListener);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe("family realtime helpers (mobile)", () => {
  it("derives ws and wss URLs from the API base URL", () => {
    expect(getFamilyRealtimeUrl("http://localhost:8000")).toBe(
      "ws://localhost:8000/api/v1/ws/family",
    );
    expect(getFamilyRealtimeUrl("https://api.example.com/")).toBe(
      "wss://api.example.com/api/v1/ws/family",
    );
    expect(() => getFamilyRealtimeUrl("")).toThrow();
  });

  it("parses server messages and ignores invalid payloads", () => {
    expect(parseFamilyRealtimeMessage('{"type":"pong"}')).toEqual({ type: "pong" });
    expect(parseFamilyRealtimeMessage("not-json")).toBeNull();
    expect(parseFamilyRealtimeMessage({})).toBeNull();
  });
});

describe("useFamilyRealtime (mobile)", () => {
  it("authenticates by message, emits invalidations, heartbeats and reconnects", async () => {
    const callbacks = {
      onInvalidate: jest.fn(),
      onConnected: jest.fn(),
      onResume: jest.fn(),
      onForbidden: jest.fn(),
    };
    const { result, unmount } = await renderHook(() =>
      useFamilyRealtime({ enabled: true, ...callbacks }),
    );
    await flushPromises();

    expect(MockWebSocket.instances).toHaveLength(1);
    const first = MockWebSocket.instances[0];
    expect(first.url).toBe("ws://localhost:8000/api/v1/ws/family");

    await act(() => first.open());
    expect(first.sent).toEqual([{ type: "auth", token: "access" }]);

    await act(() => first.receive({ type: "ready", protocol: 1, family_id: "family-1" }));
    expect(result.current.status).toBe("open");
    expect(callbacks.onConnected).toHaveBeenCalledTimes(1);

    await act(() => first.receive({ type: "family.changed", family_id: "family-1" }));
    await act(() => first.receive({ type: "invitations.changed", family_id: "family-1" }));
    expect(callbacks.onInvalidate).toHaveBeenNthCalledWith(1, "family");
    expect(callbacks.onInvalidate).toHaveBeenNthCalledWith(2, "invitations");

    await act(() => {
      jest.advanceTimersByTime(25_000);
    });
    expect(first.sent.at(-1)).toEqual({ type: "ping" });

    await act(() => {
      jest.advanceTimersByTime(10_000);
    });
    expect(first.closed?.code).toBe(1000);
    expect(result.current.status).toBe("connecting");

    await act(() => {
      jest.advanceTimersByTime(1_000);
    });
    await flushPromises();
    expect(MockWebSocket.instances).toHaveLength(2);

    await unmount();
  });

  it("refreshes the session once on 4401 and reconnects", async () => {
    mockRefreshSession.mockResolvedValue({ access_token: "new-access" });
    const { unmount } = await renderHook(() =>
      useFamilyRealtime({ enabled: true, onInvalidate: jest.fn() }),
    );
    await flushPromises();
    const first = MockWebSocket.instances[0];
    await act(() => first.open());
    await act(() => first.receive({ type: "ready", protocol: 1, family_id: "family-1" }));

    await act(() => first.serverClose(4401));
    await flushPromises();
    await flushPromises();

    expect(mockRefreshSession).toHaveBeenCalledTimes(1);
    expect(MockWebSocket.instances).toHaveLength(2);
    await unmount();
  });

  it("stops reconnecting on 4403 and notifies forbidden", async () => {
    const onForbidden = jest.fn();
    const { result, unmount } = await renderHook(() =>
      useFamilyRealtime({ enabled: true, onInvalidate: jest.fn(), onForbidden }),
    );
    await flushPromises();
    const first = MockWebSocket.instances[0];
    await act(() => first.open());
    await act(() => first.receive({ type: "ready", protocol: 1, family_id: "family-1" }));

    await act(() => first.serverClose(4403));
    expect(onForbidden).toHaveBeenCalledTimes(1);
    expect(result.current.status).toBe("closed");

    await act(() => {
      jest.advanceTimersByTime(60_000);
    });
    expect(MockWebSocket.instances).toHaveLength(1);
    await unmount();
  });

  it("closes on background and reconnects plus refreshes on foreground", async () => {
    const state = AppState as { currentState: string | null };
    const previousState = state.currentState;
    state.currentState = "active";

    try {
      const onResume = jest.fn();
      const { result, unmount } = await renderHook(() =>
        useFamilyRealtime({ enabled: true, onInvalidate: jest.fn(), onResume }),
      );
      await flushPromises();
      const first = MockWebSocket.instances[0];
      await act(() => first.open());
      await act(() => first.receive({ type: "ready", protocol: 1, family_id: "family-1" }));

      await act(() => appStateListener?.("background"));
      expect(first.closed?.code).toBe(1000);
      expect(result.current.status).toBe("closed");

      await act(() => appStateListener?.("active"));
      expect(onResume).toHaveBeenCalledTimes(1);
      await flushPromises();
      expect(MockWebSocket.instances).toHaveLength(2);

      await unmount();
    } finally {
      state.currentState = previousState;
    }
  });
});
