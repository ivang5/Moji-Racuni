import { skipToken, useQuery } from "@tanstack/react-query";
import { getUser } from "../../services/userService";
import { userKeys } from "../../services/queryKeys";

const useUserByIdQuery = (id: number | null) =>
  useQuery({
    queryKey: userKeys.detail(id),
    queryFn: id !== null ? () => getUser(id) : skipToken,
  });

export default useUserByIdQuery;
