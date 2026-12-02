import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteReceipt } from "../../services/receiptService";
import {
  companyKeys,
  receiptKeys,
  reportKeys,
  statsKeys,
} from "../../services/queryKeys";

const useDeleteReceiptMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteReceipt,
    onSuccess: (_, id) => {
      // Obrisan račun se ne dohvata ponovo (bio bi 404); kartica nestaje sa osvežavanjem liste
      queryClient.removeQueries({
        queryKey: receiptKeys.detail(id),
        exact: true,
      });
      queryClient.invalidateQueries({ queryKey: receiptKeys.lists() });
      queryClient.invalidateQueries({ queryKey: receiptKeys.last() });
      queryClient.invalidateQueries({ queryKey: statsKeys.all });
      // Sa računom se brišu i prijave na njemu, a menjaju se posete i potrošnja preduzeća
      queryClient.invalidateQueries({ queryKey: reportKeys.all });
      queryClient.invalidateQueries({ queryKey: companyKeys.lists() });
      queryClient.invalidateQueries({ queryKey: companyKeys.details() });
    },
  });
};

export default useDeleteReceiptMutation;
