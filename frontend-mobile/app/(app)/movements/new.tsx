import { useLocalSearchParams, useRouter } from "expo-router";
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
import { readFamilyCache, writeFamilyCache } from "../../../lib/finance/cache";
import { listEntries, removeEntry, type QueueEntry } from "../../../lib/finance/offline-queue";
import { clearSession, getSession } from "../../../lib/session";
import type { FamilyDetail } from "../../../lib/types";

export default function NewMovementScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { session, ready } = useAuthGuard(true);
  const params = useLocalSearchParams<{ orphan?: string }>();
  const orphanId = Array.isArray(params.orphan) ? params.orphan[0] : params.orphan;
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [error, setError] = useState<ErrorDescriptor | null>(null);
  const [loading, setLoading] = useState(true);
  const [orphan, setOrphan] = useState<QueueEntry | null>(null);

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
    const current = await getSession();
    const userId = current?.user.id ?? null;
    try {
      const data = await api.getFamily();
      setFamily(data);
      if (userId) await writeFamilyCache(userId, data);
    } catch (err) {
      const cached = userId ? await readFamilyCache(userId) : null;
      const offline = err instanceof ApiError && err.status === 0;
      if (offline && cached) {
        setFamily(cached);
      } else {
        await handleError(err);
      }
    } finally {
      setLoading(false);
    }
  }, [handleError]);

  useEffect(() => {
    if (ready && session) {
      void loadFamily();
    }
  }, [ready, session, loadFamily]);

  useEffect(() => {
    let active = true;
    if (!orphanId) {
      setOrphan(null);
      return;
    }
    void (async () => {
      const current = await getSession();
      if (!current?.user.id || !active) return;
      const entries = await listEntries(current.user.id);
      if (active) {
        setOrphan(entries.find((entry) => entry.client_id === orphanId) ?? null);
      }
    })();
    return () => {
      active = false;
    };
  }, [orphanId]);

  const finish = async () => {
    if (orphan) {
      const current = await getSession();
      if (current?.user.id) await removeEntry(current.user.id, orphan.client_id);
    }
    router.replace("/movements");
  };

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
          draft={
            orphan
              ? {
                  tipo: orphan.payload.tipo,
                  monto: orphan.payload.monto,
                  fecha: orphan.payload.fecha,
                  nota: orphan.payload.nota ?? null,
                  productName: orphan.payload.product_nombre ?? null,
                }
              : null
          }
          onSaved={() => void finish()}
          onDone={() => router.replace("/movements")}
          onCancel={() => router.replace("/movements")}
        />
      ) : null}
    </Page>
  );
}