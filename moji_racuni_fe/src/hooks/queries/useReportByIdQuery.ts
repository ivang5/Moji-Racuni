import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import { getReport } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";

/**
 * Prijava; bez upita dok id nije izabran. Kada id postane null (dijalog se zatvara), ostaju podaci
 * poslednje prijave, pa se sadržaj ne menja tokom animacije.
 */
const useReportByIdQuery = (id: number | null) =>
  useQuery({
    queryKey: reportKeys.detail(id),
    queryFn: id !== null ? () => getReport(id) : skipToken,
    placeholderData: id === null ? keepPreviousData : undefined,
  });

export default useReportByIdQuery;
