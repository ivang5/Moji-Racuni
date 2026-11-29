import { useMutation, useQueryClient } from "@tanstack/react-query";
import { changeCompanyImage } from "../../services/companyService";
import { companyKeys } from "../../services/queryKeys";

// Greške (npr. nedozvoljen format ili veličina slike) su u ApiError.fieldErrors.img
const useChangeCompanyImageMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ tin, image }: { tin: number; image: File }) =>
      changeCompanyImage(tin, image),
    onSuccess: (_, { tin }) => {
      queryClient.invalidateQueries({ queryKey: companyKeys.lists() });
      queryClient.invalidateQueries({ queryKey: companyKeys.detail(tin) });
    },
  });
};

export default useChangeCompanyImageMutation;
