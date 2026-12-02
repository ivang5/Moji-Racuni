import { useMutation, useQueryClient } from "@tanstack/react-query";
import { changeCompanyImage } from "../../services/companyService";
import { companyKeys, receiptKeys } from "../../services/queryKeys";
import type { CompanyDetail } from "../../types/api";

// Greške (npr. nedozvoljen format ili veličina slike) su u ApiError.fieldErrors.img
const useChangeCompanyImageMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ tin, image }: { tin: number; image: File }) =>
      changeCompanyImage(tin, image),
    onSuccess: (company: CompanyDetail) => {
      queryClient.setQueryData(companyKeys.detail(company.tin), company);
      queryClient.invalidateQueries({ queryKey: companyKeys.lists() });
      // Logo se prikazuje i u detaljima računa
      queryClient.invalidateQueries({ queryKey: receiptKeys.details() });
      queryClient.invalidateQueries({ queryKey: receiptKeys.last() });
    },
  });
};

export default useChangeCompanyImageMutation;
