import { useMutation, useQueryClient } from "@tanstack/react-query";
import { importReceipt } from "../../services/receiptService";
import { companyKeys, receiptKeys, statsKeys } from "../../services/queryKeys";

// Greška je ApiError sa kodom uvoza (INVALID_URL, DUPLICATE...); poruku za korisnika daje
// getReceiptImportErrorMessage.
const useImportReceiptMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: importReceipt,
    onSuccess: (receipt) => {
      // Odgovor je detalj računa, pa se dijalog sa novim računom otvara bez novog zahteva
      queryClient.setQueryData(receiptKeys.detail(receipt.id), receipt);
      return Promise.all([
        queryClient.invalidateQueries({ queryKey: statsKeys.all }),
        queryClient.invalidateQueries({ queryKey: receiptKeys.last() }),
        queryClient.invalidateQueries({ queryKey: receiptKeys.lists() }),
        // Novo preduzeće ili nova poseta i potrošnja postojećeg
        queryClient.invalidateQueries({ queryKey: companyKeys.lists() }),
        queryClient.invalidateQueries({ queryKey: companyKeys.details() }),
      ]);
    },
  });
};

export default useImportReceiptMutation;
