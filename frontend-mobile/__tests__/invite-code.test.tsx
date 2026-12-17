import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { StyleSheet } from "react-native";

import { InviteCode } from "../components/family/InviteCode";
import { Badge } from "../components/ui/Badge";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("expo-localization", () => ({
  getLocales: () => [{ languageCode: "es", regionCode: "ES" }],
}));

const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

describe("mobile InviteCode", () => {
  it("shows only the grouped code and its single-use expiry", async () => {
    await renderWithProviders(
      <InviteCode
        code="ABCD1234"
        expiresAt={expiresAt}
        daysRemaining={7}
        onCopy={jest.fn()}
        onShare={jest.fn()}
      />,
    );

    expect(screen.getByText("ABCD-1234")).toBeTruthy();
    expect(screen.getByText(/un solo uso/i)).toBeTruthy();
    expect(screen.queryByText(/https?:\/\//)).toBeNull();
  });

  it("uses the singular form when one day remains", async () => {
    await renderWithProviders(
      <InviteCode code="ABCD1234" expiresAt={expiresAt} daysRemaining={1} onCopy={jest.fn()} />,
    );

    expect(screen.getByText(/1 día restante/)).toBeTruthy();
    expect(screen.queryByText(/1 días restantes/)).toBeNull();
  });

  it("copies the complete code and announces success", async () => {
    const onCopy = jest.fn();
    await renderWithProviders(
      <InviteCode code="ABCD1234" expiresAt={expiresAt} daysRemaining={7} onCopy={onCopy} />,
    );

    await fireEvent.press(screen.getByRole("button", { name: "Copiar código" }));

    expect(onCopy).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.getByText("Código copiado al portapapeles.")).toBeTruthy(),
    );
  });

  it("does not allow reusing a used code", async () => {
    await renderWithProviders(
      <InviteCode
        code="ABCD1234"
        expiresAt={expiresAt}
        daysRemaining={0}
        status="used"
        onCopy={jest.fn()}
      />,
    );

    expect(screen.getByText("Usada")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Copiar código" })).toBeNull();
  });

  it("shows copy, share and the top-right delete action", async () => {
    const onCancel = jest.fn();
    await renderWithProviders(
      <InviteCode
        code="ABCD1234"
        expiresAt={expiresAt}
        daysRemaining={7}
        onCopy={jest.fn()}
        onShare={jest.fn()}
        onCancel={onCancel}
      />,
    );

    expect(screen.getByRole("button", { name: "Copiar código" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Compartir código" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancelar invitación" })).toBeNull();

    await fireEvent.press(screen.getByRole("button", { name: "Eliminar código" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("hides the delete action when the invitation is not pending", async () => {
    await renderWithProviders(
      <InviteCode
        code="ABCD1234"
        expiresAt={expiresAt}
        daysRemaining={0}
        status="expired"
        onCopy={jest.fn()}
        onCancel={jest.fn()}
      />,
    );

    expect(screen.queryByRole("button", { name: "Eliminar código" })).toBeNull();
  });

  it("centers the title, status badge and delete action on one line and truncates the title", async () => {
    await renderWithProviders(
      <InviteCode
        code="ABCD1234"
        expiresAt={expiresAt}
        daysRemaining={7}
        onCopy={jest.fn()}
        onCancel={jest.fn()}
      />,
    );

    const title = screen.getByText("Código de invitación");
    const header = title.parent;
    const badge = screen.getByText("Activa");
    const badgeVisual = badge.parent;
    const badgeWrapper = badgeVisual?.parent;
    const actions = badgeWrapper?.parent;
    const cancel = screen.getByRole("button", { name: "Eliminar código" });

    expect(title.props.numberOfLines).toBe(1);
    expect(title.props.ellipsizeMode).toBe("tail");
    expect(StyleSheet.flatten(title.props.style)).toMatchObject({ flex: 1, minWidth: 0 });
    expect(StyleSheet.flatten(header?.props.style)).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
    });
    expect(StyleSheet.flatten(badgeWrapper?.props.style)).toMatchObject({
      alignItems: "center",
      justifyContent: "center",
    });
    expect(StyleSheet.flatten(actions?.props.style)).toMatchObject({
      flexDirection: "row",
      alignItems: "center",
      flexShrink: 0,
    });
    expect(actions?.parent).toBe(header);
    expect(cancel).toBeTruthy();
  });

  it("keeps the global Badge self-alignment unchanged", async () => {
    await renderWithProviders(<Badge label="Etiqueta" />);

    const badgeVisual = screen.getByText("Etiqueta").parent;
    expect(StyleSheet.flatten(badgeVisual?.props.style)).toMatchObject({
      alignSelf: "flex-start",
    });
  });
});