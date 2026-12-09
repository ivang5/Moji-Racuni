import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, Navigate, useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { cn } from "cn";
import type { z } from "zod";
import { ApiError, errorMessage } from "@/api/errors";
import AuthLayout from "@/components/auth/AuthLayout";
import AuthStatus from "@/components/auth/AuthStatus";
import FormTextField from "@/components/common/FormTextField";
import { LoadingState } from "@/components/common/LoadingState";
import SubmitButton from "@/components/common/SubmitButton";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { FieldError, FieldGroup } from "@/components/ui/field";
import useCheckPasswordResetLinkMutation from "@/hooks/mutations/useCheckPasswordResetLinkMutation";
import useConfirmPasswordResetMutation from "@/hooks/mutations/useConfirmPasswordResetMutation";
import useAuthUser from "@/hooks/useAuthUser";
import { passwordResetLoginState } from "@/lib/authNavigation";
import { applyApiErrors } from "@/lib/validation/applyApiErrors";
import { PASSWORD_RULES, passwordResetSchema } from "@/lib/validation/schemas";
import type { PasswordResetLink } from "@/types/api";

type PasswordResetValues = z.infer<typeof passwordResetSchema>;

type LinkProblemCode = "TOKEN_EXPIRED" | "TOKEN_INVALID";

/** Id naloga i token iz fragmenta adrese (#uid=...&token=...), koji browser ne šalje serveru. */
const readLink = (hash: string): PasswordResetLink | null => {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const uid = params.get("uid")?.trim();
  const token = params.get("token")?.trim();
  return uid && token ? { uid, token } : null;
};

/** Greška zbog samog linka (istekao, iskorišćen, nepotpun); ostale greške se mogu ponoviti. */
const getLinkProblem = (error: unknown): LinkProblemCode | null => {
  if (!(error instanceof ApiError)) {
    return null;
  }
  if (error.code === "TOKEN_EXPIRED") {
    return "TOKEN_EXPIRED";
  }
  // VALIDATION_ERROR za uid/token: link nije potpun
  return error.code === "TOKEN_INVALID" ||
    (error.code === "VALIDATION_ERROR" && !error.fieldErrors.password)
    ? "TOKEN_INVALID"
    : null;
};

const LINK_PROBLEMS: Record<
  LinkProblemCode,
  { title: string; reason: string }
> = {
  TOKEN_EXPIRED: {
    title: "Link je istekao",
    reason:
      "Link za novu lozinku važi ograničeno vreme. Zatražite nov link i otvorite ga iz poslednjeg email-a.",
  },
  TOKEN_INVALID: {
    title: "Link nije ispravan",
    reason:
      "Link je već iskorišćen, nije potpun ili više ne važi (posle prijave ili promene lozinke). Zatražite nov link.",
  },
};

const LinkProblem = ({ code }: { code: LinkProblemCode }) => (
  <AuthStatus
    key={code}
    title={LINK_PROBLEMS[code].title}
    description={<p>{LINK_PROBLEMS[code].reason}</p>}
  >
    <Link
      to="/zaboravljena-lozinka"
      className={buttonVariants({
        variant: "outline",
        className: "self-start",
      })}
    >
      Zatraži nov link
    </Link>
    <Link
      to="/prijava"
      className={cn(buttonVariants({ variant: "link" }), "self-start px-0")}
    >
      Nazad na prijavu
    </Link>
  </AuthStatus>
);

const NewPasswordForm = ({
  link,
  username,
  onLinkProblem,
}: {
  link: PasswordResetLink;
  username: string;
  onLinkProblem: (code: LinkProblemCode) => void;
}) => {
  const navigate = useNavigate();
  const { mutateAsync: confirmReset } = useConfirmPasswordResetMutation();
  const form = useForm<PasswordResetValues>({
    resolver: zodResolver(passwordResetSchema),
    defaultValues: { password: "", passwordRepeat: "" },
  });
  const { isSubmitting, errors } = form.formState;
  // Posle uspeha forma ostaje na ekranu dok se učitava prijava (prelaz rute), pa se ne šalje ponovo
  const [saved, setSaved] = useState(false);

  const onSubmit = async ({ password }: PasswordResetValues) => {
    try {
      await confirmReset({ ...link, password });
    } catch (error) {
      const problem = getLinkProblem(error);
      if (problem) {
        onLinkProblem(problem);
        return;
      }
      applyApiErrors(form.setError, error, {
        fields: ["password"],
        fallback: "Došlo je do greške, pokušajte ponovo za nekoliko minuta.",
      });
      return;
    }
    setSaved(true);
    toast.success("Lozinka je promenjena. Prijavite se novom lozinkom.");
    navigate("/prijava", {
      replace: true,
      state: passwordResetLoginState(username),
    });
  };

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-lg font-semibold">Nova lozinka</h2>
        <p className="text-muted-foreground">
          Unesite novu lozinku za nalog{" "}
          <strong className="font-medium break-all text-foreground">
            {username}
          </strong>
          . Posle promene bićete odjavljeni sa svih uređaja.
        </p>
      </div>
      <form noValidate onSubmit={form.handleSubmit(onSubmit)}>
        {/* Menadžer lozinki tako zna za koji nalog čuva novu lozinku */}
        <input
          type="text"
          name="username"
          autoComplete="username"
          value={username}
          readOnly
          hidden
        />
        <FieldGroup>
          <FormTextField
            control={form.control}
            name="password"
            id="nova-lozinka"
            type="password"
            label="Nova lozinka"
            description={PASSWORD_RULES}
            autoComplete="new-password"
            autoFocus
          />
          <FormTextField
            control={form.control}
            name="passwordRepeat"
            id="nova-lozinka-ponovo"
            type="password"
            label="Ponovite novu lozinku"
            autoComplete="new-password"
          />
          <FieldError errors={[errors.root?.serverError]} />
          <SubmitButton
            pending={isSubmitting || saved}
            size="lg"
            className="w-full"
          >
            Sačuvaj lozinku
          </SubmitButton>
        </FieldGroup>
      </form>
    </div>
  );
};

/**
 * Stranica iz linka za novu lozinku (/nova-lozinka#uid=...&token=...). Link se proverava čim se
 * stranica otvori, pa korisnik saznaje da je istekao pre nego što unese lozinku. Posle nove
 * lozinke sledi prijava.
 */
const PasswordReset = () => {
  const { hash } = useLocation();
  const link = useMemo(() => readLink(hash), [hash]);
  const { isAuthenticated } = useAuthUser();
  const check = useCheckPasswordResetLinkMutation();
  const { mutate: checkLink } = check;
  const checkedHash = useRef<string | null>(null);
  // Link koji je prestao da važi dok je forma bila otvorena (greška pri čuvanju lozinke)
  const [problemOnSave, setProblemOnSave] = useState<LinkProblemCode | null>(
    null,
  );

  useEffect(() => {
    // Jednom po linku, i kada StrictMode pokrene efekat dva puta; prijavljen korisnik ide na početnu
    if (isAuthenticated || !link || checkedHash.current === hash) {
      return;
    }
    checkedHash.current = hash;
    checkLink(link);
  }, [isAuthenticated, link, hash, checkLink]);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  let content: ReactNode;
  const problem = !link
    ? "TOKEN_INVALID"
    : (problemOnSave ?? getLinkProblem(check.error));
  if (problem) {
    content = <LinkProblem code={problem} />;
  } else if (check.isError) {
    content = (
      <AuthStatus
        key="greska"
        title="Provera linka nije uspela"
        description={
          <p>
            {errorMessage(
              check.error,
              "Došlo je do greške, pokušajte ponovo za nekoliko minuta.",
            )}
          </p>
        }
      >
        <Button
          variant="outline"
          className="self-start"
          onClick={() => link && checkLink(link)}
        >
          Pokušaj ponovo
        </Button>
      </AuthStatus>
    );
  } else if (check.isSuccess && link) {
    content = (
      <NewPasswordForm
        link={link}
        username={check.data.username}
        onLinkProblem={setProblemOnSave}
      />
    );
  } else {
    content = <LoadingState label="Proveravamo link..." />;
  }

  return (
    <AuthLayout>
      <Card className="w-full max-w-md">
        <CardContent>{content}</CardContent>
      </Card>
    </AuthLayout>
  );
};

export default PasswordReset;
