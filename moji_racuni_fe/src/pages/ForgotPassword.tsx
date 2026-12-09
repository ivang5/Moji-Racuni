import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, Navigate } from "react-router";
import { cn } from "cn";
import type { z } from "zod";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthStatus from "@/components/auth/AuthStatus";
import FormTextField from "@/components/common/FormTextField";
import SubmitButton from "@/components/common/SubmitButton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useRequestPasswordResetMutation from "@/hooks/mutations/useRequestPasswordResetMutation";
import useAuthUser from "@/hooks/useAuthUser";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { passwordResetRequestSchema } from "@/lib/validation/schemas";

type ForgotPasswordValues = z.infer<typeof passwordResetRequestSchema>;

const BACK_TO_LOGIN_CLASS = cn(
  buttonVariants({ variant: "link" }),
  "self-start px-0",
);

/** Zaboravljena lozinka (/zaboravljena-lozinka): link za novu lozinku na email adresu naloga. */
const ForgotPassword = () => {
  const { isAuthenticated } = useAuthUser();
  const { mutateAsync: requestReset } = useRequestPasswordResetMutation();
  const form = useForm<ForgotPasswordValues>({
    resolver: zodResolver(passwordResetRequestSchema),
    defaultValues: { email: "" },
  });
  const { isSubmitting, errors } = form.formState;
  // Adresa na koju je poslat zahtev; forma zadržava unetu adresu i kada se ponovo prikaže
  const [sentTo, setSentTo] = useState<string | null>(null);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  const onSubmit = async (values: ForgotPasswordValues) => {
    try {
      await requestReset(values);
    } catch (error) {
      applyApiErrors(form.setError, error, {
        fields: ["email"],
        fallback: "Link nije poslat, pokušajte ponovo.",
      });
      return;
    }
    setSentTo(values.email);
  };

  return (
    <AuthLayout>
      <Card className="w-full max-w-md">
        <CardContent>
          {sentTo ? (
            <AuthStatus
              title="Proverite email"
              description={
                <>
                  {/* BE odgovara isto i kada nalog ne postoji, pa ni poruka ne tvrdi da je link poslat */}
                  <p>
                    Ako postoji nalog sa adresom{" "}
                    <strong className="font-medium break-all text-foreground">
                      {sentTo}
                    </strong>
                    , poslali smo na nju link za novu lozinku.
                  </p>
                  <p>
                    Ne vidite poruku? Proverite folder za neželjenu poštu ili
                    pošaljite zahtev ponovo za minut.
                  </p>
                </>
              }
            >
              <Button
                variant="outline"
                className="self-start"
                onClick={() => setSentTo(null)}
              >
                Pošalji ponovo
              </Button>
              <Link to="/prijava" className={BACK_TO_LOGIN_CLASS}>
                Nazad na prijavu
              </Link>
            </AuthStatus>
          ) : (
            <div className="flex flex-col gap-6">
              <div className="flex flex-col gap-1">
                <h2 className="font-heading text-lg font-semibold">
                  Zaboravljena lozinka
                </h2>
                <p className="text-muted-foreground">
                  Unesite email adresu naloga i poslaćemo vam link za novu
                  lozinku.
                </p>
              </div>
              <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
                <FieldGroup>
                  <FormTextField
                    control={form.control}
                    name="email"
                    id="zaboravljena-lozinka-email"
                    type="email"
                    label="Email adresa"
                    autoComplete="email"
                    autoFocus
                  />
                  <FieldError errors={[errors.root?.serverError]} />
                  <SubmitButton
                    pending={isSubmitting}
                    size="lg"
                    className="w-full"
                  >
                    Pošalji link
                  </SubmitButton>
                </FieldGroup>
              </form>
              <Link to="/prijava" className={BACK_TO_LOGIN_CLASS}>
                Nazad na prijavu
              </Link>
            </div>
          )}
        </CardContent>
      </Card>
    </AuthLayout>
  );
};

export default ForgotPassword;
