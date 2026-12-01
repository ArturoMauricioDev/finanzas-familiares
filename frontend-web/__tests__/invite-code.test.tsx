import { fireEvent, screen, waitFor } from "@testing-library/react";

import { InviteCode } from "@/components/family/InviteCode";

import { renderWithProviders } from "./helpers/renderWithProviders";

const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

describe("InviteCode", () => {
  it("shows only a normalized code with its single-use expiry", async () => {
    await renderWithProviders(
      <InviteCode
        code="ABCD1234"
        expiresAt={expiresAt}
        daysRemaining={7}
        onCopy={jest.fn()}
        onShare={jest.fn()}
      />,
    );

    expect(screen.getByText("ABCD-1234")).toBeInTheDocument();
    expect(screen.getByText(/un solo uso/i)).toBeInTheDocument();
    expect(screen.queryByText(/https?:\/\//)).not.toBeInTheDocument();
  });

  it("uses the singular form when one day remains", async () => {
    await renderWithProviders(
      <InviteCode code="ABCD1234" expiresAt={expiresAt} daysRemaining={1} onCopy={jest.fn()} />,
    );

    expect(screen.getByText(/1 día restante/)).toBeInTheDocument();
    expect(screen.queryByText(/1 días restantes/)).not.toBeInTheDocument();
  });

  it("copies the complete code and announces success", async () => {
    const onCopy = jest.fn();
    await renderWithProviders(
      <InviteCode code="ABCD1234" expiresAt={expiresAt} daysRemaining={7} onCopy={onCopy} />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Copiar código" }));

    expect(onCopy).toHaveBeenCalledTimes(1);
    await waitFor(() =>
      expect(screen.getByRole("status")).toHaveTextContent("Código copiado"),
    );
  });

  it("hides copy and share actions when the code is already used", async () => {
    await renderWithProviders(
      <InviteCode
        code="ABCD1234"
        expiresAt={expiresAt}
        daysRemaining={0}
        status="used"
        onCopy={jest.fn()}
        onShare={jest.fn()}
      />,
    );

    expect(screen.getByText("Usada")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copiar código" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Compartir código" })).not.toBeInTheDocument();
  });

  it("shows a cancel action for a pending invitation and calls onCancel", async () => {
    const onCancel = jest.fn();
    await renderWithProviders(
      <InviteCode
        code="ABCD1234"
        expiresAt={expiresAt}
        daysRemaining={7}
        onCopy={jest.fn()}
        onCancel={onCancel}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Cancelar invitación" }));

    expect(onCancel).toHaveBeenCalledTimes(1);
  });

  it("hides the cancel action when the invitation is not pending", async () => {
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

    expect(screen.queryByRole("button", { name: "Cancelar invitación" })).not.toBeInTheDocument();
  });
});