import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import type { z } from "zod";
import FormTextField from "@/components/common/FormTextField";
import SubmitButton from "@/components/common/SubmitButton";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useAuth from "@/hooks/useAuth";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { loginSchema } from "@/lib/validation/schemas";

type LoginValues = z.infer<typeof loginSchema>;

type LoginFormProps = {
  /** Popunjeno korisničko ime (npr. posle registracije); fokus tada ide na lozinku. */
  defaultUsername?: string;
  autoFocus?: boolean;
};

const LoginForm = ({
  defaultUsername = "",
  autoFocus = false,
}: LoginFormProps) => {
  const { login } = useAuth();
  const form = useForm<LoginValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { username: defaultUsername, password: "" },
  });
  const { isSubmitting, errors } = form.formState;

  const onSubmit = async (values: LoginValues) => {
    try {
      // Posle uspešne prijave stranica /prijava preusmerava dalje
      await login(values);
    } catch (error) {
      // 401: ista poruka sa BE-a za nepostojeće ime i pogrešnu lozinku; 429: poruka sa vremenom čekanja
      applyApiErrors(form.setError, error, {
        fields: ["username", "password"],
        fallback: "Došlo je do greške, pokušajte ponovo za nekoliko minuta.",
      });
    }
  };

  return (
    <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
      <FieldGroup>
        <FormTextField
          control={form.control}
          name="username"
          id="prijava-korisnicko-ime"
          label="Korisničko ime"
          autoComplete="username"
          autoFocus={autoFocus && !defaultUsername}
        />
        <FormTextField
          control={form.control}
          name="password"
          id="prijava-lozinka"
          type="password"
          label="Lozinka"
          autoComplete="current-password"
          autoFocus={autoFocus && Boolean(defaultUsername)}
        />
        <FieldError errors={[errors.root?.serverError]} />
        <SubmitButton pending={isSubmitting} size="lg" className="w-full">
          Prijavi se
        </SubmitButton>
      </FieldGroup>
    </form>
  );
};

export default LoginForm;
