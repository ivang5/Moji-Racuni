import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { filterReports } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";
import type { ReportFilterParams } from "../../types/api";

const useReportsListQuery = (params: ReportFilterParams) =>
  useQuery({
    queryKey: reportKeys.list(params),
    queryFn: () => filterReports(params),
    placeholderData: keepPreviousData,
  });

export default useReportsListQuery;
