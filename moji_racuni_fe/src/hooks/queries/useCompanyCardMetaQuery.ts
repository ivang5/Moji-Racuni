import { useQuery } from "@tanstack/react-query";
import {
  getCompanyTypeForCompany,
  getCompanyVisits,
} from "../../services/companyService";
import { companyKeys } from "../../services/queryKeys";

// Tip i broj poseta za karticu preduzeća (dva zahteva po kartici)
const useCompanyCardMetaQuery = (tin: number) =>
  useQuery({
    queryKey: [...companyKeys.detail(tin), "card-meta"],
    queryFn: async () => {
      const [companyType, visits] = await Promise.all([
        getCompanyTypeForCompany(tin),
        getCompanyVisits(tin),
      ]);
      return { companyType, companyVisits: visits.visits };
    },
  });

export default useCompanyCardMetaQuery;
