import AuthStatus from "@/components/auth/AuthStatus";
import ResendVerificationButton from "@/components/auth/ResendVerificationButton";
import { Button } from "@/components/ui/button";
import type { RegistrationResult } from "@/types/api";

type CheckEmailPanelProps = {
  registration: RegistrationResult;
  onBackToLogin: () => void;
};

/** Posle registracije: nalog čeka potvrdu email adrese (link iz email-a), pa prijavu. */
const CheckEmailPanel = ({
  registration: { email, verificationEmailSent: sent },
  onBackToLogin,
}: CheckEmailPanelProps) => {
  const address = (
    <strong className="font-medium break-all text-foreground">{email}</strong>
  );

  return (
    <AuthStatus
      title={sent ? "Proverite email" : "Link nije poslat"}
      description={
        sent ? (
          <>
            <p>
              Nalog je napravljen. Poslali smo link za potvrdu na {address}.
              Otvorite ga, pa se prijavite.
            </p>
            <p>
              Ne vidite poruku? Proverite folder za neželjenu poštu ili
              zatražite nov link.
            </p>
          </>
        ) : (
          <p>
            Nalog je napravljen, ali link za potvrdu nije poslat na {address}.
            Pokušajte ponovo za nekoliko minuta.
          </p>
        )
      }
    >
      <ResendVerificationButton
        input={{ email }}
        justSent={sent}
        sentMessage={`Poslali smo nov link na ${email}.`}
      />
      <Button
        variant="link"
        className="self-start px-0"
        onClick={onBackToLogin}
      >
        Nazad na prijavu
      </Button>
    </AuthStatus>
  );
};

export default CheckEmailPanel;
