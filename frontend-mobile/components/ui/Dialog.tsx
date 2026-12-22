import type { ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";

import { useTheme } from "../providers/ThemeProvider";
import { shape, spacing } from "../../lib/generated/tokens";
import { typeStyle } from "../../lib/ui-styles";
import { useReducedMotion } from "../../lib/use-reduced-motion";
import { Button } from "./Button";

export function Dialog({
  open,
  title,
  children,
  onClose,
  closeLabel,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  onClose: () => void;
  closeLabel: string;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const { height } = useWindowDimensions();
  const maxPanelHeight = Math.max(height - spacing[8], spacing[16]);
  return (
    <Modal
      visible={open}
      transparent
      animationType={reducedMotion ? "none" : "fade"}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.backdrop}
      >
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: colors.scrim, opacity: 0.4 }]}
        />
        <View
          accessibilityViewIsModal
          style={[
            styles.panel,
            {
              maxHeight: maxPanelHeight,
              backgroundColor: colors.surface,
              borderColor: colors.outlineVariant,
            },
          ]}
        >
          <Text accessibilityRole="header" style={[typeStyle("titleLarge"), { color: colors.onSurface }]}>
            {title}
          </Text>
          <ScrollView
            style={styles.body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
          <View style={styles.actions}>
            <Button title={closeLabel} variant="text" onPress={onClose} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: "center",
    padding: spacing[4],
  },
  panel: {
    flexShrink: 1,
    borderRadius: shape.lg,
    borderWidth: 1,
    padding: spacing[5],
    gap: spacing[4],
  },
  body: {
    flexShrink: 1,
  },
  actions: {
    alignItems: "flex-end",
  },
});
