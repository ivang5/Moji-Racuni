import { useEffect, useEffectEvent, useState } from "react";
import {
  Field,
  FieldError,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from "@/components/ui/input-group";

const PRICE_DEBOUNCE_MS = 500;

// Iznos u dinarima: do 9 cifara i najviše dve decimale (zarez ili tačka)
const AMOUNT = /^\d{1,9}([.,]\d{1,2})?$/;

type Parsed = { value: number | undefined; valid: boolean };

const parseAmount = (text: string): Parsed => {
  const trimmed = text.trim();
  if (!trimmed) {
    return { value: undefined, valid: true };
  }
  return AMOUNT.test(trimmed)
    ? { value: Number(trimmed.replace(",", ".")), valid: true }
    : { value: undefined, valid: false };
};

const formatAmount = (value: number | undefined) =>
  value === undefined ? "" : String(value).replace(".", ",");

type PriceRangeFilterProps = {
  id: string;
  from?: number;
  to?: number;
  onChange: (from: number | undefined, to: number | undefined) => void;
};

/** Opseg cene (od–do, uključivo); primenjuje se dok se kuca, kada su oba iznosa ispravna. */
const PriceRangeFilter = ({
  id,
  from,
  to,
  onChange,
}: PriceRangeFilterProps) => {
  const [fromText, setFromText] = useState(formatAmount(from));
  const [toText, setToText] = useState(formatAmount(to));
  const [applied, setApplied] = useState({ from, to });

  const parsedFrom = parseAmount(fromText);
  const parsedTo = parseAmount(toText);

  if (applied.from !== from || applied.to !== to) {
    setApplied({ from, to });
    if (parsedFrom.value !== from || !parsedFrom.valid) {
      setFromText(formatAmount(from));
    }
    if (parsedTo.value !== to || !parsedTo.valid) {
      setToText(formatAmount(to));
    }
  }

  const inverted =
    parsedFrom.value !== undefined &&
    parsedTo.value !== undefined &&
    parsedFrom.value > parsedTo.value;
  const valid = parsedFrom.valid && parsedTo.valid && !inverted;
  const changed = parsedFrom.value !== from || parsedTo.value !== to;

  const applyDebounced = useEffectEvent(
    (nextFrom: number | undefined, nextTo: number | undefined) =>
      onChange(nextFrom, nextTo),
  );

  useEffect(() => {
    if (!valid || !changed) {
      return;
    }
    const timer = window.setTimeout(
      () => applyDebounced(parsedFrom.value, parsedTo.value),
      PRICE_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [valid, changed, parsedFrom.value, parsedTo.value]);

  let error: string | undefined;
  if (!parsedFrom.valid || !parsedTo.valid) {
    error = "Unesite iznos u dinarima, npr. 1500 ili 1500,50.";
  } else if (inverted) {
    error = "Cena do ne može biti manja od cene od.";
  }
  const errorId = `${id}-greska`;

  const amountField = (
    key: "od" | "do",
    label: string,
    text: string,
    setText: (value: string) => void,
    invalid: boolean,
  ) => (
    <Field data-invalid={invalid || undefined}>
      <FieldLabel htmlFor={`${id}-${key}`} className="font-normal">
        {label}
      </FieldLabel>
      <InputGroup>
        <InputGroupInput
          id={`${id}-${key}`}
          inputMode="decimal"
          autoComplete="off"
          placeholder={key === "od" ? "0" : "bez limita"}
          value={text}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? errorId : undefined}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && valid && changed) {
              onChange(parsedFrom.value, parsedTo.value);
            }
          }}
        />
        <InputGroupAddon align="inline-end">
          <InputGroupText>RSD</InputGroupText>
        </InputGroupAddon>
      </InputGroup>
    </Field>
  );

  return (
    <FieldSet className="gap-3">
      <FieldLegend variant="label" className="mb-2">
        Cena
      </FieldLegend>
      <div className="grid grid-cols-2 gap-3">
        {amountField("od", "Od", fromText, setFromText, !parsedFrom.valid)}
        {amountField(
          "do",
          "Do",
          toText,
          setToText,
          !parsedTo.valid || inverted,
        )}
      </div>
      {error && <FieldError id={errorId}>{error}</FieldError>}
    </FieldSet>
  );
};

export default PriceRangeFilter;
