import { useLocalSearchParams, useRouter } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "../../../components/providers/LocaleProvider";
import { useTheme } from "../../../components/providers/ThemeProvider";
import { MovementForm } from "../../../components/finance/MovementForm";
import {
  Button,
  Card,
  Dialog,
  ErrorMessage,
  InlineBanner,
  Loading,
  Page,
  SuccessMessage,
} from "../../../components/ui";
import { useAuthGuard } from "../../../hooks/useAuthGuard";
import { api, ApiError } from "../../../lib/api";
import {
  errorDescriptorText,
  toErrorDescriptor,
  type ErrorDescriptor,
} from "../../../lib/errors";
import { useNetworkStatus } from "../../../lib/finance/connectivity";
import { formatMoney } from "../../../lib/finance/money";
import { formatDate } from "../../../lib/format";
import { spacing } from "../../../lib/generated/tokens";
import type { FamilyDetail, Movement } from "../../../lib/types";
import { typeStyle } from "../../../lib/ui-styles";

export default function MovementDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string }>();
  const movementId = Array.isArray(params.id) ? (params.id[0] ?? "") : (params.id ?? "");
  const { t, formatLocale } = useI18n();
  const { colors } = useTheme();
  const { session, ready } = useAuthGuard(true);
  const { online } = useNetworkStatus();

  const [movement, setMovement] = useState<Movement | null>(null);
  const [family, setFamily] = useState<FamilyDetail | null>(null);
  const [editable, setEditable] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<ErrorDescriptor | null>(null);

  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const [actionError, setActionError] = useState<ErrorDescriptor | null>(null);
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
      else setError(toErrorDescriptor(err));
    } finally {
      setLoading(false);
    }
  }, [movementId]);

  useEffect(() => {
    if (ready && session) void load();
  }, [ready, session, load]);

  useEffect(() => {
    if (!actionMessage) return;
    const timer = setTimeout(() => setActionMessage(null), 8000);
    return () => clearTimeout(timer);
  }, [actionMessage]);

  const undo = async () => {
    setActionError(null);
    try {
      const restored = await api.restoreMovement(movementId);
      setMovement(restored);
      setDeleted(false);
      setActionMessage(null);
    } catch (err) {
      setActionError(toErrorDescriptor(err));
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
      setActionError(toErrorDescriptor(err));
    } finally {
      setDeleting(false);
    }
  };

  if (!ready || !session) return <Loading />;

  const currency = family?.family.moneda_local ?? "MXN";
  const isAdmin = session.user.role === "admin";
  const canManage = Boolean(
    movement && editable && (isAdmin || movement.author.user_id === session.user.id),
  );
  const canEditNow = canManage && online;

  return (
    <Page title={t("finance.edit.title")} onBack={() => router.replace("/movements")}>
      <ErrorMessage
        message={error ? errorDescriptorText(error, t, t("errors.status.0")) : null}
        action={
          <Button title={t("common.retry")} variant="text" onPress={() => void load()} />
        }
      />

      {loading && !movement ? <Loading message={t("app.loading")} /> : null}

      {forbidden ? (
        <InlineBanner
          tone="error"
          message={t("finance.edit.forbidden")}
          action={
            <Button
              title={t("common.back")}
              variant="text"
              onPress={() => router.replace("/movements")}
            />
          }
        />
      ) : null}

      {movement && !forbidden ? (
        <>
          {actionMessage ? (
            <SuccessMessage message={actionMessage} />
          ) : null}
          {actionMessage ? (
            <Button title={t("finance.edit.undo")} variant="tonal" onPress={() => void undo()} />
          ) : null}

          <ErrorMessage
            message={actionError ? errorDescriptorText(actionError, t, t("errors.status.0")) : null}
          />

          {!editable ? (
            <InlineBanner
              message={`${t("finance.edit.readOnlyTitle")}. ${t("finance.edit.readOnlyBody")}`}
            />
          ) : null}

          {!online ? <InlineBanner tone="error" message={t("finance.offline.editBlocked")} /> : null}

          {deleted ? null : (
            <MovementForm
              key={movement.id}
              currency={currency}
              initial={movement}
              readOnly={!canEditNow}
              onSaved={() => router.replace("/movements")}
              onCancel={() => router.replace("/movements")}
            />
          )}

          {canManage ? (
            <Card>
              <View style={styles.deleteRow}>
                <View style={styles.deleteCopy}>
                  <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>
                    {t("finance.edit.delete")}
                  </Text>
                  <Text style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}>
                    {movement.category.nombre} · {formatMoney(movement.monto, currency, formatLocale)}{" "}
                    · {formatDate(`${movement.fecha}T00:00:00`, formatLocale)}
                  </Text>
                </View>
              </View>
              <Button
                title={t("finance.edit.delete")}
                variant="danger"
                disabled={deleted || !online}
                onPress={() => setConfirmingDelete(true)}
              />
            </Card>
          ) : null}

          <Dialog
            open={confirmingDelete}
            title={`${t("finance.edit.delete")}: ${movement.category.nombre}`}
            onClose={() => setConfirmingDelete(false)}
            closeLabel={t("common.cancel")}
          >
            <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
              {t("finance.edit.confirmDelete")}
            </Text>
            <Button
              title={t("finance.edit.delete")}
              variant="danger"
              loading={deleting}
              disabled={deleting}
              onPress={() => void remove()}
            />
          </Dialog>
        </>
      ) : null}
    </Page>
  );
}

const styles = StyleSheet.create({
  deleteRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[3],
  },
  deleteCopy: {
    flex: 1,
    minWidth: "50%",
    gap: spacing[1],
  },
});