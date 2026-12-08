import { Outlet, Navigate, useLocation } from "react-router";
import useAuth from "../hooks/useAuth";
import { loginRedirectState } from "../lib/authNavigation";

const PrivateRoute = () => {
  const { user, loggedOut } = useAuth();
  const location = useLocation();

  if (user) {
    return <Outlet />;
  }
  // Posle prijave korisnik se vraća na ovu stranicu (sa query parametrima), osim posle odjave
  return (
    <Navigate
      to="/prijava"
      replace
      state={loggedOut ? undefined : loginRedirectState(location)}
    />
  );
};

export default PrivateRoute;
