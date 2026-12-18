import { Text } from "react-native";

import { useI18n } from "../providers/LocaleProvider";
import { useTheme } from "../providers/ThemeProvider";
import { Button, Card, Dialog, ErrorMessage, SuccessMessage } from "../ui";
import { typeStyle } from "../../lib/ui-styles";
import { AmountKeypad } from "./AmountKeypad";

export interface MovementStepAmountProps {
  expression: string;
  currency: string;
  locale: string;
  amountError: string | null;
  saveError: string | null;
  success: string | null;
  duplicate: boolean;
  saving: boolean;
  readOnly: boolean;
  onChange: (expression: string) => void;
  onConfirm: () => void;
  onBack: () => void;
  onDuplicateCancel: () => void;
  onDuplicateContinue: () => void;
}

/**
 * Step 3 of the movement wizard. The keypad button is the only save action:
 * `=` resolves a pending operation and `✓` saves the movement.
 */
export function MovementStepAmount({
  expression,
  currency,
  locale,
  amountError,
  saveError,
  success,
  duplicate,
  saving,
  readOnly,
  onChange,
  onConfirm,
  onBack,
  onDuplicateCancel,
  onDuplicateContinue,
}: MovementStepAmountProps) {
  const { t } = useI18n();
  const { colors } = useTheme();

  return (
    <Card>
      <Text
        accessibilityRole="header"
        style={[typeStyle("titleLarge"), { color: colors.onSurface }]}
      >
        {t("finance.new.steps.amount")}
      </Text>

      <AmountKeypad
        expression={expression}
        onChange={onChange}
        onConfirm={onConfirm}
        currency={currency}
        locale={locale}
        label={t("finance.new.calculator.label")}
        equalsLabel={t("finance.new.calculator.equals")}
        confirmLabel={t("finance.new.calculator.confirm")}
        clearLabel={t("finance.new.calculator.clear")}
        disabled={saving || readOnly}
      />

      {amountError ? <ErrorMessage message={amountError} /> : null}
      <SuccessMessage message={success} />
      <ErrorMessage message={saveError} />

      <Button title={t("finance.new.back")} variant="text" onPress={onBack} disabled={saving} />

      <Dialog
        open={duplicate}
        title={t("finance.new.duplicate.title")}
        onClose={onDuplicateCancel}
        closeLabel={t("finance.new.duplicate.cancel")}
      >
        <Text style={[typeStyle("bodyMedium"), { color: colors.onSurfaceVariant }]}>
          {t("finance.new.duplicate.body")}
        </Text>
        <Button
          title={t("finance.new.duplicate.continue")}
          loading={saving}
          disabled={saving}
          onPress={onDuplicateContinue}
        />
      </Dialog>
    </Card>
  );
}