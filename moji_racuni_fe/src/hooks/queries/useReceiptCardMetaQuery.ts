import { skipToken, useQuery } from "@tanstack/react-query";
import { getCompanyUnit } from "../../services/companyService";
import { getReceiptItems } from "../../services/receiptService";
import { receiptKeys } from "../../services/queryKeys";

// Prodajno mesto i broj stavki za karticu računa (dva zahteva po kartici)
const useReceiptCardMetaQuery = (
  companyUnitId: number | null,
  receiptId: number,
) =>
  useQuery({
    queryKey: [...receiptKeys.detail(receiptId), "card-meta", companyUnitId],
    queryFn:
      companyUnitId !== null
        ? async () => {
            const [companyUnit, items] = await Promise.all([
              getCompanyUnit(companyUnitId),
              getReceiptItems(receiptId),
            ]);
            return { companyUnit, itemsCount: items.length };
          }
        : skipToken,
  });

export default useReceiptCardMetaQuery;
