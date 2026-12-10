import { useMutation } from "@tanstack/react-query";
import { deleteAccount } from "../../services/userService";
import type { AccountDeleteInput } from "../../types/api";

// Posle uspeha pozivalac odjavljuje korisnika (logout bez crne liste); odjava briše i keš upita
const useDeleteAccountMutation = () =>
  useMutation({
    mutationFn: ({ id, input }: { id: number; input: AccountDeleteInput }) =>
      deleteAccount(id, input),
  });

export default useDeleteAccountMutation;
