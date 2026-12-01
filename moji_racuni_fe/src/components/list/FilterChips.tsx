import { XIcon } from "lucide-react";
import { Button } from "@/components/ui/button";

export type FilterChip = {
  key: string;
  label: string;
  onRemove: () => void;
};

type FilterChipsProps = {
  chips: FilterChip[];
  onClearAll: () => void;
};

const FilterChips = ({ chips, onClearAll }: FilterChipsProps) => {
  if (chips.length === 0) {
    return null;
  }

  return (
    <ul
      aria-label="Zadati filteri"
      className="flex flex-wrap items-center gap-2"
    >
      {chips.map((chip) => (
        <li key={chip.key} className="min-w-0">
          <Button
            variant="secondary"
            size="sm"
            aria-label={`Ukloni filter ${chip.label}`}
            className="h-7 max-w-full rounded-full"
            onClick={chip.onRemove}
          >
            <span className="truncate">{chip.label}</span>
            <XIcon data-icon="inline-end" aria-hidden="true" />
          </Button>
        </li>
      ))}
      <li>
        <Button
          variant="link"
          size="sm"
          className="h-7 px-1"
          onClick={onClearAll}
        >
          Obriši sve
        </Button>
      </li>
    </ul>
  );
};

export default FilterChips;
