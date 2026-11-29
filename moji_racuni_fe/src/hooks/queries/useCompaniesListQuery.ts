import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { filterCompanies } from "../../services/companyService";
import { companyKeys } from "../../services/queryKeys";
import type { CompanyFilterParams } from "../../types/api";

const useCompaniesListQuery = (params: CompanyFilterParams) =>
  useQuery({
    queryKey: companyKeys.list(params),
    queryFn: () => filterCompanies(params),
    placeholderData: keepPreviousData,
  });

export default useCompaniesListQuery;
