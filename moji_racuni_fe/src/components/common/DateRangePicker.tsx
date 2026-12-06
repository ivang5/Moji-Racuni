import { useId, useState } from "react";
import { CalendarRangeIcon } from "lucide-react";
import type { DateRange as DayPickerRange } from "react-day-picker";
import { srLatn } from "react-day-picker/locale";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import useIsDesktop from "@/hooks/useIsDesktop";
import {
  DATE_RANGE_PRESETS,
  type DateRangePreset,
  type DateRangeValue,
  findDateRangePreset,
  formatDateRange,
  getCalendarBounds,
} from "@/lib/dateRanges";

type DateRangePickerProps = {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  id?: string;
  /** id oznake polja: ime dugmeta je tada oznaka sa izabranim periodom ("Period Ova godina"). */
  labelId?: string;
  presets?: readonly DateRangePreset[];
  disabled?: boolean;
  align?: "start" | "center" | "end";
  className?: string;
};

const DateRangePicker = ({
  value,
  onChange,
  id,
  labelId,
  presets = DATE_RANGE_PRESETS,
  disabled,
  align = "start",
  className,
}: DateRangePickerProps) => {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DayPickerRange | undefined>();
  const isDesktop = useIsDesktop();
  const valueId = useId();
  const bounds = getCalendarBounds();
  const activePreset = findDateRangePreset(value, presets);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraft(value.from ? { from: value.from, to: value.to } : undefined);
    }
    setOpen(nextOpen);
  };

  const apply = (nextValue: DateRangeValue) => {
    onChange(nextValue);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger
        disabled={disabled}
        render={
          <Button
            id={id}
            aria-labelledby={labelId ? `${labelId} ${valueId}` : undefined}
            variant="outline"
            className={cn("w-full justify-start font-normal", className)}
          />
        }
      >
        <CalendarRangeIcon data-icon="inline-start" />
        <span id={valueId}>{formatDateRange(value, presets)}</span>
      </PopoverTrigger>
      <PopoverContent
        align={align}
        className="w-auto max-w-[calc(100vw-2rem)] gap-0 p-0 md:flex-row"
      >
        <div
          role="group"
          aria-label="Predefinisani periodi"
          className="flex flex-wrap gap-1 border-b p-3 md:w-36 md:flex-col md:border-r md:border-b-0"
        >
          {presets.map((preset) => (
            <Button
              key={preset.id}
              variant={preset.id === activePreset?.id ? "secondary" : "ghost"}
              size="sm"
              aria-pressed={preset.id === activePreset?.id}
              className="md:justify-start"
              onClick={() => apply(preset.getRange())}
            >
              {preset.label}
            </Button>
          ))}
        </div>
        <div className="flex flex-col">
          <Calendar
            mode="range"
            locale={srLatn}
            captionLayout="dropdown"
            numberOfMonths={isDesktop ? 2 : 1}
            // Sa dva meseca bi se kraj perioda video i među danima susednog meseca
            showOutsideDays={!isDesktop}
            startMonth={bounds.startMonth}
            endMonth={bounds.endMonth}
            defaultMonth={draft?.from}
            selected={draft}
            onSelect={setDraft}
            resetOnSelect
            autoFocus
          />
          <div className="flex items-center justify-end gap-2 border-t p-3">
            <Button variant="outline" size="sm" onClick={() => setOpen(false)}>
              Odustani
            </Button>
            <Button
              size="sm"
              disabled={!draft?.from || !draft.to}
              onClick={() => apply({ from: draft?.from, to: draft?.to })}
            >
              Primeni
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
};

export default DateRangePicker;
