import { Field, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

// Vrednost opcije "Sve" (filter nije zadat)
const ALL = "__sve__";

type ChoiceFilterProps = {
  id: string;
  label: string;
  options: readonly { value: string; label: string }[];
  value?: string;
  onChange: (value: string | undefined) => void;
  allLabel?: string;
};

/** Filter sa jednom izabranom vrednošću (tip, status); prva opcija je "Sve". */
const ChoiceFilter = ({
  id,
  label,
  options,
  value,
  onChange,
  allLabel = "Sve",
}: ChoiceFilterProps) => {
  const items = [{ value: ALL, label: allLabel }, ...options];
  // Vrednost iz URL-a koje više nema među opcijama (npr. obrisan tip) se i dalje može promeniti
  if (
    value !== undefined &&
    !options.some((option) => option.value === value)
  ) {
    items.push({ value, label: "Nepoznato" });
  }

  return (
    <Field>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={items}
        value={value ?? ALL}
        onValueChange={(next) =>
          onChange(next === null || next === ALL ? undefined : next)
        }
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
};

export default ChoiceFilter;
