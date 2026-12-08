import { useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import FormTextField from "@/components/common/FormTextField";
import ResponsiveDialog from "@/components/common/ResponsiveDialog";
import SubmitButton from "@/components/common/SubmitButton";
import { Button } from "@/components/ui/button";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useUpdateUserMutation from "@/hooks/mutations/useUpdateUserMutation";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { profileInfoSchema } from "@/lib/validation/schemas";
import type { User } from "@/types/api";

type ProfileInfoValues = z.infer<typeof profileInfoSchema>;

const FORM_ID = "profil-podaci";

type ProfileInfoDialogProps = {
  user: User;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const ProfileInfoDialog = ({
  user,
  open,
  onOpenChange,
}: ProfileInfoDialogProps) => {
  const { mutateAsync: updateUser } = useUpdateUserMutation();
  // Forma prati sačuvane podatke: posle izmene (ponovo učitan korisnik) prikazuje nove vrednosti
  const values = useMemo(
    () => ({ username: user.username, email: user.email }),
    [user.username, user.email],
  );
  const form = useForm<ProfileInfoValues>({
    resolver: zodResolver(profileInfoSchema),
    values,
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

  const onSubmit = async (input: ProfileInfoValues) => {
    let updated: User;
    try {
      updated = await updateUser({ id: user.id, input });
    } catch (error) {
      // Zauzeto korisničko ime ili email stižu uz polja; neuspelo slanje linka (EMAIL_UNAVAILABLE) i
      // previše izmena adrese (THROTTLED) ispod forme, sa porukom sa BE-a
      applyApiErrors(form.setError, error, {
        fields: ["username", "email"],
        fallback: "Podaci nisu promenjeni, pokušajte ponovo.",
      });
      return;
    }
    onOpenChange(false);
    // Nova adresa zamenjuje staru tek posle potvrde linkom
    toast.success(
      updated.pendingEmail
        ? `Poslali smo link za potvrdu na ${updated.pendingEmail}. Email će se promeniti kada ga otvorite.`
        : "Podaci su uspešno promenjeni.",
    );
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Izmena podataka"
      description="Korisničko ime se koristi za prijavu."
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
            Sačuvaj
          </SubmitButton>
        </>
      }
    >
      <form id={FORM_ID} noValidate onSubmit={form.handleSubmit(onSubmit)}>
        <FieldGroup>
          <FormTextField
            control={form.control}
            name="username"
            id="profil-korisnicko-ime"
            label="Korisničko ime"
            description="Najmanje 3 znaka, od toga bar jedno slovo."
            autoComplete="username"
          />
          <FormTextField
            control={form.control}
            name="email"
            id="profil-email"
            type="email"
            label="Email"
            description="Nova adresa važi kada je potvrdite linkom koji ćemo poslati na nju."
            autoComplete="email"
          />
          <FieldError errors={[errors.root?.serverError]} />
        </FieldGroup>
      </form>
    </ResponsiveDialog>
  );
};

export default ProfileInfoDialog;
