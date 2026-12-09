import { useMutation } from "@tanstack/react-query";
import { checkPasswordResetLink } from "../../services/authService";

/**
 * Provera linka za novu lozinku kada se stranica otvori. Mutacija, a ne upit: provera se šalje
 * jednom po linku, a ponovno dohvatanje (npr. pri povratku na tab) bi posle promene lozinke
 * prikazalo da link više ne važi.
 */
const useCheckPasswordResetLinkMutation = () =>
  useMutation({ mutationFn: checkPasswordResetLink });

export default useCheckPasswordResetLinkMutation;
