import { readFileSync } from "node:fs";
import path from "node:path";

import { tabItems } from "../lib/navigation";

describe("mobile navigation", () => {
  it("defines the bottom tabs without settings", () => {
    expect(tabItems.map((item) => item.href)).toEqual([
      "/",
      "/movements",
      "/family/members",
      "/profile",
    ]);
    expect(tabItems.some((item) => item.href === "/settings")).toBe(false);
    expect(tabItems.map((item) => item.labelKey)).toEqual([
      "nav.home",
      "finance.nav.movements",
      "nav.members",
      "nav.profile",
    ]);
  });

  it("wires the tab layout to the shared configuration", () => {
    const layout = readFileSync(
      path.resolve(__dirname, "..", "app", "(app)", "(tabs)", "_layout.tsx"),
      "utf8",
    );

    expect(layout).toContain("BottomTabs");
    expect(layout).not.toContain("settings");
  });

  it("keeps settings reachable from the profile screen instead of a tab", () => {
    const profile = readFileSync(
      path.resolve(__dirname, "..", "app", "(app)", "(tabs)", "profile.tsx"),
      "utf8",
    );

    expect(profile).toContain('router.push("/settings")');
    expect(profile).toContain("profile.tabs.notifications");
    expect(profile).toContain("profile.tabs.profile");
  });

  it("shows the unread count badge on the Perfil tab and removes duplicate access points", () => {
    const tabs = readFileSync(
      path.resolve(__dirname, "..", "components", "navigation", "BottomTabs.tsx"),
      "utf8",
    );
    const layout = readFileSync(
      path.resolve(__dirname, "..", "app", "(app)", "_layout.tsx"),
      "utf8",
    );
    const home = readFileSync(
      path.resolve(__dirname, "..", "app", "(app)", "(tabs)", "index.tsx"),
      "utf8",
    );
    const movements = readFileSync(
      path.resolve(__dirname, "..", "app", "(app)", "(tabs)", "movements.tsx"),
      "utf8",
    );

    expect(tabs).toContain("useNotificationUnread");
    expect(tabs).toContain("finance.notifications.badge");
    expect(tabs).toContain("tabBarBadge");
    expect(layout).toContain('router.push("/profile?tab=notifications")');
    expect(layout).not.toContain('"/notifications"');
    expect(home).not.toContain('router.push("/notifications")');
    expect(home).not.toContain("notificationsRow");
    expect(movements).not.toContain('router.push("/notifications")');
    expect(movements).not.toContain("nav.notifications");
  });
});