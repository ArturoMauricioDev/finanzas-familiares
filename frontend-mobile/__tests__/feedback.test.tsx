import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { Text } from "react-native";

import { CategoryManagerDialog } from "../components/finance/CategoryManagerDialog";
import {
  Dialog,
  EmptyState,
  ErrorMessage,
  InlineBanner,
  Loading,
  SuccessMessage,
} from "../components/ui";

import { renderWithProviders } from "./helpers/renderWithProviders";

jest.mock("../lib/api", () => {
  const actual = jest.requireActual("../lib/api");
  return {
    ...actual,
    api: {
      ...actual.api,
      listCategories: jest.fn(async () => ({ items: [] })),
      createCategory: jest.fn(),
      updateCategory: jest.fn(),
      archiveCategory: jest.fn(),
    },
  };
});

describe("mobile feedback states", () => {
  it("announces errors and success through banners", async () => {
    await render(
      <>
        <ErrorMessage message="No pudimos cargar el grupo." />
        <SuccessMessage message="Invitación generada." />
        <InlineBanner message="Datos de demostración" tone="info" />
      </>,
    );

    expect(screen.getByRole("alert")).toBeTruthy();
    expect(screen.getByText("No pudimos cargar el grupo.")).toBeTruthy();
    expect(screen.getByText("Invitación generada.")).toBeTruthy();
    expect(screen.getByText("Datos de demostración")).toBeTruthy();
  });

  it("renders loading and empty states", async () => {
    await render(
      <>
        <Loading message="Cargando miembros" />
        <EmptyState title="Sin integrantes" description="Invita a tu familia." />
      </>,
    );

    expect(screen.getByRole("progressbar", { name: "Cargando miembros" })).toBeTruthy();
    expect(screen.getByText("Sin integrantes")).toBeTruthy();
  });

  it("confirms destructive actions through a modal dialog", async () => {
    const onClose = jest.fn();
    const onConfirm = jest.fn();

    await render(
      <Dialog open title="Dar de baja" onClose={onClose} closeLabel="Cancelar">
        <Text>¿Dar de baja a este miembro?</Text>
        <Text accessibilityRole="button" onPress={onConfirm}>
          Dar de baja
        </Text>
      </Dialog>,
    );

    expect(screen.getByText("¿Dar de baja a este miembro?")).toBeTruthy();
    await fireEvent.press(screen.getByRole("button", { name: "Cancelar" }));
    expect(onClose).toHaveBeenCalled();
    await fireEvent.press(screen.getByRole("button", { name: "Dar de baja" }));
    expect(onConfirm).toHaveBeenCalled();
  });

  it("keeps long dialog content scrollable and tappable with the keyboard open", async () => {
    await render(
      <Dialog open title="Categorías" onClose={jest.fn()} closeLabel="Cerrar">
        <Text>Formulario de categoría</Text>
      </Dialog>,
    );

    const tree = JSON.stringify(screen.toJSON());
    expect(tree).toContain("keyboardShouldPersistTaps");
    expect(screen.getByText("Formulario de categoría")).toBeTruthy();
  });

  it("keeps both category screens inside the scrollable keyboard-safe dialog", async () => {
    const first = await renderWithProviders(
      <CategoryManagerDialog
        open
        mode="create"
        tipo="expense"
        onClose={jest.fn()}
      />,
    );

    expect(screen.getByText("Guardar categoría")).toBeTruthy();
    let tree = JSON.stringify(screen.toJSON());
    expect(tree).toContain("keyboardShouldPersistTaps");
    expect(tree).toContain("keyboardDismissMode");
    first.unmount();

    await renderWithProviders(
      <CategoryManagerDialog
        open
        mode="settings"
        tipo="expense"
        onClose={jest.fn()}
      />,
    );

    await waitFor(() => expect(screen.getByText("No hay categorías todavía.")).toBeTruthy());
    tree = JSON.stringify(screen.toJSON());
    expect(tree).toContain("keyboardShouldPersistTaps");
    expect(tree).toContain("keyboardDismissMode");
  });
});