import { dateTimeFormatter, formatPrice } from "../utils/utils";
import type { ReceiptListRow } from "../types/api";

type ReceiptCardProps = Pick<
  ReceiptListRow,
  | "id"
  | "date"
  | "totalPrice"
  | "totalVat"
  | "unitName"
  | "companyTin"
  | "itemsCount"
> & {
  openModal: (id: number) => void;
};

// Red liste ima naziv prodajnog mesta, PIB i broj stavki, pa kartica ne šalje dodatne zahteve
const ReceiptCard = ({
  id,
  date,
  totalPrice,
  totalVat,
  unitName,
  companyTin,
  itemsCount,
  openModal,
}: ReceiptCardProps) => {
  if (!itemsCount) {
    return null;
  }

  return (
    <div className="receipt-card" onClick={() => openModal(id)}>
      <div className="receipt-card__head-wrapper">
        <span className="receipt-card__date">{dateTimeFormatter(date)}</span>
        <h6 className="receipt-card__id">Račun #{id}</h6>
        <h5 className="receipt-card__unit">{unitName}</h5>
        <span className="receipt-card__tin">{companyTin}</span>
        <div className="receipt-card__items-count u-mt-2">
          Broj stavki: {itemsCount}
        </div>
      </div>
      <div className="receipt-card__price-wrapper">
        <div className="receipt-card__price">
          <span className="receipt-card__price-text">Ukupno:</span>
          <span className="receipt-card__price-number">
            {formatPrice(totalPrice)}
          </span>
        </div>
        <div className="receipt-card__price">
          <span className="receipt-card__price-text">PDV:</span>
          <span className="receipt-card__price-number">
            {formatPrice(totalVat)}
          </span>
        </div>
      </div>
    </div>
  );
};

export default ReceiptCard;
