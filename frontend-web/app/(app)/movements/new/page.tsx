"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";

import { MovementForm } from "@/components/finance/MovementForm";
import { useI18n } from "@/components/providers/LocaleProvider";
import { Button, ErrorMessage, Loading, Page } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { peekFamily, refreshCategories, refreshFamily } from "@/lib/finance/context";
import { listEntries, removeEntry, type QueueEntry } from "@/lib/finance/offline-queue";
import { mark } from "@/lib/perf";
import { getSession } from "@/lib/session";
import type { Category } from "@/lib/types";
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
  const [categoriesRequest, setCategoriesRequest] = useState<Promise<Category[]> | null>(null);
  const categoriesUser = useRef<string | null>(null);

  useEffect(() => {
    mark("kitho:wizard:open");
  }, []);

  const loadFamily = useCallback(async () => {
    const userId = getSession()?.user.id ?? null;
    const cached = userId ? peekFamily(userId) : null;
    if (cached) {
      setCurrency(cached.family.moneda_local);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const family = await refreshFamily(userId);
      setCurrency(family.family.moneda_local);
    } catch (err) {
      const authFailure = err instanceof ApiError && (err.status === 401 || err.status === 403);
      const fallback = userId && !authFailure ? peekFamily(userId) : null;
      if (fallback) {
        setCurrency(fallback.family.moneda_local);
      } else {
        setError(errorText(err, t, t("common.errorUnexpected")));
      }
    } finally {
      setLoading(false);
    }
  }, [t]);

  useEffect(() => {
    if (!ready || !session) return;
    const userId = session.user.id;
    const cached = peekFamily(userId);
    if (cached) {
      setCurrency(cached.family.moneda_local);
      setLoading(false);
    }
    // Start the catalog request in parallel with the family so the first step
    // never waits for a second round trip. The same promise is handed to the
    // form so mounting it does not issue a second GET /categories.
    if (categoriesUser.current !== userId) {
      categoriesUser.current = userId;
      const request = refreshCategories(userId);
      void request.catch(() => {});
      setCategoriesRequest(request);
    }
    void loadFamily();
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
          prefetchedCategories={categoriesRequest}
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