import { act, render, screen, waitFor } from "@testing-library/react";

import { useNotificationUnread } from "../hooks/useNotificationUnread";
import { api } from "../lib/api";
import { notifyNotificationsChanged } from "../lib/finance/notification-events";

let mockPending = 1;
let mockOrphans = 1;

jest.mock("../hooks/useOfflineSync", () => ({
  useOfflineSync: () => ({
    pending: mockPending,
    orphans: mockOrphans,
    syncing: false,
    flush: jest.fn(),
  }),
}));

jest.mock("../lib/session", () => ({
  getSession: () => ({ user: { id: "user-1" } }),
}));

jest.mock("../lib/api", () => ({
  api: { listNotifications: jest.fn() },
}));

const mockedList = api.listNotifications as jest.Mock;

function Probe() {
  const unread = useNotificationUnread();
  return <span data-testid="unread">{unread}</span>;
}

beforeEach(() => {
  jest.clearAllMocks();
  mockPending = 1;
  mockOrphans = 1;
  mockedList.mockResolvedValue({ unread_count: 3, items: [] });
});

describe("web useNotificationUnread", () => {
  it("adds server unread notices plus offline pending and orphan entries", async () => {
    render(<Probe />);

    await waitFor(() => expect(screen.getByTestId("unread")).toHaveTextContent("5"));
  });

  it("refreshes the count after a read action and drops at zero", async () => {
    render(<Probe />);
    await waitFor(() => expect(screen.getByTestId("unread")).toHaveTextContent("5"));

    mockedList.mockResolvedValue({ unread_count: 0, items: [] });
    mockPending = 0;
    mockOrphans = 0;
    act(() => notifyNotificationsChanged());

    await waitFor(() => expect(screen.getByTestId("unread")).toHaveTextContent("0"));
  });

  it("tolerates request failures without breaking the badge", async () => {
    mockedList.mockRejectedValue(new Error("offline"));

    render(<Probe />);

    await waitFor(() => expect(screen.getByTestId("unread")).toHaveTextContent("2"));
  });
});
