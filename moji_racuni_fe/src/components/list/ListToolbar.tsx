import type { ReactNode } from "react";
import FilterChips, { type FilterChip } from "./FilterChips";
import FiltersPanel from "./FiltersPanel";
import SearchInput from "./SearchInput";
import SortSelect from "./SortSelect";

type ListToolbarProps<S extends string> = {
  id: string;
  search: {
    label: string;
    placeholder: string;
    value?: string;
    onChange: (value: string | undefined) => void;
  };
  sort: {
    options: readonly { value: S; label: string }[];
    value: S;
    onChange: (value: S) => void;
  };
  filters?: ReactNode;
  chips?: FilterChip[];
  onClearFilters?: () => void;
  onClearAll: () => void;
  resultCount?: number;
};

const ListToolbar = <S extends string>({
  id,
  search,
  sort,
  filters,
  chips = [],
  onClearFilters,
  onClearAll,
  resultCount,
}: ListToolbarProps<S>) => {
  const searchId = `${id}-pretraga`;

  const removeChip = (chip: FilterChip) => {
    chip.onRemove();
    // Dugme uklonjenog filtera nestaje: fokus ide na pretragu umesto na početak stranice
    document.getElementById(searchId)?.focus();
  };

  return (
    <div className="flex flex-col gap-3 pb-4">
      <div
        role="search"
        aria-label={search.label}
        className="flex flex-col gap-2 md:flex-row md:items-center"
      >
        <SearchInput
          id={searchId}
          label={search.label}
          placeholder={search.placeholder}
          value={search.value}
          onChange={search.onChange}
          className="bg-background md:flex-1"
        />
        <div className="flex gap-2">
          {filters && (
            <FiltersPanel
              activeCount={chips.length}
              resultCount={resultCount}
              onClear={onClearFilters ?? onClearAll}
              className="flex-1 md:flex-none"
            >
              {filters}
            </FiltersPanel>
          )}
          <SortSelect
            id={`${id}-sortiranje`}
            options={sort.options}
            value={sort.value}
            onChange={sort.onChange}
            className="min-w-0 flex-1 bg-background md:flex-none"
          />
        </div>
      </div>
      <FilterChips
        chips={chips.map((chip) => ({
          ...chip,
          onRemove: () => removeChip(chip),
        }))}
        onClearAll={() => {
          onClearAll();
          document.getElementById(searchId)?.focus();
        }}
      />
    </div>
  );
};

export default ListToolbar;
