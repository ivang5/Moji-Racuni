import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, Navigate, useSearchParams } from "react-router";
import { cn } from "cn";
import { ApiError, errorMessage } from "@/api/errors";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthStatus from "@/components/auth/AuthStatus";
import LoginForm from "@/components/auth/LoginForm";
import ResendVerificationForm from "@/components/auth/ResendVerificationForm";
import { LoadingState } from "@/components/common/LoadingState";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import useVerifyEmailMutation from "@/hooks/mutations/useVerifyEmailMutation";
import useAuthUser from "@/hooks/useAuthUser";
import { NEW_USER_STATE } from "@/lib/authNavigation";
import type { EmailVerificationResult } from "@/types/api";

const SUCCESS_TITLES: Record<EmailVerificationResult["result"], string> = {
  verified: "Email adresa je potvrđena",
  already_verified: "Email adresa je već potvrđena",
  email_changed: "Nova email adresa je potvrđena",
};

const LinkProblem = ({ title, reason }: { title: string; reason: string }) => (
  <AuthStatus
    key={title}
    title={title}
    description={
      <>
        <p>{reason}</p>
        <p>
          Ako ste menjali email adresu na Profilu, nov link zatražite sa
          Profila.
        </p>
      </>
    }
  >
    <ResendVerificationForm />
    <Link
      to="/prijava"
      className={cn(buttonVariants({ variant: "link" }), "self-start px-0")}
    >
      Nazad na prijavu
    </Link>
  </AuthStatus>
);

/**
 * Stranica iz linka za potvrdu (/potvrda-emaila?token=...): token se šalje BE-u čim se stranica
 * otvori. Potvrda ne prijavljuje korisnika, pa posle nje sledi prijava lozinkom.
 */
const EmailVerification = () => {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";
  const { isAuthenticated } = useAuthUser();
  // Prijava na ovoj stranici vodi dalje; već prijavljen korisnik (potvrda nove adrese) ostaje ovde
  const [authenticatedOnOpen] = useState(isAuthenticated);
  const verification = useVerifyEmailMutation();
  const { mutate } = verification;
  const sentToken = useRef<string | null>(null);

  useEffect(() => {
    // Jednom po tokenu, i kada StrictMode pokrene efekat dva puta (drugi zahtev bi dao already_verified)
    if (!token || sentToken.current === token) {
      return;
    }
    sentToken.current = token;
    mutate(token);
  }, [token, mutate]);

  if (isAuthenticated && !authenticatedOnOpen) {
    return (
      <Navigate
        to="/"
        replace
        state={
          verification.data?.result === "verified" ? NEW_USER_STATE : undefined
        }
      />
    );
  }

  let content: ReactNode;
  if (!token) {
    content = (
      <LinkProblem
        title="Link nije ispravan"
        reason="Link nema token za potvrdu. Otvorite ceo link iz poslednjeg email-a ili zatražite nov."
      />
    );
  } else if (verification.isError) {
    const code =
      verification.error instanceof ApiError ? verification.error.code : null;
    if (code === "TOKEN_EXPIRED") {
      content = (
        <LinkProblem
          title="Link je istekao"
          reason="Link za potvrdu važi ograničeno vreme. Unesite email adresu naloga i poslaćemo vam nov."
        />
      );
    } else if (code === "TOKEN_INVALID" || code === "VALIDATION_ERROR") {
      content = (
        <LinkProblem
          title="Link nije ispravan"
          reason="Link nije potpun ili je zamenjen novijim. Otvorite link iz poslednjeg email-a ili zatražite nov."
        />
      );
    } else if (code === "EMAIL_TAKEN") {
      content = (
        <AuthStatus
          key="zauzeta"
          title="Adresa je zauzeta"
          description={<p>{errorMessage(verification.error, "")}</p>}
        >
          <Link
            to={isAuthenticated ? "/profil" : "/prijava"}
            className={buttonVariants({
              variant: "outline",
              className: "self-start",
            })}
          >
            {isAuthenticated ? "Na profil" : "Na prijavu"}
          </Link>
        </AuthStatus>
      );
    } else {
      content = (
        <AuthStatus
          key="greska"
          title="Potvrda nije uspela"
          description={
            <p>
              {errorMessage(
                verification.error,
                "Došlo je do greške, pokušajte ponovo za nekoliko minuta.",
              )}
            </p>
          }
        >
          <Button
            variant="outline"
            className="self-start"
            onClick={() => mutate(token)}
          >
            Pokušaj ponovo
          </Button>
        </AuthStatus>
      );
    }
  } else if (verification.isSuccess) {
    const { result, username, email } = verification.data;
    const address = (
      <strong className="font-medium break-all text-foreground">{email}</strong>
    );
    content = (
      <AuthStatus
        key={result}
        title={SUCCESS_TITLES[result]}
        description={
          result === "email_changed" ? (
            <p>Nalog sada koristi adresu {address}.</p>
          ) : (
            <p>
              Adresa {address} je potvrđena
              {isAuthenticated ? "." : ". Prijavite se lozinkom."}
            </p>
          )
        }
      >
        {isAuthenticated ? (
          <Link
            to={result === "email_changed" ? "/profil" : "/"}
            className={buttonVariants({ className: "self-start" })}
          >
            {result === "email_changed" ? "Na profil" : "Na početnu"}
          </Link>
        ) : (
          <LoginForm defaultUsername={username} />
        )}
      </AuthStatus>
    );
  } else {
    content = <LoadingState label="Potvrđujemo email adresu..." />;
  }

  return (
    <AuthLayout>
      <Card className="w-full max-w-md">
        <CardContent>{content}</CardContent>
      </Card>
    </AuthLayout>
  );
};

export default EmailVerification;
