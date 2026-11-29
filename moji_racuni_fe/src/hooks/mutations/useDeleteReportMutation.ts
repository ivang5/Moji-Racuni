import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteReport } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";

const useDeleteReportMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteReport,
    onSuccess: (_, id) => {
      // Obrisana prijava se ne dohvata ponovo (bio bi 404)
      queryClient.removeQueries({ queryKey: reportKeys.detail(id) });
      queryClient.invalidateQueries({ queryKey: reportKeys.lists() });
      queryClient.invalidateQueries({ queryKey: reportKeys.last() });
    },
  });
};

export default useDeleteReportMutation;
