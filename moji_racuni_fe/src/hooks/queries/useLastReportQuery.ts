import { useQuery } from "@tanstack/react-query";
import { getLastReport } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";

/** Poslednja prijava ili null kada je nema (samo ADMIN). */
const useLastReportQuery = (enabled: boolean) =>
  useQuery({
    queryKey: reportKeys.last(),
    queryFn: getLastReport,
    enabled,
  });

export default useLastReportQuery;
