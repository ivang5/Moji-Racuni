import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { filterUsers } from "../../services/userService";
import { userKeys } from "../../services/queryKeys";
import type { UserFilterParams } from "../../types/api";

const useUsersListQuery = (params: UserFilterParams) =>
  useQuery({
    queryKey: userKeys.list(params),
    queryFn: () => filterUsers(params),
    placeholderData: keepPreviousData,
  });

export default useUsersListQuery;
