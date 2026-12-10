import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Button } from "@/components/ui/button";

const Example = ({
  onConfirm,
  pending = false,
}: {
  onConfirm: () => void;
  pending?: boolean;
}) => {
  const [open, setOpen] = useState(false);
  return (
    <ConfirmDialog
      trigger={<Button>Obriši račun</Button>}
      open={open}
      onOpenChange={setOpen}
      title="Obrisati račun?"
      description="Račun se trajno briše."
      confirmLabel="Obriši"
      destructive
      pending={pending}
      onConfirm={onConfirm}
    />
  );
};

describe("ConfirmDialog", () => {
  it("otvara se okidačem i poziva onConfirm", async () => {
    const onConfirm = vi.fn();
    render(<Example onConfirm={onConfirm} />);

    fireEvent.click(screen.getByRole("button", { name: "Obriši račun" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Obrisati račun?",
    });
    expect(dialog).toHaveAccessibleDescription("Račun se trajno briše.");

    fireEvent.click(screen.getByRole("button", { name: "Obriši" }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("dok je akcija u toku dugmad su onemogućena", async () => {
    render(<Example onConfirm={vi.fn()} pending />);

    fireEvent.click(screen.getByRole("button", { name: "Obriši račun" }));
    await screen.findByRole("alertdialog");

    expect(screen.getByRole("button", { name: "Obriši" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Odustani" })).toBeDisabled();
  });

  it("sa formom u sadržaju potvrda šalje formu", async () => {
    const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault());
    render(
      <ConfirmDialog
        trigger={<Button>Obriši nalog</Button>}
        title="Obrisati nalog?"
        confirmLabel="Potvrdi brisanje"
        destructive
        form="forma-potvrde"
      >
        <form id="forma-potvrde" onSubmit={onSubmit}>
          <label htmlFor="potvrda-lozinka">Lozinka</label>
          <input id="potvrda-lozinka" type="password" />
        </form>
      </ConfirmDialog>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Obriši nalog" }));
    const dialog = await screen.findByRole("alertdialog", {
      name: "Obrisati nalog?",
    });
    expect(screen.getByLabelText("Lozinka")).toBeInTheDocument();
    const confirm = screen.getByRole("button", { name: "Potvrdi brisanje" });
    expect(confirm).toHaveAttribute("type", "submit");
    fireEvent.click(confirm);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(dialog).toBeInTheDocument();
  });
});
