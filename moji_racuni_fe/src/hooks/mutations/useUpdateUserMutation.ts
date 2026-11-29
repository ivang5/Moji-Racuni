import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateUser } from "../../services/userService";
import { userKeys } from "../../services/queryKeys";
import type { UserUpdateInput } from "../../types/api";

// Greške (409 za zauzeto korisničko ime, 400 sa porukama po poljima) su ApiError
const useUpdateUserMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UserUpdateInput }) =>
      updateUser(id, input),
    onSuccess: (updatedUser) => {
      queryClient.invalidateQueries({ queryKey: userKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: userKeys.detail(updatedUser.id),
      });
    },
  });
};

export default useUpdateUserMutation;
