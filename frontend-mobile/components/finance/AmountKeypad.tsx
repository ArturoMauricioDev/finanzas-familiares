import { Delete } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";

import { useTheme } from "../providers/ThemeProvider";
import { shape, spacing, touchTarget } from "../../lib/generated/tokens";
import {
  appendDigit,
  appendOperator,
  backspace,
  evaluateExpression,
  formatExpression,
  hasPendingOperation,
} from "../../lib/finance/money";
import { typeStyle } from "../../lib/ui-styles";

export interface AmountKeypadProps {
  expression: string;
  onChange: (expression: string) => void;
  onConfirm: () => void;
  currency: string;
  locale?: string;
  label: string;
  equalsLabel: string;
  confirmLabel: string;
  clearLabel: string;
  disabled?: boolean;
  confirmDisabled?: boolean;
}

const DIGITS = ["7", "8", "9", "4", "5", "6", "1", "2", "3"];

function KeyButton({
  children,
  onPress,
  label,
  disabled,
  tone = "default",
  grow = 1,
}: {
  children: React.ReactNode;
  onPress: () => void;
  label: string;
  disabled?: boolean;
  tone?: "default" | "operator" | "confirm";
  grow?: number;
}) {
  const { colors } = useTheme();
  const palette = {
    default: { background: colors.surfaceContainerHigh, text: colors.onSurface },
    operator: { background: colors.secondaryContainer, text: colors.onSecondaryContainer },
    confirm: { background: colors.primary, text: colors.onPrimary },
  }[tone];

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        {
          flexGrow: grow,
          flexBasis: 0,
          backgroundColor: palette.background,
          opacity: disabled ? 0.45 : pressed ? 0.85 : 1,
        },
      ]}
    >
      <View style={styles.keyContent}>{children}</View>
    </Pressable>
  );
}

export function AmountKeypad({
  expression,
  onChange,
  onConfirm,
  currency,
  locale = "es",
  label,
  equalsLabel,
  confirmLabel,
  clearLabel,
  disabled = false,
  confirmDisabled = false,
}: AmountKeypadProps) {
  const { colors } = useTheme();
  const pending = hasPendingOperation(expression);
  const actionLabel = pending ? equalsLabel : confirmLabel;
  const actionSymbol = pending ? "=" : "✓";

  const handleAction = () => {
    if (pending) {
      onChange(String(evaluateExpression(expression)));
      return;
    }
    onConfirm();
  };

  return (
    <View style={styles.root}>
      <View
        accessible
        accessibilityLabel={`${label}: ${formatExpression(expression, currency, locale)}`}
        style={[
          styles.display,
          { borderColor: colors.outlineVariant, backgroundColor: colors.surfaceContainerLow },
        ]}
      >
        <Text
          accessibilityLiveRegion="polite"
          style={[typeStyle("headlineMedium"), styles.amount, { color: colors.onSurface }]}
        >
          {formatExpression(expression, currency, locale)}
        </Text>
        <Text
          accessible={false}
          style={[typeStyle("labelSmall"), styles.raw, { color: colors.onSurfaceVariant }]}
        >
          {expression || "0"}
        </Text>
      </View>

      <View style={styles.pad}>
        <View style={styles.row}>
          {DIGITS.slice(0, 3).map((digit) => (
            <KeyButton
              key={digit}
              label={digit}
              disabled={disabled}
              onPress={() => onChange(appendDigit(expression, digit))}
            >
              <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>{digit}</Text>
            </KeyButton>
          ))}
          <KeyButton
            label={clearLabel}
            disabled={disabled || expression.length === 0}
            onPress={() => onChange(backspace(expression))}
          >
            <Delete color={colors.onSurface} size={20} />
          </KeyButton>
        </View>

        <View style={styles.row}>
          {DIGITS.slice(3, 6).map((digit) => (
            <KeyButton
              key={digit}
              label={digit}
              disabled={disabled}
              onPress={() => onChange(appendDigit(expression, digit))}
            >
              <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>{digit}</Text>
            </KeyButton>
          ))}
          <KeyButton
            label="+"
            tone="operator"
            disabled={disabled || expression.length === 0}
            onPress={() => onChange(appendOperator(expression, "+"))}
          >
            <Text style={[typeStyle("titleMedium"), { color: colors.onSecondaryContainer }]}>
              +
            </Text>
          </KeyButton>
        </View>

        <View style={styles.row}>
          {DIGITS.slice(6, 9).map((digit) => (
            <KeyButton
              key={digit}
              label={digit}
              disabled={disabled}
              onPress={() => onChange(appendDigit(expression, digit))}
            >
              <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>{digit}</Text>
            </KeyButton>
          ))}
          <KeyButton
            label="-"
            tone="operator"
            disabled={disabled || expression.length === 0}
            onPress={() => onChange(appendOperator(expression, "-"))}
          >
            <Text style={[typeStyle("titleMedium"), { color: colors.onSecondaryContainer }]}>
              −
            </Text>
          </KeyButton>
        </View>

        <View style={styles.row}>
          <KeyButton
            label="0"
            disabled={disabled}
            onPress={() => onChange(appendDigit(expression, "0"))}
          >
            <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>0</Text>
          </KeyButton>
          <KeyButton
            label="."
            disabled={disabled}
            onPress={() => onChange(appendDigit(expression, "."))}
          >
            <Text style={[typeStyle("titleMedium"), { color: colors.onSurface }]}>.</Text>
          </KeyButton>
          <KeyButton
            label={actionLabel}
            tone="confirm"
            grow={2}
            disabled={disabled || (!pending && confirmDisabled)}
            onPress={handleAction}
          >
            <Text style={[typeStyle("titleMedium"), { color: colors.onPrimary }]}>
              {actionSymbol}
            </Text>
          </KeyButton>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: spacing[3],
  },
  display: {
    borderWidth: 1,
    borderRadius: shape.md,
    paddingHorizontal: spacing[4],
    paddingVertical: spacing[3],
    alignItems: "flex-end",
    gap: spacing[1],
  },
  amount: {
    textAlign: "right",
  },
  raw: {
    textAlign: "right",
  },
  pad: {
    gap: spacing[2],
  },
  row: {
    flexDirection: "row",
    gap: spacing[2],
  },
  key: {
    minHeight: touchTarget.min,
    borderRadius: shape.md,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing[2],
  },
  keyContent: {
    alignItems: "center",
    justifyContent: "center",
  },
});