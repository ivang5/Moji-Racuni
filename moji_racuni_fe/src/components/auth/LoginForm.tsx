import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { MailWarningIcon } from "lucide-react";
import { useForm } from "react-hook-form";
import { Link } from "react-router";
import { cn } from "cn";
import type { z } from "zod";
import { ApiError } from "@/api/errors";
import ResendVerificationButton from "@/components/auth/ResendVerificationButton";
import FormTextField from "@/components/common/FormTextField";
import SubmitButton from "@/components/common/SubmitButton";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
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
  // Korisničko ime naloga sa nepotvrđenom email adresom (BE to kaže samo uz tačnu lozinku)
  const [unverifiedUsername, setUnverifiedUsername] = useState<string | null>(
    null,
  );

  const onSubmit = async (values: LoginValues) => {
    setUnverifiedUsername(null);
    try {
      // Posle uspešne prijave stranica preusmerava dalje (vidi Login i EmailVerification)
      await login(values);
    } catch (error) {
      if (error instanceof ApiError && error.code === "EMAIL_NOT_VERIFIED") {
        setUnverifiedUsername(values.username);
        return;
      }
      // 401: ista poruka sa BE-a za nepostojeće ime i pogrešnu lozinku; 429: poruka sa vremenom čekanja
      applyApiErrors(form.setError, error, {
        fields: ["username", "password"],
        fallback: "Došlo je do greške, pokušajte ponovo za nekoliko minuta.",
      });
    }
  };

  return (
    <>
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
      {/* Van forme: dugme za nov link ne sme da pošalje formu za prijavu */}
      {unverifiedUsername && (
        <Alert>
          <MailWarningIcon />
          <AlertTitle>Email adresa nije potvrđena</AlertTitle>
          <AlertDescription className="flex flex-col gap-3">
            <p>
              Otvorite link koji smo poslali na email adresu naloga, pa se
              prijavite.
            </p>
            <ResendVerificationButton
              input={{ username: unverifiedUsername }}
              sentMessage="Poslali smo nov link na email adresu naloga."
            />
          </AlertDescription>
        </Alert>
      )}
      <Link
        to="/zaboravljena-lozinka"
        className={cn(buttonVariants({ variant: "link" }), "self-center")}
      >
        Zaboravili ste lozinku?
      </Link>
    </>
  );
};

export default LoginForm;
