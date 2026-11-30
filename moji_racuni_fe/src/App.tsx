import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import PrivateRoute from "./utils/PrivateRoute";
import { AuthProvider } from "./context/AuthContext";
import AppLayout from "./components/layout/AppLayout";
import { LoadingState } from "./components/common/LoadingState";
import { Toaster } from "./components/ui/sonner";
import { TooltipProvider } from "./components/ui/tooltip";

// Stranice se učitavaju tek kada zatrebaju (Statistika vuče biblioteku za grafikone)
const Home = lazy(() => import("./pages/Home"));
const Login = lazy(() => import("./pages/Login"));
const Receipts = lazy(() => import("./pages/Receipts"));
const Reports = lazy(() => import("./pages/Reports"));
const Companies = lazy(() => import("./pages/Companies"));
const Users = lazy(() => import("./pages/Users"));
const Profile = lazy(() => import("./pages/Profile"));
const Statistics = lazy(() => import("./pages/Statistics"));
const NotFound = lazy(() => import("./pages/NotFound"));
// Pregled UI komponenti postoji samo u dev modu; u build-u ne nastaje ni njegov chunk
const UiPreview = import.meta.env.DEV
  ? lazy(() => import("./dev/UiPreview"))
  : null;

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
                  <Route path="racuni/strana/:page" element={<Receipts />} />
                  <Route path="prijave" element={<Reports />} />
                  <Route path="prijave/strana/:page" element={<Reports />} />
                  <Route path="preduzeca" element={<Companies />} />
                  <Route
                    path="preduzeca/strana/:page"
                    element={<Companies />}
                  />
                  <Route path="korisnici" element={<Users />} />
                  <Route path="korisnici/strana/:page" element={<Users />} />
                  <Route path="profil" element={<Profile />} />
                  <Route path="statistika" element={<Statistics />} />
                  <Route path="*" element={<NotFound />} />
                </Route>
              </Route>
              <Route path="prijava" element={<Login />} />
              {UiPreview && <Route path="_ui" element={<UiPreview />} />}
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
