import { useEffect, useState } from "react";
import { errorMessage } from "@/api/errors";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import useResendVerificationEmailMutation from "@/hooks/mutations/useResendVerificationEmailMutation";
import type { EmailVerificationResendInput } from "@/types/api";

/** BE istoj adresi šalje najviše jedan link u minutu; dugme toliko čeka posle slanja. */
const RESEND_COOLDOWN_SECONDS = 60;

type ResendVerificationButtonProps = {
  input: EmailVerificationResendInput;
  /** Link je upravo poslat (posle registracije): dugme prvo čeka. */
  justSent?: boolean;
  /** Poruka posle poslatog zahteva. */
  sentMessage: string;
};

const ResendVerificationButton = ({
  input,
  justSent = false,
  sentMessage,
}: ResendVerificationButtonProps) => {
  const mutation = useResendVerificationEmailMutation();
  const [secondsLeft, setSecondsLeft] = useState(
    justSent ? RESEND_COOLDOWN_SECONDS : 0,
  );

  useEffect(() => {
    if (secondsLeft <= 0) {
      return;
    }
    const timer = setTimeout(() => setSecondsLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [secondsLeft]);

  const resend = () =>
    mutation.mutate(input, {
      onSuccess: () => setSecondsLeft(RESEND_COOLDOWN_SECONDS),
    });

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        type="button"
        variant="outline"
        disabled={mutation.isPending || secondsLeft > 0}
        focusableWhenDisabled
        onClick={resend}
      >
        {mutation.isPending && (
          <Spinner data-icon="inline-start" aria-hidden="true" />
        )}
        Pošalji link ponovo
      </Button>
      {/* Odbrojavanje nije živa oblast: čitač ekrana bi ga najavljivao svake sekunde */}
      {secondsLeft > 0 && (
        <p className="text-sm text-muted-foreground">
          Nov link možete zatražiti za {secondsLeft} s.
        </p>
      )}
      {/* Živa oblast postoji i pre poruke, da bi je čitač ekrana najavio */}
      <p role="status" className="text-sm">
        {mutation.isSuccess ? sentMessage : ""}
      </p>
      {mutation.isError && (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage(mutation.error, "Link nije poslat, pokušajte ponovo.")}
        </p>
      )}
    </div>
  );
};

export default ResendVerificationButton;
