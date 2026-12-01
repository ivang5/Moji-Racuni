import { useEffect, useEffectEvent, useState, type KeyboardEvent } from "react";
import { SearchIcon, XIcon } from "lucide-react";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { MAX_SEARCH_LENGTH } from "@/lib/listSearchParams";

export const SEARCH_DEBOUNCE_MS = 300;

type SearchInputProps = {
  id: string;
  label: string;
  placeholder: string;
  value?: string;
  onChange: (value: string | undefined) => void;
  className?: string;
};

const SearchInput = ({
  id,
  label,
  placeholder,
  value = "",
  onChange,
  className,
}: SearchInputProps) => {
  const [text, setText] = useState(value);
  const [appliedValue, setAppliedValue] = useState(value);

  if (value !== appliedValue) {
    setAppliedValue(value);
    if (value !== text.trim()) {
      setText(value);
    }
  }

  const applyDebounced = useEffectEvent((term: string) =>
    onChange(term || undefined),
  );

  useEffect(() => {
    const term = text.trim();
    if (term === value) {
      return;
    }
    const timer = window.setTimeout(
      () => applyDebounced(term),
      SEARCH_DEBOUNCE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [text, value]);

  const applyNow = (nextText: string) => {
    const term = nextText.trim();
    if (term !== value) {
      onChange(term || undefined);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      applyNow(text);
    } else if (event.key === "Escape" && text) {
      event.preventDefault();
      setText("");
      applyNow("");
    }
  };

  return (
    <InputGroup className={className}>
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <InputGroupInput
        id={id}
        role="searchbox"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        spellCheck={false}
        maxLength={MAX_SEARCH_LENGTH}
        placeholder={placeholder}
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
      />
      <InputGroupAddon>
        <SearchIcon aria-hidden="true" />
      </InputGroupAddon>
      {text && (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label="Obriši pretragu"
            onClick={() => {
              setText("");
              applyNow("");
              document.getElementById(id)?.focus();
            }}
          >
            <XIcon />
          </InputGroupButton>
        </InputGroupAddon>
      )}
    </InputGroup>
  );
};

export default SearchInput;
