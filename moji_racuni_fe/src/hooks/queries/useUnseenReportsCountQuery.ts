import { useQuery } from "@tanstack/react-query";
import { filterReports } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";
import type { ReportPage } from "../../types/api";

const selectCount = (page: ReportPage) => page.count;

/**
 * Broj odgovora na prijave koje REGULAR još nije video (bedž u meniju; ADMIN-u se ne šalje).
 * Osvežava se i kada se korisnik vrati u prozor, jer odgovor stiže od drugog korisnika.
 */
const useUnseenReportsCountQuery = (enabled: boolean) =>
  useQuery({
    queryKey: reportKeys.unseenCount(),
    queryFn: () => filterReports({ status: "unseen" }),
    select: selectCount,
    enabled,
    refetchOnWindowFocus: true,
  });

export default useUnseenReportsCountQuery;
