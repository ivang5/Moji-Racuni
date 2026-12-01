import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import FormTextField from "@/components/common/FormTextField";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import SubmitButton from "@/components/common/SubmitButton";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useUpdateUserPasswordMutation from "@/hooks/mutations/useUpdateUserPasswordMutation";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { PASSWORD_RULES, passwordChangeSchema } from "@/lib/validation/schemas";
import type { User } from "@/types/api";

type PasswordChangeValues = z.infer<typeof passwordChangeSchema>;

const FORM_ID = "profil-lozinka";

const EMPTY_VALUES: PasswordChangeValues = {
  currentPassword: "",
  password: "",
  passwordRepeat: "",
};

type PasswordChangeDialogProps = {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const PasswordChangeDialog = ({
  user,
  open,
  onOpenChange,
}: PasswordChangeDialogProps) => {
  const { mutateAsync: updatePassword } = useUpdateUserPasswordMutation();
  const form = useForm<PasswordChangeValues>({
    resolver: zodResolver(passwordChangeSchema),
    defaultValues: EMPTY_VALUES,
  });
  const { isSubmitting, errors } = form.formState;

  const handleOpenChange = (nextOpen: boolean) => {
    if (isSubmitting) {
      return;
    }
    if (!nextOpen) {
      form.reset();
    }
    onOpenChange(nextOpen);
  };

  const onSubmit = async ({
    currentPassword,
    password,
  }: PasswordChangeValues) => {
    try {
      // Ponovljena lozinka se proverava samo na FE-u; mutacija čuva nov par tokena
      await updatePassword({
        id: user.id,
        input: { currentPassword, password },
      });
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["currentPassword", "password"],
        fallback: "Došlo je do greške, pokušajte ponovo za nekoliko minuta.",
      });
      return;
    }
    form.reset();
    onOpenChange(false);
    toast.success("Lozinka je uspešno promenjena.");
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Promena lozinke"
      description="Posle promene lozinke bićete odjavljeni sa ostalih uređaja."
      footer={
        <>
          <Button
            variant="outline"
            disabled={isSubmitting}
            onClick={() => handleOpenChange(false)}
          >
            Odustani
          </Button>
          <SubmitButton form={FORM_ID} pending={isSubmitting}>
            Promeni lozinku
          </SubmitButton>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={form.handleSubmit(onSubmit)}>
        {/* Menadžer lozinki tako zna za koji nalog čuva novu lozinku */}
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
            name="currentPassword"
            id="profil-trenutna-lozinka"
            type="password"
            label="Trenutna lozinka"
            autoComplete="current-password"
          />
          <FormTextField
            control={form.control}
            name="password"
            id="profil-nova-lozinka"
            type="password"
            label="Nova lozinka"
            description={PASSWORD_RULES}
            autoComplete="new-password"
          />
          <FormTextField
            control={form.control}
            name="passwordRepeat"
            id="profil-ponovljena-lozinka"
            type="password"
            label="Ponovite novu lozinku"
            autoComplete="new-password"
          />
          <FieldError errors={[errors.root?.serverError]} />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
};

export default PasswordChangeDialog;
