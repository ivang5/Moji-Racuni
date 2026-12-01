import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import type { z } from "zod";
import FormTextField from "@/components/common/FormTextField";
import SubmitButton from "@/components/common/SubmitButton";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useAuth from "@/hooks/useAuth";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { PASSWORD_RULES, registrationSchema } from "@/lib/validation/schemas";

type RegistrationValues = z.infer<typeof registrationSchema>;

type RegistrationFormProps = {
  /** Nalog je napravljen, ali prijava posle registracije nije uspela. */
  onRegisteredWithoutLogin: (username: string) => void;
};

const RegistrationForm = ({
  onRegisteredWithoutLogin,
}: RegistrationFormProps) => {
  const { register } = useAuth();
  const form = useForm<RegistrationValues>({
    resolver: zodResolver(registrationSchema),
    defaultValues: {
      email: "",
      username: "",
      password: "",
      passwordRepeat: "",
    },
  });
  const { isSubmitting, errors } = form.formState;

  const onSubmit = async ({
    email,
    username,
    password,
  }: RegistrationValues) => {
    let loggedIn: boolean;
    try {
      // Ponovljena lozinka se proverava samo na FE-u
      ({ loggedIn } = await register({ email, username, password }));
    } catch (error) {
      // Zauzeto korisničko ime ili email i pravila za lozinku stižu uz polja
      applyApiErrors(form.setError, error, {
        fields: ["email", "username", "password"],
        fallback:
          "Izvinjavamo se, došlo je do greške, pokušajte ponovo za nekoliko minuta.",
      });
      return;
    }

    if (loggedIn) {
      toast.success("Nalog je kreiran. Dobro došli!");
    } else {
      toast.success("Nalog je kreiran. Prijavite se.");
      onRegisteredWithoutLogin(username);
    }
  };

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <FieldGroup>
        <FormTextField
          control={form.control}
          name="email"
          id="registracija-email"
          type="email"
          label="Email"
          autoComplete="email"
        />
        <FormTextField
          control={form.control}
          name="username"
          id="registracija-korisnicko-ime"
          label="Korisničko ime"
          description="Najmanje 3 znaka, od toga bar jedno slovo."
          autoComplete="username"
        />
        <FormTextField
          control={form.control}
          name="password"
          id="registracija-lozinka"
          type="password"
          label="Lozinka"
          description={PASSWORD_RULES}
          autoComplete="new-password"
        />
        <FormTextField
          control={form.control}
          name="passwordRepeat"
          id="registracija-ponovljena-lozinka"
          type="password"
          label="Ponovite lozinku"
          autoComplete="new-password"
        />
        <FieldError errors={[errors.root?.serverError]} />
        <SubmitButton pending={isSubmitting} size="lg" className="w-full">
          Registruj se
        </SubmitButton>
      </FieldGroup>
    </form>
  );
};

export default RegistrationForm;
