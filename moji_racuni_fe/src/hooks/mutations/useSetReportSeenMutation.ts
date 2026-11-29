import { useMutation, useQueryClient } from "@tanstack/react-query";
import { setReportSeen } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";

const useSetReportSeenMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: setReportSeen,
    onSuccess: (_, id) => {
      queryClient.invalidateQueries({ queryKey: reportKeys.lists() });
      queryClient.invalidateQueries({ queryKey: reportKeys.detail(id) });
    },
  });
};

export default useSetReportSeenMutation;
