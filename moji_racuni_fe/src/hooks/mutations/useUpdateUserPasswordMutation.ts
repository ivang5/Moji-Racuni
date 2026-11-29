import { useMutation } from "@tanstack/react-query";
import { tokenStore } from "../../api/tokenStore";
import { updateUserPassword } from "../../services/userService";
import type { PasswordChangeInput } from "../../types/api";

// Greške validacije su u ApiError.fieldErrors; THROTTLED kod previše pokušaja
const useUpdateUserPasswordMutation = () =>
  useMutation({
    mutationFn: ({ id, input }: { id: number; input: PasswordChangeInput }) =>
      updateUserPassword(id, input),
    // BE poništava sve dotadašnje refresh tokene i vraća nov par za ovu sesiju
    onSuccess: (tokens) => tokenStore.setTokens(tokens),
  });

export default useUpdateUserPasswordMutation;
