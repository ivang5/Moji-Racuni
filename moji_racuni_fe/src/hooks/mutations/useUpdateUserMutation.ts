import { useMutation, useQueryClient } from "@tanstack/react-query";
import { updateUser } from "../../services/userService";
import { userKeys } from "../../services/queryKeys";
import type { UserUpdateInput } from "../../types/api";

// Greške validacije (zauzeto korisničko ime, email) su u ApiError.fieldErrors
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
