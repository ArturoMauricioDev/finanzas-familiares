import { useRouter } from "expo-router";

import { useI18n } from "../../../components/providers/LocaleProvider";
import { CategoryManager } from "../../../components/finance/CategoryManager";
import { Button, EmptyState, Loading, Page } from "../../../components/ui";
import { useAuthGuard } from "../../../hooks/useAuthGuard";

export default function CategoriesScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { session, ready } = useAuthGuard(true);

  if (!ready || !session) return <Loading />;

  const isAdmin = session.user.role === "admin";

  return (
    <Page
      title={t("finance.categories.title")}
      subtitle={t("finance.categories.subtitle")}
      onBack={() => router.replace("/movements")}
    >
      {isAdmin ? (
        <CategoryManager mode="settings" />
      ) : (
        <EmptyState
          title={t("finance.categories.title")}
          description={t("finance.categories.adminOnly")}
          action={
            <Button
              title={t("common.back")}
              variant="tonal"
              onPress={() => router.replace("/movements")}
            />
          }
        />
      )}
    </Page>
  );
}