import { useState, type ReactNode } from "react";
import { Link, Navigate, useLocation } from "react-router";
import AuthLayout from "@/components/auth/AuthLayout";
import CheckEmailPanel from "@/components/auth/CheckEmailPanel";
import LoginForm from "@/components/auth/LoginForm";
import RegistrationForm from "@/components/auth/RegistrationForm";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import useAuthUser from "@/hooks/useAuthUser";
import {
  getLoginRedirectPath,
  getPasswordResetUsername,
} from "@/lib/authNavigation";
import type { RegistrationResult } from "@/types/api";

type AuthTab = "prijava" | "registracija";

// Panel je u redosledu fokusa (počinje naslovom, ne poljem), pa mora imati vidljiv fokus
const PANEL_CLASS =
  "flex flex-col gap-6 rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid";

const PanelHeading = ({
  title,
  description,
}: {
  title: string;
  description: ReactNode;
}) => (
  <div className="flex flex-col gap-1">
    <h2 className="font-heading text-lg font-semibold">{title}</h2>
    <p className="text-muted-foreground">{description}</p>
  </div>
);

const Login = () => {
  const { isAuthenticated } = useAuthUser();
  const location = useLocation();
  const [tab, setTab] = useState<AuthTab>("prijava");
  // Prvo polje dobija fokus kada se strana otvori; pri promeni kartice fokus ostaje na kartici
  const [autoFocus, setAutoFocus] = useState(true);
  // Napravljen nalog koji čeka potvrdu email adrese (umesto kartica se prikazuje "Proverite email")
  const [registration, setRegistration] = useState<RegistrationResult | null>(
    null,
  );
  // Korisničko ime posle registracije ili nove lozinke (fokus je tada na polju za lozinku)
  const [registeredUsername, setRegisteredUsername] = useState(() =>
    getPasswordResetUsername(location.state),
  );

  // Posle prijave na ovoj stranici korisnik ide na stranicu sa koje je poslat na prijavu (ili na
  // početnu); nov korisnik se prvi put prijavljuje posle potvrde email-a (stranica EmailVerification)
  if (isAuthenticated) {
    return <Navigate to={getLoginRedirectPath(location.state)} replace />;
  }

  const changeTab = (value: AuthTab) => {
    setTab(value);
    setAutoFocus(false);
  };

  const showRegistered = (result: RegistrationResult) => {
    setRegistration(result);
    setRegisteredUsername(result.username);
  };

  const backToLogin = () => {
    setRegistration(null);
    setTab("prijava");
    setAutoFocus(true);
  };

  return (
    <AuthLayout>
      <Card className="w-full max-w-md">
        {registration ? (
          <CardContent>
            <CheckEmailPanel
              registration={registration}
              onBackToLogin={backToLogin}
            />
          </CardContent>
        ) : (
          <Tabs
            value={tab}
            onValueChange={(value: AuthTab) => changeTab(value)}
            className="gap-6"
          >
            <CardHeader>
              <TabsList className="w-full">
                <TabsTrigger value="prijava">Prijava</TabsTrigger>
                <TabsTrigger value="registracija">Registracija</TabsTrigger>
              </TabsList>
            </CardHeader>
            <CardContent>
              <TabsContent value="prijava" className={PANEL_CLASS}>
                <PanelHeading
                  title="Prijavite se na svoj nalog"
                  description="Unesite korisničko ime i lozinku."
                />
                <LoginForm
                  key={registeredUsername}
                  defaultUsername={registeredUsername}
                  autoFocus={autoFocus}
                />
              </TabsContent>
              <TabsContent value="registracija" className={PANEL_CLASS}>
                <PanelHeading
                  title="Kreirajte nalog"
                  description={
                    <>
                      Posle registracije potvrdite email adresu preko linka koji
                      ćemo vam poslati. Pogledajte i{" "}
                      <Link
                        to="/podaci"
                        className="text-primary underline underline-offset-4 hover:no-underline"
                      >
                        šta aplikacija čuva i ko vidi podatke
                      </Link>
                      .
                    </>
                  }
                />
                <RegistrationForm onRegistered={showRegistered} />
              </TabsContent>
            </CardContent>
          </Tabs>
        )}
      </Card>
    </AuthLayout>
  );
};

export default Login;
