import { useState } from "react";
import { Navigate, useLocation } from "react-router";
import LoginForm from "@/components/auth/LoginForm";
import RegistrationForm from "@/components/auth/RegistrationForm";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import useAuthUser from "@/hooks/useAuthUser";
import { getLoginRedirectPath, NEW_USER_STATE } from "@/lib/authNavigation";
import Logo from "@/icons/logo/Logo_bg_color.svg";

type AuthTab = "prijava" | "registracija";

// Panel je u redosledu fokusa (počinje naslovom, ne poljem), pa mora imati vidljiv fokus
const PANEL_CLASS =
  "flex flex-col gap-6 rounded-md outline-offset-4 focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-solid";

const PanelHeading = ({
  title,
  description,
}: {
  title: string;
  description: string;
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
  const [registeredUsername, setRegisteredUsername] = useState("");

  // Jedino mesto koje preusmerava posle prijave: novi korisnik ide na početnu sa pozdravom, a ostali
  // na stranicu sa koje su poslati na prijavu (ili na početnu)
  if (isAuthenticated) {
    return tab === "registracija" || registeredUsername ? (
      <Navigate to="/" replace state={NEW_USER_STATE} />
    ) : (
      <Navigate to={getLoginRedirectPath(location.state)} replace />
    );
  }

  const changeTab = (value: AuthTab) => {
    setTab(value);
    setAutoFocus(false);
  };

  const showLoginAfterRegistration = (username: string) => {
    setRegisteredUsername(username);
    setTab("prijava");
    setAutoFocus(true);
  };

  return (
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
      <Card className="w-full max-w-md">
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
                description="Posle registracije bićete odmah prijavljeni."
              />
              <RegistrationForm
                onRegisteredWithoutLogin={showLoginAfterRegistration}
              />
            </TabsContent>
          </CardContent>
        </Tabs>
      </Card>
    </main>
  );
};

export default Login;
