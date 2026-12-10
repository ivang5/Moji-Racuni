import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Trash2Icon } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import FormTextField from "@/components/common/FormTextField";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useDeleteAccountMutation from "@/hooks/mutations/useDeleteAccountMutation";
import useAuth from "@/hooks/useAuth";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { accountDeleteSchema } from "@/lib/validation/schemas";
import type { User } from "@/types/api";

type AccountDeleteValues = z.infer<typeof accountDeleteSchema>;

const FORM_ID = "profil-brisanje-naloga";

/** Dugme „Obriši nalog” i potvrda lozinkom; posle brisanja odjava i prijava. */
const DeleteAccountDialog = ({ user }: { user: User }) => {
  const { logout } = useAuth();
  const { mutateAsync: deleteAccount } = useDeleteAccountMutation();
  const [open, setOpen] = useState(false);
  const form = useForm<AccountDeleteValues>({
    resolver: zodResolver(accountDeleteSchema),
    defaultValues: { password: "" },
  });
  const { isSubmitting, errors } = form.formState;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      form.reset();
    }
    setOpen(nextOpen);
  };

  const onSubmit = async (values: AccountDeleteValues) => {
    try {
      await deleteAccount({ id: user.id, input: values });
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["password"],
        fallback: "Nalog nije obrisan, pokušajte ponovo za nekoliko minuta.",
      });
      return;
    }
    // BE je obrisao i tokene naloga, pa se refresh token ne šalje na crnu listu
    logout({ revoke: false });
    toast.success("Nalog i svi vaši podaci su obrisani.");
  };

  return (
    <ConfirmDialog
      open={open}
      onOpenChange={handleOpenChange}
      trigger={
        <Button variant="destructive">
          <Trash2Icon data-icon="inline-start" />
          Obriši nalog
        </Button>
      }
      title="Obrisati nalog?"
      description="Nalog, svi računi sa stavkama, prijave i tipovi preduzeća biće trajno obrisani. Brisanje ne može da se poništi."
      confirmLabel="Obriši nalog"
      destructive
      pending={isSubmitting}
      form={FORM_ID}
    >
      <form id={FORM_ID} noValidate onSubmit={form.handleSubmit(onSubmit)}>
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={user.username}
          readOnly
          hidden
        />
        <FieldGroup>
          <FormTextField
            control={form.control}
            name="password"
            id="brisanje-naloga-lozinka"
            type="password"
            label="Lozinka"
            description="Za potvrdu unesite lozinku naloga."
            autoComplete="current-password"
          />
          <FieldError errors={[errors.root?.serverError]} />
        </FieldGroup>
      </form>
    </ConfirmDialog>
  );
};

export default DeleteAccountDialog;
