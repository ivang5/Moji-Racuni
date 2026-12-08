import { useMutation } from "@tanstack/react-query";
import { resendVerificationEmail } from "../../services/authService";

/** Nov link za potvrdu email adrese; BE uvek odgovara isto (ne otkriva da li nalog postoji). */
const useResendVerificationEmailMutation = () =>
  useMutation({ mutationFn: resendVerificationEmail });

export default useResendVerificationEmailMutation;
