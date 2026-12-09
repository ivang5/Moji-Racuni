import { useMutation } from "@tanstack/react-query";
import { confirmPasswordReset } from "../../services/authService";

/** Nova lozinka uz link iz email-a; korisnik se zatim prijavljuje novom lozinkom. */
const useConfirmPasswordResetMutation = () =>
  useMutation({ mutationFn: confirmPasswordReset });

export default useConfirmPasswordResetMutation;
