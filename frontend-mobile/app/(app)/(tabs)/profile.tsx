import { useLocalSearchParams, useRouter } from "expo-router";
import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { NotificationInbox } from "../../../components/finance/NotificationInbox";
import { useI18n } from "../../../components/providers/LocaleProvider";
import { useTheme } from "../../../components/providers/ThemeProvider";
import { Avatar, Button, Card, Dialog, Loading, Page, Tabs } from "../../../components/ui";
import { useAuthGuard } from "../../../hooks/useAuthGuard";
import { useNotificationUnread } from "../../../hooks/useNotificationUnread";
import { spacing } from "../../../lib/generated/tokens";
import { clearSession } from "../../../lib/session";
import { typeStyle } from "../../../lib/ui-styles";

export default function ProfileScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { t } = useI18n();
  const { colors } = useTheme();
  const { session, ready } = useAuthGuard(true);
  const unread = useNotificationUnread();
  const [selectedTab, setSelectedTab] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  if (!ready || !session) return <Loading />;

  const user = session.user;
  const roleLabel = user.role === "admin" ? t("family.adminRole") : t("family.memberRole");
  const forcedNotifications = params.tab === "notifications";
  const activeTab =
    selectedTab ?? (forcedNotifications || unread > 0 ? "notifications" : "profile");

  const logout = async () => {
    setConfirmLogout(false);
    await clearSession();
    router.replace("/auth/login");
  };

  const tabs = [
    { id: "profile", label: t("profile.tabs.profile") },
    { id: "notifications", label: t("profile.tabs.notifications") },
  ];

  return (
    <Page title={t("nav.profile")}>
      <Card>
        <View style={styles.identity}>
          <Avatar
            name={user.nombre_visualizacion}
            seed={user.email || user.id}
            src={user.foto_avatar}
            size="xl"
          />
          <View style={styles.copy}>
            <Text style={[typeStyle("headlineSmall"), { color: colors.onSurface }]}>
              {user.nombre_visualizacion || t("common.noName")}
            </Text>
            <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
              {user.email}
            </Text>
            {user.family_id ? (
              <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                {roleLabel}
              </Text>
            ) : null}
          </View>
        </View>
      </Card>

      <Tabs items={tabs} value={activeTab} onChange={setSelectedTab} />

      {activeTab === "notifications" ? (
        <NotificationInbox />
      ) : (
        <Card>
          <Button
            title={t("profile.editTitle")}
            onPress={() => router.push("/profile/edit")}
          />
          <Button
            title={t("profile.editAvatar")}
            variant="secondary"
            onPress={() => router.push("/profile/avatar")}
          />
          <Button
            title={t("nav.settings")}
            variant="secondary"
            onPress={() => router.push("/settings")}
          />
          <Button
            title={t("common.logout")}
            variant="danger"
            onPress={() => setConfirmLogout(true)}
          />
        </Card>
      )}
      <Dialog
        open={confirmLogout}
        title={t("settings.logoutConfirmTitle")}
        onClose={() => setConfirmLogout(false)}
        closeLabel={t("common.cancel")}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("settings.logoutConfirmBody")}
        </Text>
        <Button title={t("common.logout")} variant="danger" onPress={() => void logout()} />
      </Dialog>
    </Page>
  );
}

const styles = StyleSheet.create({
  identity: {
    alignItems: "center",
    gap: spacing[3],
    marginBottom: spacing[2],
  },
  copy: {
    alignItems: "center",
    gap: spacing[1],
  },
});
