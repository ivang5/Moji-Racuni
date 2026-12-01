import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { filterUsers } from "../../services/userService";
import { userKeys } from "../../services/queryKeys";
import type { UserFilterParams } from "../../types/api";

/** Lista korisnika (samo ADMIN; `enabled: false` za ostale, da se zahtev ne šalje). */
const useUsersListQuery = (params: UserFilterParams, enabled = true) =>
  useQuery({
    queryKey: userKeys.list(params),
    queryFn: () => filterUsers(params),
    placeholderData: keepPreviousData,
    enabled,
  });

export default useUsersListQuery;
