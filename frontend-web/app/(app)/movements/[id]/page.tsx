"use client";

import { Trash2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";

import { MovementForm } from "@/components/finance/MovementForm";
import { useI18n } from "@/components/providers/LocaleProvider";
import {
  Button,
  Card,
  ConfirmDialog,
  ErrorMessage,
  InlineBanner,
  Loading,
  Page,
} from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { errorText } from "@/lib/errors";
import { formatMoney } from "@/lib/finance/money";
import { formatDate } from "@/lib/format";
import type { FamilyDetail, Movement } from "@/lib/types";
import { useAuthGuard } from "@/hooks/useAuthGuard";

export default function MovementDetailPage() {
  const params = useParams<{ id: string }>();
  const movementId = params?.id ?? "";
  const router = useRouter();
  const { t, formatLocale } = useI18n();
  const { session, ready } = useAuthGuard(true);

  const [movement, setMovement] = useState<Movement | null>(null);
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [editable, setEditable] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!movementId) return;
    setLoading(true);
    setError(null);
    setForbidden(false);
    try {
      const [movementData, familyData, months] = await Promise.all([
        api.getMovement(movementId),
        api.getFamily(),
        api.listMonths(3),
      ]);
      setMovement(movementData);
      setFamily(familyData);
      const period = movementData.fecha.slice(0, 7);
      const status = months.items.find((item) => item.period === period);
      setEditable(Boolean(status?.editable));
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) setForbidden(true);
      else setError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setLoading(false);
    }
  }, [movementId, t]);

  useEffect(() => {
    if (ready && session) void load();
  }, [ready, session, load]);

  useEffect(() => {
    if (!actionMessage) return;
    const timer = window.setTimeout(() => setActionMessage(null), 8000);
    return () => window.clearTimeout(timer);
  }, [actionMessage]);

  const undo = async () => {
    setActionError(null);
    try {
      const restored = await api.restoreMovement(movementId);
      setMovement(restored);
      setDeleted(false);
      setActionMessage(null);
    } catch (err) {
      setActionError(errorText(err, t, t("common.errorUnexpected")));
    }
  };

  const remove = async () => {
    setDeleting(true);
    setActionError(null);
    try {
      await api.deleteMovement(movementId);
      setConfirmingDelete(false);
      setDeleted(true);
      setActionMessage(t("finance.edit.deleted"));
    } catch (err) {
      setActionError(errorText(err, t, t("common.errorUnexpected")));
    } finally {
      setDeleting(false);
    }
  };

  if (!ready || !session) return <Loading />;

  const currency = family?.family.moneda_local ?? "MXN";
  const isAdmin = session.user.role === "admin";
  const offline = typeof navigator !== "undefined" && navigator.onLine === false;
  const canManage = Boolean(
    movement && editable && (isAdmin || movement.author.user_id === session.user.id),
  );
  const canEditNow = canManage && !offline;

  return (
    <Page
      title={t("finance.edit.title")}
      actions={
        <Button variant="text" onClick={() => router.push("/movements")}>
          {t("common.back")}
        </Button>
      }
    >
      <ErrorMessage
        message={error}
        action={
          <Button size="sm" variant="text" onClick={() => void load()}>
            {t("common.retry")}
          </Button>
        }
      />

      {loading ? <Loading message={t("app.loading")} /> : null}

      {forbidden ? (
        <InlineBanner tone="error">
          <span className="flex flex-col gap-1">
            <strong>{t("finance.edit.forbidden")}</strong>
            <Button size="sm" variant="text" onClick={() => router.push("/movements")}>
              {t("common.back")}
            </Button>
          </span>
        </InlineBanner>
      ) : null}

      {movement && !forbidden ? (
        <>
          {actionMessage ? (
            <InlineBanner
              tone="success"
              action={
                <Button size="sm" variant="text" onClick={() => void undo()}>
                  {t("finance.edit.undo")}
                </Button>
              }
            >
              {actionMessage}
            </InlineBanner>
          ) : null}

          <ErrorMessage message={actionError} />

          {!editable ? (
            <InlineBanner>
              <span className="flex flex-col gap-1">
                <strong>{t("finance.edit.readOnlyTitle")}</strong>
                {t("finance.edit.readOnlyBody")}
              </span>
            </InlineBanner>
          ) : null}

          {offline ? (
            <InlineBanner tone="error">{t("finance.offline.editBlocked")}</InlineBanner>
          ) : null}

          {deleted ? null : (
            <MovementForm
              key={movement.id}
              currency={currency}
              initial={movement}
              readOnly={!canEditNow}
              onSaved={() => router.push("/movements")}
              onCancel={() => router.push("/movements")}
            />
          )}

          {canManage ? (
            <Card>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-title-medium text-on-surface">{t("finance.edit.delete")}</h2>
                  <p className="text-body-small text-on-surface-variant">
                    {movement.category.nombre} ·{" "}
                    {formatMoney(movement.monto, currency, formatLocale)} ·{" "}
                    {formatDate(`${movement.fecha}T00:00:00`, formatLocale)}
                  </p>
                </div>
                <Button
                  variant="danger"
                  disabled={deleted || offline}
                  onClick={() => setConfirmingDelete(true)}
                >
                  <Trash2 aria-hidden="true" className="h-4 w-4" />
                  {t("finance.edit.delete")}
                </Button>
              </div>
            </Card>
          ) : null}

          <ConfirmDialog
            open={confirmingDelete}
            title={`${t("finance.edit.delete")}: ${movement.category.nombre}`}
            description={t("finance.edit.confirmDelete")}
            confirmLabel={t("finance.edit.delete")}
            cancelLabel={t("common.cancel")}
            destructive
            loading={deleting}
            onConfirm={() => void remove()}
            onCancel={() => setConfirmingDelete(false)}
          />
        </>
      ) : null}
    </Page>
  );
}