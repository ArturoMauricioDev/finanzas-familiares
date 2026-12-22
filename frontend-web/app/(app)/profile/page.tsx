"use client";

import { Palette, Pencil, Settings } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";

import { NotificationInbox } from "@/components/finance/NotificationInbox";
import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Avatar,
  Button,
  Card,
  ConfirmDialog,
  Loading,
  Page,
  Tabs,
} from "@/components/ui";
import { useAuthGuard } from "@/hooks/useAuthGuard";
import { useNotificationUnread } from "@/hooks/useNotificationUnread";
import { clearSession } from "@/lib/session";

const actionClass =
  "inline-flex min-h-12 items-center gap-2 rounded-full border border-outline px-5 text-label-large font-semibold text-primary transition-colors hover:bg-primary/8 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

function ProfilePageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { t } = useI18n();
  const { session, ready } = useAuthGuard(true);
  const unread = useNotificationUnread();
  const [selectedTab, setSelectedTab] = useState<string | null>(null);
  const [confirmLogout, setConfirmLogout] = useState(false);

  if (!ready || !session) return <Loading />;

  const user = session.user;
  const roleLabel = user.role === "admin" ? t("family.adminRole") : t("family.memberRole");
  const forcedNotifications = searchParams.get("tab") === "notifications";
  const activeTab =
    selectedTab ??
    (forcedNotifications || unread > 0 ? "notifications" : "profile");

  const logout = () => {
    setConfirmLogout(false);
    clearSession();
    router.replace("/auth/login");
  };

  const tabs = [
    { id: "profile", label: t("profile.tabs.profile") },
    { id: "notifications", label: t("profile.tabs.notifications") },
  ];

  return (
    <Page title={t("nav.profile")}>
      <Card variant="elevated" className="space-y-6">
        <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
          <Avatar
            name={user.nombre_visualizacion}
            seed={user.email || user.id}
            src={user.foto_avatar}
            size="xl"
          />
          <div className="space-y-1">
            <h2 className="text-headline-small text-on-surface">
              {user.nombre_visualizacion || t("common.noName")}
            </h2>
            <p className="text-body-medium text-on-surface-variant">{user.email}</p>
            {user.family_id ? (
              <p className="text-body-small text-on-surface-variant">{roleLabel}</p>
            ) : null}
          </div>
        </div>
      </Card>

      <Tabs
        items={tabs}
        activeId={activeTab}
        onChange={setSelectedTab}
        label={t("nav.profile")}
      />

      {activeTab === "notifications" ? (
        <NotificationInbox />
      ) : (
        <Card variant="elevated" className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Link href="/profile/edit" className={actionClass}>
              <Pencil size={18} aria-hidden="true" />
              {t("profile.editTitle")}
            </Link>
            <Link href="/profile/avatar" className={actionClass}>
              <Palette size={18} aria-hidden="true" />
              {t("profile.editAvatar")}
            </Link>
            <Link href="/settings" className={actionClass}>
              <Settings size={18} aria-hidden="true" />
              {t("nav.settings")}
            </Link>
          </div>
          <div className="border-t border-outline-variant pt-6">
            <Button variant="danger" onClick={() => setConfirmLogout(true)}>
              {t("common.logout")}
            </Button>
          </div>
        </Card>
      )}

      <ConfirmDialog
        open={confirmLogout}
        title={t("settings.logoutConfirmTitle")}
        description={t("settings.logoutConfirmBody")}
        confirmLabel={t("common.logout")}
        cancelLabel={t("common.cancel")}
        destructive
        onCancel={() => setConfirmLogout(false)}
        onConfirm={logout}
      />
    </Page>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<Loading />}>
      <ProfilePageContent />
    </Suspense>
  );
}
