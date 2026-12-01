import { useState } from "react";
import { StyleSheet, Text, View } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { formatDate } from "../../lib/format";
import { formatInvitationCode, type InvitationStatus } from "../../lib/invitation";
import { shape, spacing } from "../../lib/generated/tokens";
import { typeStyle } from "../../lib/ui-styles";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { ErrorMessage } from "../ui/InlineBanner";

export interface InviteCodeProps {
  code: string;
  roleLabel?: string;
  expiresAt: string;
  daysRemaining: number;
  status?: InvitationStatus;
  onCopy: () => void | Promise<void>;
  onShare?: () => void | Promise<void>;
  onCancel?: () => void;
  cancelLoading?: boolean;
  loading?: boolean;
  error?: string | null;
}

export function InviteCode({
  code,
  roleLabel,
  expiresAt,
  daysRemaining,
  status = "active",
  onCopy,
  onShare,
  onCancel,
  cancelLoading = false,
  loading = false,
  error,
}: InviteCodeProps) {
  const { formatLocale, t } = useI18n();
  const { colors } = useTheme();
  const [copied, setCopied] = useState(false);
  const active = status === "active";
  const statusLabel =
    status === "used"
      ? t("family.invitationStatusUsed")
      : status === "expired"
        ? t("family.invitationStatusExpired")
        : t("family.invitationStatusActive");
  const statusTone = status === "active" ? "success" : status === "used" ? "warning" : "danger";

  const copy = async () => {
    await onCopy();
    setCopied(true);
  };

  return (
    <View style={[styles.root, { backgroundColor: colors.surfaceContainerHigh }]}>
      <View style={styles.header}>
        <Text style={[typeStyle("labelLarge"), { color: colors.onSurface }]}>
          {t("family.invitationCode")}
        </Text>
        <Badge label={statusLabel} tone={statusTone} />
      </View>

      <Text
        selectable
        accessibilityLabel={`${t("family.invitationCode")}: ${formatInvitationCode(code)}`}
        style={[typeStyle("headlineSmall"), styles.code, { color: colors.onSurface }]}
      >
        {formatInvitationCode(code)}
      </Text>

      {roleLabel ? (
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurface }]}>
          {t("family.invitationFor", { role: roleLabel })}
        </Text>
      ) : null}

      <Text
        accessibilityHint={t("family.invitationSingleUse")}
        style={[typeStyle("bodySmall"), { color: colors.onSurfaceVariant }]}
      >
        {t(
          daysRemaining === 1
            ? "family.invitationExpiresOne"
            : "family.invitationExpires",
          {
            date: formatDate(expiresAt, formatLocale),
            days: daysRemaining,
          },
        )}
        {" · "}
        {t("family.invitationSingleUse")}
      </Text>

      <ErrorMessage message={error} />
      {copied ? (
        <Text accessibilityLiveRegion="polite" style={[typeStyle("bodySmall"), { color: colors.success }]}>
          {t("common.copiedCode")}
        </Text>
      ) : null}

      {active ? (
        <View style={styles.actions}>
          <Button
            title={t("common.copyCode")}
            variant="secondary"
            loading={loading}
            onPress={() => void copy()}
          />
          {onShare ? (
            <Button title={t("common.shareCode")} variant="text" onPress={() => void onShare()} />
          ) : null}
          {onCancel ? (
            <Button
              title={t("family.deleteInvitationCode")}
              variant="danger"
              loading={cancelLoading}
              onPress={onCancel}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    borderRadius: shape.sm,
    padding: spacing[4],
    gap: spacing[3],
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing[2],
  },
  code: {
    letterSpacing: 2,
  },
  actions: {
    alignItems: "stretch",
    gap: spacing[2],
  },
});
