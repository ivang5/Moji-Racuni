import { useQuery } from "@tanstack/react-query";
import { getCompanyTypes } from "../../services/companyService";
import { companyKeys } from "../../services/queryKeys";

const useCompanyTypesQuery = () =>
  useQuery({
    queryKey: companyKeys.types(),
    queryFn: getCompanyTypes,
  });

export default useCompanyTypesQuery;
