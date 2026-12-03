"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { MovementForm } from "@/components/finance/MovementForm";
import { useI18n } from "@/components/providers/LocaleProvider";
import { Button, ErrorMessage, Loading, Page } from "@/components/ui";
import { api } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { readFamilyCache, writeFamilyCache } from "@/lib/finance/cache";
import { listEntries, removeEntry, type QueueEntry } from "@/lib/finance/offline-queue";
import { getSession } from "@/lib/session";
import { useAuthGuard } from "@/hooks/useAuthGuard";

export default function NewMovementPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { session, ready } = useAuthGuard(true);

  const [currency, setCurrency] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [orphan, setOrphan] = useState<QueueEntry | null>(null);
  const [orphanReady, setOrphanReady] = useState(false);

  const loadFamily = useCallback(async () => {
    setLoading(true);
    setError(null);
    const userId = getSession()?.user.id ?? null;
    try {
      const family = await api.getFamily();
      setCurrency(family.family.moneda_local);
      if (userId) writeFamilyCache(userId, family);
    } catch (err) {
      const cached = userId ? readFamilyCache(userId) : null;
      if (cached) {
        setCurrency(cached.family.moneda_local);
      } else {
        setError(errorText(err, t, t("common.errorUnexpected")));
      }
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (ready && session) void loadFamily();
  }, [ready, session, loadFamily]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const clientId = params.get("orphan");
    const userId = getSession()?.user.id;
    if (clientId && userId) {
      setOrphan(listEntries(userId).find((entry) => entry.client_id === clientId) ?? null);
    }
    setOrphanReady(true);
  }, []);

  const finish = () => {
    const userId = getSession()?.user.id;
    if (orphan && userId) removeEntry(userId, orphan.client_id);
    router.push("/movements");
  };

  if (!ready || !session) return <Loading />;

  return (
    <Page
      title={t("finance.new.title")}
      subtitle={t("finance.new.subtitle")}
      actions={
        <Button variant="text" onClick={() => router.push("/movements")}>
          {t("common.back")}
        </Button>
      }
    >
      <ErrorMessage
        message={error}
        action={
          <Button size="sm" variant="text" onClick={() => void loadFamily()}>
            {t("common.retry")}
          </Button>
        }
      />

      {loading ? <Loading message={t("app.loading")} /> : null}

      {!loading && currency && orphanReady ? (
        <MovementForm
          currency={currency}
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
          onSaved={finish}
          onCancel={() => router.push("/movements")}
        />
      ) : null}
    </Page>
  );
}