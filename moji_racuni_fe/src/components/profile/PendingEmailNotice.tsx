import { MailCheckIcon } from "lucide-react";
import { toast } from "sonner";
import { errorMessage } from "@/api/errors";
import { Spinner } from "@/components/ui/spinner";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import useUpdateUserMutation from "@/hooks/mutations/useUpdateUserMutation";
import type { User } from "@/types/api";

type PendingAction = "resend" | "cancel";

/**
 * Nova email adresa sa Profila čeka potvrdu. Ista nova adresa ponovo šalje link, a trenutna adresa
 * poništava izmenu (oba kroz izmenu podataka korisnika).
 */
const PendingEmailNotice = ({ user }: { user: User }) => {
  const mutation = useUpdateUserMutation();
  const pendingAction: PendingAction | null = mutation.isPending
    ? mutation.variables.input.email === user.email
      ? "cancel"
      : "resend"
    : null;

  const submit = (action: PendingAction) => {
    const email = action === "cancel" ? user.email : user.pendingEmail;
    mutation.mutate(
      { id: user.id, input: { username: user.username, email } },
      {
        onSuccess: () =>
          toast.success(
            action === "cancel"
              ? "Izmena email adrese je otkazana."
              : `Poslali smo nov link na ${user.pendingEmail}.`,
          ),
        onError: (error) =>
          toast.error(
            errorMessage(error, "Zahtev nije uspeo, pokušajte ponovo."),
          ),
      },
    );
  };

  return (
    // Trajno stanje naloga, ne ishod akcije: bez role="alert" (čitač ekrana ga ne najavljuje pri otvaranju)
    <Alert role={undefined}>
      <MailCheckIcon />
      <AlertTitle>Nova email adresa čeka potvrdu</AlertTitle>
      <AlertDescription className="flex flex-col gap-3">
        <p>
          Poslali smo link na{" "}
          <strong className="font-medium break-all text-foreground">
            {user.pendingEmail}
          </strong>
          . Dok ga ne otvorite, nalog koristi trenutnu adresu.
        </p>
        <div className="flex flex-wrap gap-2">
          {(["resend", "cancel"] as const).map((action) => (
            <Button
              key={action}
              variant="outline"
              size="sm"
              disabled={mutation.isPending}
              focusableWhenDisabled
              onClick={() => submit(action)}
            >
              {pendingAction === action && (
                <Spinner data-icon="inline-start" aria-hidden="true" />
              )}
              {action === "resend" ? "Pošalji link ponovo" : "Otkaži izmenu"}
            </Button>
          ))}
        </div>
      </AlertDescription>
    </Alert>
  );
};

export default PendingEmailNotice;
