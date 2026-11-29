import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteReceipt } from "../../services/receiptService";
import { receiptKeys, statsKeys } from "../../services/queryKeys";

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
      queryClient.invalidateQueries({ queryKey: receiptKeys.lastFull() });
      queryClient.invalidateQueries({ queryKey: statsKeys.all });
    },
  });
};

export default useDeleteReceiptMutation;
