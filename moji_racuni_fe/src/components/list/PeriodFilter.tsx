import DateRangePicker from "@/components/common/DateRangePicker";
import { Field, FieldLabel } from "@/components/ui/field";
import { fromIsoDates, toIsoDates } from "@/lib/dateRanges";

type PeriodFilterProps = {
  id: string;
  /** Kalendarski dani GGGG-MM-DD (granice uključene). */
  from?: string;
  to?: string;
  onChange: (from: string | undefined, to: string | undefined) => void;
};

const PeriodFilter = ({ id, from, to, onChange }: PeriodFilterProps) => (
  <Field>
    <FieldLabel id={`${id}-oznaka`} htmlFor={id}>
      Period
    </FieldLabel>
    <DateRangePicker
      id={id}
      labelId={`${id}-oznaka`}
      value={fromIsoDates(from, to)}
      onChange={(value) => {
        const dates = toIsoDates(value);
        onChange(dates.from, dates.to);
      }}
    />
  </Field>
);

export default PeriodFilter;
