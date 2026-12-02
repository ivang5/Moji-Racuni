import { keepPreviousData, skipToken, useQuery } from "@tanstack/react-query";
import { getCompany } from "../../services/companyService";
import { companyKeys } from "../../services/queryKeys";

/**
 * Preduzeće sa prodajnim mestima, tipom i posetama; bez upita dok preduzeće nije izabrano. Kada tin
 * postane null (dijalog se zatvara), ostaju podaci poslednjeg preduzeća, pa se sadržaj ne menja
 * tokom animacije.
 */
const useCompanyDetailQuery = (tin: number | null) =>
  useQuery({
    queryKey: companyKeys.detail(tin),
    queryFn: tin !== null ? () => getCompany(tin) : skipToken,
    placeholderData: tin === null ? keepPreviousData : undefined,
  });

export default useCompanyDetailQuery;
