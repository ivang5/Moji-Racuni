import { ArrowUpDownIcon } from "lucide-react";
import { cn } from "cn";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type SortSelectProps<V extends string> = {
  id: string;
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  className?: string;
};

/** Sortiranje liste: jedna lista kombinovanih opcija (polje + smer). */
const SortSelect = <V extends string>({
  id,
  options,
  value,
  onChange,
  className,
}: SortSelectProps<V>) => (
  <Select
    items={options}
    value={value}
    onValueChange={(next) => {
      if (next !== null) {
        onChange(next);
      }
    }}
  >
    <SelectTrigger
      id={id}
      aria-label="Sortiranje"
      className={cn("w-full md:w-52", className)}
    >
      <ArrowUpDownIcon aria-hidden="true" className="text-muted-foreground" />
      <SelectValue />
    </SelectTrigger>
    <SelectContent align="end" alignItemWithTrigger={false}>
      {options.map((option) => (
        <SelectItem key={option.value} value={option.value}>
          {option.label}
        </SelectItem>
      ))}
    </SelectContent>
  </Select>
);

export default SortSelect;
