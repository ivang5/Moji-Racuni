import { skipToken, useQuery } from "@tanstack/react-query";
import { getCompany } from "../../services/companyService";
import { companyKeys } from "../../services/queryKeys";

/** Preduzeće sa prodajnim mestima, tipom i posetama; bez upita dok preduzeće nije izabrano. */
const useCompanyDetailQuery = (tin: number | null) =>
  useQuery({
    queryKey: companyKeys.detail(tin),
    queryFn: tin !== null ? () => getCompany(tin) : skipToken,
  });

export default useCompanyDetailQuery;
