import { useMutation, useQueryClient } from "@tanstack/react-query";
import { createReport } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";

const useCreateReportMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createReport,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: reportKeys.lists() });
      queryClient.invalidateQueries({ queryKey: reportKeys.last() });
    },
  });
};

export default useCreateReportMutation;
