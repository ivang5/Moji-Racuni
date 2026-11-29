import { useMutation, useQueryClient } from "@tanstack/react-query";
import { respondToReport } from "../../services/reportService";
import { reportKeys } from "../../services/queryKeys";
import type { ReportResponseInput } from "../../types/api";

type RespondToReportPayload = {
  id: number;
  input: ReportResponseInput;
};

const useRespondToReportMutation = () => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, input }: RespondToReportPayload) =>
      respondToReport(id, input),
    onSuccess: (_, { id }) => {
      queryClient.invalidateQueries({ queryKey: reportKeys.lists() });
      queryClient.invalidateQueries({ queryKey: reportKeys.last() });
      queryClient.invalidateQueries({ queryKey: reportKeys.detail(id) });
    },
  });
};

export default useRespondToReportMutation;
