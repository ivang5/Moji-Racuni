import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router";
import PrivateRoute from "./utils/PrivateRoute";
import { AuthProvider } from "./context/AuthContext";
import Header from "./components/Header";
import Spinner from "./components/Spinner";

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

const PageFallback = () => (
  <div className="l-container" data-legacy>
    <div className="stat-panel-empty">
      <Spinner />
    </div>
  </div>
);

function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Header />
        <Suspense fallback={<PageFallback />}>
          <Routes>
            <Route element={<PrivateRoute />}>
              <Route index element={<Home />} />
              <Route path="racuni" element={<Receipts />} />
              <Route path="racuni/strana/:page" element={<Receipts />} />
              <Route path="prijave" element={<Reports />} />
              <Route path="prijave/strana/:page" element={<Reports />} />
              <Route path="preduzeca" element={<Companies />} />
              <Route path="preduzeca/strana/:page" element={<Companies />} />
              <Route path="korisnici" element={<Users />} />
              <Route path="korisnici/strana/:page" element={<Users />} />
              <Route path="profil" element={<Profile />} />
              <Route path="statistika" element={<Statistics />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="prijava" element={<Login />} />
            {UiPreview && <Route path="_ui" element={<UiPreview />} />}
          </Routes>
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
