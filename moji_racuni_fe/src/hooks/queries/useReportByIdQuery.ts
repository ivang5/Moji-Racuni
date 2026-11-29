import { skipToken, useQuery } from "@tanstack/react-query";
import { getReport } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";

const useReportByIdQuery = (id: number | null) =>
  useQuery({
    queryKey: reportKeys.detail(id),
    queryFn: id !== null ? () => getReport(id) : skipToken,
  });

export default useReportByIdQuery;
