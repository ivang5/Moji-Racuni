import { dateTimeFormatter, formatPrice } from "../utils/utils";
import type { Item, ReceiptFull } from "../types/api";

type ReceiptProps = {
  receiptInfo: ReceiptFull;
  fullWidth?: boolean;
};

// Komadi se prikazuju kao ceo broj, mere (kg, l...) sa decimalama koje je BE vratio
const formatQuantity = (item: Item) =>
  item.measurementUnit === "KOM"
    ? Math.round(Number(item.quantity))
    : item.quantity;

const Receipt = ({ receiptInfo, fullWidth = false }: ReceiptProps) => {
  return (
    <div className={`receipt${fullWidth ? " receipt--full-width" : ""}`}>
      <h4 className="receipt__title">Račun #{receiptInfo.receipt.id}</h4>
      <div className="receipt__body">
        <h5 className="pt-1 t-center">
          {receiptInfo.company.name} - {receiptInfo.company.tin}
        </h5>
        <p className="receipt__date fw-bold">
          {dateTimeFormatter(receiptInfo.receipt.date)}
        </p>
        <ul className="receipt__items pt-1">
          {receiptInfo.items.map((item) => (
            <li key={item.id} className="receipt__item">
              <p>
                {item.name} ({item.measurementUnit}) ({item.vatType}%)
              </p>
              <div className="receipt__item-row">
                <div className="receipt__item-row-pq">
                  <span>{formatPrice(item.price)}</span>
                  <span> ({formatQuantity(item)})</span>
                </div>
                <span>
                  {formatPrice(Number(item.price) * Number(item.quantity))}
                </span>
              </div>
            </li>
          ))}
        </ul>
        <div className="receipt__price pt-1">
          <div className="receipt__price-total fw-bold">
            <span>Ukupno:</span>
            <span>{formatPrice(receiptInfo.receipt.totalPrice)}</span>
          </div>
          <div className="receipt__price-vat fw-bold">
            <span>PDV:</span>
            <span>{formatPrice(receiptInfo.receipt.totalVat)}</span>
          </div>
        </div>
        <a
          className="receipt__link mt-2"
          href={receiptInfo.receipt.link}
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
