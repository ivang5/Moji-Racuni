import { useMutation, useQueryClient } from "@tanstack/react-query";
import { verifyEmail } from "../../services/authService";
import { userKeys } from "../../services/queryKeys";

/**
 * Potvrda email adrese tokenom iz linka. Mutacija, a ne upit: prijava na stranici potvrde briše keš
 * upita, a upit bi tada ponovo poslao token (i izgubio rezultat potvrde).
 */
const useVerifyEmailMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: verifyEmail,
    onSuccess: (result) => {
      // Prijavljen korisnik koji potvrdi novu adresu vidi je na Profilu
      if (result.result === "email_changed") {
        void queryClient.invalidateQueries({ queryKey: userKeys.all });
      }
    },
  });
};

export default useVerifyEmailMutation;
