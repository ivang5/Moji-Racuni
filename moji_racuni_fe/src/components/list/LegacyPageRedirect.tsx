import { Navigate, useParams } from "react-router";
import { PAGE_PARAM, parsePage } from "@/lib/listSearchParams";

/** Stari oblik linka ka strani liste (/racuni/strana/2) vodi na novi (/racuni?strana=2). */
const LegacyPageRedirect = ({ to }: { to: string }) => {
  const page = parsePage(useParams().page ?? null);
  return (
    <Navigate to={page > 1 ? `${to}?${PAGE_PARAM}=${page}` : to} replace />
  );
};

export default LegacyPageRedirect;
