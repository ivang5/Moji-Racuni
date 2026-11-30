import { useState } from "react";
import { CalendarIcon } from "lucide-react";
import { srLatn } from "react-day-picker/locale";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { getCalendarBounds } from "@/lib/dateRanges";
import { dateFormatter } from "@/utils/utils";

type DatePickerProps = {
  value: Date | undefined;
  onChange: (date: Date | undefined) => void;
  id?: string;
  placeholder?: string;
  minDate?: Date;
  maxDate?: Date;
  disabled?: boolean;
  "aria-invalid"?: boolean;
  className?: string;
};

const DatePicker = ({
  value,
  onChange,
  id,
  placeholder = "Izaberite datum",
  minDate,
  maxDate,
  disabled,
  "aria-invalid": ariaInvalid,
  className,
}: DatePickerProps) => {
  const [open, setOpen] = useState(false);
  const bounds = getCalendarBounds();

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        disabled={disabled}
        render={
          <Button
            id={id}
            variant="outline"
            aria-invalid={ariaInvalid}
            className={cn(
              "w-full justify-start font-normal",
              !value && "text-muted-foreground",
              className,
            )}
          />
        }
      >
        <CalendarIcon data-icon="inline-start" />
        {value ? dateFormatter(value) : placeholder}
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar
          mode="single"
          locale={srLatn}
          captionLayout="dropdown"
          startMonth={minDate ?? bounds.startMonth}
          endMonth={maxDate ?? bounds.endMonth}
          defaultMonth={value}
          selected={value}
          disabled={[
            ...(minDate ? [{ before: minDate }] : []),
            ...(maxDate ? [{ after: maxDate }] : []),
          ]}
          onSelect={(date) => {
            onChange(date);
            setOpen(false);
          }}
          autoFocus
        />
      </PopoverContent>
    </Popover>
  );
};

export default DatePicker;
