import { useQuery } from "@tanstack/react-query";
import { getCompanyTypes } from "../../services/companyService";
import { companyKeys } from "../../services/queryKeys";

/** Lični tipovi preduzeća (ADMIN ih ne koristi: `enabled: false`, da se zahtev ne šalje). */
const useCompanyTypesQuery = (enabled = true) =>
  useQuery({
    queryKey: companyKeys.types(),
    queryFn: getCompanyTypes,
    enabled,
  });

export default useCompanyTypesQuery;
