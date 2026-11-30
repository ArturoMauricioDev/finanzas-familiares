import { useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";

import { useI18n } from "../../../components/providers/LocaleProvider";
import { MovementForm } from "../../../components/finance/MovementForm";
import { Button, ErrorMessage, Loading, Page } from "../../../components/ui";
import { useAuthGuard } from "../../../hooks/useAuthGuard";
import { api, ApiError, refreshSession } from "../../../lib/api";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../../lib/errors";
import { clearSession } from "../../../lib/session";
import type { FamilyDetail } from "../../../lib/types";

export default function NewMovementScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { session, ready } = useAuthGuard(true);
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [error, setError] = useState<ErrorDescriptor | null>(null);
  const [loading, setLoading] = useState(true);

  const handleError = useCallback(
    async (err: unknown) => {
      if (err instanceof ApiError && err.status === 401) {
        await clearSession();
        router.replace("/auth/login");
        return;
      }
      if (err instanceof ApiError && err.status === 403) {
        const reconciled = await refreshSession();
        if (!reconciled) {
          await clearSession();
          router.replace("/auth/login");
          return;
        }
        if (reconciled.needs_family_setup) {
          router.replace("/family/select");
          return;
        }
      }
      setError(toErrorDescriptor(err));
    },
    [router],
  );

  const loadFamily = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setFamily(await api.getFamily());
    } catch (err) {
      await handleError(err);
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => {
    if (ready && session) {
      void loadFamily();
    }
  }, [ready, session, loadFamily]);

  if (!ready || !session) return <Loading />;

  return (
    <Page
      title={t("finance.new.title")}
      subtitle={t("finance.new.subtitle")}
      onBack={() => router.back()}
    >
      <ErrorMessage
        message={error ? errorDescriptorText(error, t, t("errors.status.0")) : null}
        action={
          <Button title={t("common.retry")} variant="text" onPress={() => void loadFamily()} />
        }
      />

      {loading && !family ? <Loading message={t("app.loading")} /> : null}

      {family ? (
        <MovementForm
          currency={family.family.moneda_local}
          onDone={() => router.replace("/movements")}
        />
      ) : null}
    </Page>
  );
}