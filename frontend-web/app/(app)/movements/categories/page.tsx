"use client";

import { useRouter } from "next/navigation";

import { CategoryManager } from "@/components/finance/CategoryManager";
import { useI18n } from "@/components/providers/LocaleProvider";
import { Button, EmptyState, Loading, Page } from "@/components/ui";
import { useAuthGuard } from "@/hooks/useAuthGuard";

export default function CategoriesPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { session, ready } = useAuthGuard(true);

  if (!ready || !session) return <Loading />;

  const isAdmin = session.user.role === "admin";

  return (
    <Page
      title={t("finance.categories.title")}
      subtitle={t("finance.categories.subtitle")}
      actions={
        <Button variant="text" onClick={() => router.push("/movements")}>
          {t("common.back")}
        </Button>
      }
    >
      {isAdmin ? (
        <CategoryManager mode="settings" />
      ) : (
        <EmptyState
          title={t("finance.categories.title")}
          description={t("finance.categories.adminOnly")}
          action={
            <Button variant="tonal" onClick={() => router.push("/movements")}>
              {t("common.back")}
            </Button>
          }
        />
      )}
    </Page>
  );
}