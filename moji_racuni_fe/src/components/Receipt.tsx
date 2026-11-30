import { dateTimeFormatter, formatPrice } from "../utils/utils";
import type { Item, ReceiptDetail } from "../types/api";

type ReceiptProps = {
  receipt: ReceiptDetail;
  fullWidth?: boolean;
};

// Komadi se prikazuju kao ceo broj, mere (kg, l...) sa tri decimale (kao u bazi)
const formatQuantity = (item: Item) =>
  item.measurementUnit === "KOM"
    ? Math.round(item.quantity)
    : item.quantity.toFixed(3);

const Receipt = ({ receipt, fullWidth = false }: ReceiptProps) => {
  return (
    <div className={`receipt${fullWidth ? " receipt--full-width" : ""}`}>
      <h4 className="receipt__title">Račun #{receipt.id}</h4>
      <div className="receipt__body">
        <h5 className="u-pt-1 u-t-center">
          {receipt.company
            ? `${receipt.company.name} - ${receipt.company.tin}`
            : "Nepoznato preduzeće"}
        </h5>
        <p className="receipt__date u-fw-bold">
          {dateTimeFormatter(receipt.date)}
        </p>
        <ul className="receipt__items u-pt-1">
          {receipt.items.map((item) => (
            <li key={item.id} className="receipt__item">
              <p>
                {item.name} ({item.measurementUnit}) ({item.vatType}%)
              </p>
              <div className="receipt__item-row">
                <div className="receipt__item-row-pq">
                  <span>{formatPrice(item.price)}</span>
                  <span> ({formatQuantity(item)})</span>
                </div>
                <span>{formatPrice(item.price * item.quantity)}</span>
              </div>
            </li>
          ))}
        </ul>
        <div className="receipt__price u-pt-1">
          <div className="receipt__price-total u-fw-bold">
            <span>Ukupno:</span>
            <span>{formatPrice(receipt.totalPrice)}</span>
          </div>
          <div className="receipt__price-vat u-fw-bold">
            <span>PDV:</span>
            <span>{formatPrice(receipt.totalVat)}</span>
          </div>
        </div>
        <a
          className="receipt__link u-mt-2"
          href={receipt.link}
          target="_blank"
          rel="noopener noreferrer"
        >
          Pogledaj original računa <i className="arrow arrow--right"></i>
        </a>
      </div>
    </div>
  );
};

export default Receipt;
