import { useMutation, useQueryClient } from "@tanstack/react-query";
import { refreshSession } from "../../api/http";
import { updateUser } from "../../services/userService";
import { userKeys } from "../../services/queryKeys";
import type { UserUpdateInput } from "../../types/api";
import useAuthUser from "../useAuthUser";

// Greške validacije (zauzeto korisničko ime, email) su u ApiError.fieldErrors
const useUpdateUserMutation = () => {
  const queryClient = useQueryClient();
  const { userId } = useAuthUser();

  return useMutation({
    mutationFn: ({ id, input }: { id: number; input: UserUpdateInput }) =>
      updateUser(id, input),
    onSuccess: async (updatedUser) => {
      queryClient.invalidateQueries({ queryKey: userKeys.lists() });
      queryClient.invalidateQueries({
        queryKey: userKeys.detail(updatedUser.id),
      });
      // Token nosi korisničko ime (zaglavlje), a BE ga pri refresh-u čita iz baze. Izmena je
      // sačuvana i kada refresh ne uspe; novo ime tada stiže sa sledećim redovnim refresh-om.
      if (updatedUser.id === userId) {
        await refreshSession().catch(() => undefined);
      }
    },
  });
};

export default useUpdateUserMutation;
