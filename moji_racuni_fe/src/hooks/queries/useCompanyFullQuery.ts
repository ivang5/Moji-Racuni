import { skipToken, useQuery } from "@tanstack/react-query";
import { getCompanyFull } from "../../services/companyService";
import { companyKeys } from "../../services/queryKeys";

/** Preduzeće sa prodajnim mestima, tipom i posetama; bez upita dok preduzeće nije izabrano. */
const useCompanyFullQuery = (tin: number | null) =>
  useQuery({
    queryKey: companyKeys.detail(tin),
    queryFn: tin !== null ? () => getCompanyFull(tin) : skipToken,
  });

export default useCompanyFullQuery;
