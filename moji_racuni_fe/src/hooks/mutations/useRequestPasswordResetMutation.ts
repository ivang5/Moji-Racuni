import { useMutation } from "@tanstack/react-query";
import { requestPasswordReset } from "../../services/authService";

/** Link za novu lozinku; BE uvek odgovara isto (ne otkriva da li nalog postoji). */
const useRequestPasswordResetMutation = () =>
  useMutation({ mutationFn: requestPasswordReset });

export default useRequestPasswordResetMutation;
