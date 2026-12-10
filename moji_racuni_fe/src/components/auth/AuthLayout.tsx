import type { ReactNode } from "react";
import { Link } from "react-router";
import { buttonVariants } from "@/components/ui/button";
import Logo from "@/icons/logo/Logo_bg_color.svg";

/**
 * Stranice bez prijave (prijava, potvrda email-a): logo i naziv iznad kartice sa sadržajem, ispod nje
 * link na stranicu o podacima.
 */
const AuthLayout = ({ children }: { children: ReactNode }) => (
  <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-10">
    <div className="flex flex-col items-center gap-3 text-center">
      <img src={Logo} alt="" className="size-14" />
      <div className="flex flex-col gap-1">
        <h1 className="font-heading text-3xl font-semibold tracking-tight">
          Moji Računi
        </h1>
        <p className="text-muted-foreground">
          Pratite lične troškove pomoću fiskalnih računa.
        </p>
      </div>
    </div>
    {children}
    <Link to="/podaci" className={buttonVariants({ variant: "link" })}>
      O podacima
    </Link>
  </main>
);

export default AuthLayout;
