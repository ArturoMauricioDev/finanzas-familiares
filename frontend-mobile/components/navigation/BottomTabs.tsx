import { Tabs } from "expo-router";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { useNotificationUnread } from "../../hooks/useNotificationUnread";
import { tabItems } from "../../lib/navigation";
import { touchTarget } from "../../lib/generated/tokens";
import { typeStyle } from "../../lib/ui-styles";

export function BottomTabs() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const unread = useNotificationUnread();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.onSecondaryContainer,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarActiveBackgroundColor: colors.secondaryContainer,
        tabBarStyle: {
          minHeight: touchTarget.min + 16,
          backgroundColor: colors.surfaceContainer,
          borderTopColor: colors.outlineVariant,
          paddingVertical: 4,
        },
        tabBarLabelStyle: typeStyle("labelMedium"),
      }}
    >
      {tabItems.map((item) => {
        const Icon = item.icon;
        const showBadge = item.name === "profile" && unread > 0;
        const badge = showBadge ? (unread > 9 ? "9+" : unread) : undefined;
        const label = showBadge
          ? `${t(item.labelKey)} · ${t("finance.notifications.badge", { count: unread })}`
          : t(item.labelKey);
        return (
          <Tabs.Screen
            key={item.name}
            name={item.name}
            options={{
              title: t(item.labelKey),
              tabBarAccessibilityLabel: label,
              tabBarBadge: badge,
              tabBarBadgeStyle: showBadge
                ? { backgroundColor: colors.error, color: colors.onError }
                : undefined,
              tabBarIcon: ({ color, size }) => <Icon color={color} size={size} />,
            }}
          />
        );
      })}
    </Tabs>
  );
}
