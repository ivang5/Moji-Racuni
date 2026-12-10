import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import PrivateRoute from "./utils/PrivateRoute";
import { AuthProvider } from "./context/AuthContext";
import AppLayout from "./components/layout/AppLayout";
import PublicPageLayout from "./components/layout/PublicPageLayout";
import LegacyPageRedirect from "./components/list/LegacyPageRedirect";
import { LoadingState } from "./components/common/LoadingState";
import { Toaster } from "./components/ui/sonner";
import { TooltipProvider } from "./components/ui/tooltip";

// Stranice se učitavaju tek kada zatrebaju (Statistika vuče biblioteku za grafikone)
const Home = lazy(() => import("./pages/Home"));
const Login = lazy(() => import("./pages/Login"));
const EmailVerification = lazy(() => import("./pages/EmailVerification"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const PasswordReset = lazy(() => import("./pages/PasswordReset"));
const Receipts = lazy(() => import("./pages/Receipts"));
const Reports = lazy(() => import("./pages/Reports"));
const Companies = lazy(() => import("./pages/Companies"));
const Users = lazy(() => import("./pages/Users"));
const Profile = lazy(() => import("./pages/Profile"));
const Statistics = lazy(() => import("./pages/Statistics"));
const AboutData = lazy(() => import("./pages/AboutData"));
const NotFound = lazy(() => import("./pages/NotFound"));

// Liste sa stranom u query parametru; stari linkovi (/racuni/strana/2) se preusmeravaju
const LIST_PATHS = ["racuni", "prijave", "preduzeca", "korisnici"];

function App() {
  return (
    <TooltipProvider>
      <BrowserRouter>
        <AuthProvider>
          <Suspense fallback={<LoadingState className="min-h-dvh" />}>
            <Routes>
              <Route element={<PrivateRoute />}>
                <Route element={<AppLayout />}>
                  <Route index element={<Home />} />
                  <Route path="racuni" element={<Receipts />} />
                  <Route path="prijave" element={<Reports />} />
                  <Route path="preduzeca" element={<Companies />} />
                  <Route path="korisnici" element={<Users />} />
                  {LIST_PATHS.map((path) => (
                    <Route
                      key={path}
                      path={`${path}/strana/:page`}
                      element={<LegacyPageRedirect to={`/${path}`} />}
                    />
                  ))}
                  <Route path="profil" element={<Profile />} />
                  <Route path="statistika" element={<Statistics />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
              <Route element={<PublicPageLayout />}>
                <Route path="podaci" element={<AboutData />} />
              </Route>
              <Route path="prijava" element={<Login />} />
              {/* Link iz email-a; otvara se i bez prijave */}
              <Route path="potvrda-emaila" element={<EmailVerification />} />
              <Route path="zaboravljena-lozinka" element={<ForgotPassword />} />
              {/* Link iz email-a; id naloga i token su u fragmentu adrese (#uid=...&token=...) */}
              <Route path="nova-lozinka" element={<PasswordReset />} />
            </Routes>
          </Suspense>
        </AuthProvider>
      </BrowserRouter>
      <Toaster
        theme="light"
        duration={7000}
        closeButton
        containerAriaLabel="Obaveštenja"
        toastOptions={{
          closeButtonAriaLabel: "Zatvori obaveštenje",
          classNames: {
            toast: "cn-toast",
            success: "[&_[data-icon]]:text-primary",
            error: "[&_[data-icon]]:text-destructive",
          },
        }}
      />
    </TooltipProvider>
  );
}

export default App;
