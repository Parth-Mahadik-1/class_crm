import { Calendar, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DayPicker } from "react-day-picker";
import "react-day-picker/style.css";

interface DateOfBirthPickerProps {
  id?: string;
  label?: string;
  value?: string;
  onChange: (isoDate: string) => void;
  error?: string;
}

const MIN_YEAR = 1950;

function isoToDisplay(iso: string | undefined): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  const [y, m, d] = iso.split("-");
  return `${d}-${m}-${y}`;
}

function isoToDate(iso: string | undefined): Date | undefined {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return undefined;
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return undefined;
  }
  return dt;
}

function dateToIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parseDmyInput(
  raw: string,
  today: Date
): { valid: true; iso: string; date: Date } | { valid: false; message: string } {
  const match = /^(\d{2})-(\d{2})-(\d{4})$/.exec(raw.trim());
  if (!match) {
    return { valid: false, message: "Use DD-MM-YYYY format." };
  }
  const day = Number(match[1]);
  const month = Number(match[2]);
  const year = Number(match[3]);

  if (year < MIN_YEAR || year > today.getFullYear()) {
    return {
      valid: false,
      message: `Year must be between ${MIN_YEAR} and ${today.getFullYear()}.`,
    };
  }

  const candidate = new Date(year, month - 1, day);
  if (
    candidate.getFullYear() !== year ||
    candidate.getMonth() !== month - 1 ||
    candidate.getDate() !== day
  ) {
    return { valid: false, message: "Enter a valid calendar date." };
  }

  const endOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
    23,
    59,
    59,
    999
  );
  if (candidate > endOfToday) {
    return { valid: false, message: "Date of birth cannot be in the future." };
  }

  return { valid: true, iso: dateToIso(candidate), date: candidate };
}

export function DateOfBirthPicker({
  id = "date_of_birth",
  label = "Date of Birth",
  value = "",
  onChange,
  error,
}: DateOfBirthPickerProps) {
  const today = new Date();
  const startMonth = new Date(MIN_YEAR, 0, 1);
  const endMonth = new Date(today.getFullYear(), today.getMonth(), 1);

  const [open, setOpen] = useState(false);
  const [textInput, setTextInput] = useState(() => isoToDisplay(value));
  const [localError, setLocalError] = useState<string | null>(null);
  const [month, setMonth] = useState<Date>(
    () => isoToDate(value) ?? new Date(2005, 0, 1)
  );
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const formatted = isoToDisplay(value);
    setTextInput(formatted);
    setLocalError(null);
    const parsed = isoToDate(value);
    if (parsed) setMonth(parsed);
  }, [value]);

  useEffect(() => {
    if (!open) return;
    function handleOutsideClick(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", handleOutsideClick);
    window.addEventListener("keydown", handleEscape);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
      window.removeEventListener("keydown", handleEscape);
    };
  }, [open]);

  function handleTextChange(raw: string) {
    setTextInput(raw);
    const trimmed = raw.trim();
    if (trimmed === "") {
      setLocalError(null);
      onChange("");
      return;
    }
    if (trimmed.length === 10) {
      const parsed = parseDmyInput(trimmed, today);
      if (parsed.valid) {
        setLocalError(null);
        setMonth(parsed.date);
        onChange(parsed.iso);
      } else {
        setLocalError(parsed.message);
      }
    } else {
      setLocalError(null);
    }
  }

  function handleBlur() {
    const trimmed = textInput.trim();
    if (trimmed === "") {
      setLocalError(null);
      return;
    }
    const parsed = parseDmyInput(trimmed, today);
    if (!parsed.valid) {
      setLocalError(parsed.message);
    } else {
      setLocalError(null);
      onChange(parsed.iso);
    }
  }

  function handleClear() {
    setTextInput("");
    setLocalError(null);
    onChange("");
  }

  function handleCalendarSelect(selected: Date | undefined) {
    if (!selected) return;
    const iso = dateToIso(selected);
    setTextInput(isoToDisplay(iso));
    setLocalError(null);
    setMonth(selected);
    onChange(iso);
    setOpen(false);
  }

  const displayedError = error || localError;
  const selectedDate = isoToDate(value);

  return (
    <div ref={containerRef} className="relative">
      <label htmlFor={id} className="block text-sm font-medium text-glacier-950">
        {label}
      </label>

      <div className="mt-1.5 flex items-center gap-1.5">
        <div className="relative flex-1">
          <input
            id={id}
            type="text"
            inputMode="numeric"
            placeholder="DD-MM-YYYY"
            value={textInput}
            onChange={(e) => handleTextChange(e.target.value)}
            onBlur={handleBlur}
            aria-invalid={Boolean(displayedError)}
            className={`block min-h-[44px] w-full rounded-xl border bg-white py-2 pl-3.5 pr-11 text-sm text-glacier-950 placeholder-slate-400 focus:outline-none focus:ring-2 ${
              displayedError
                ? "border-rose-400 focus:border-rose-500 focus:ring-rose-500/20"
                : "border-glacier-200 focus:border-glacier-600 focus:ring-glacier-400/30"
            }`}
          />
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label="Open date picker"
            className="absolute inset-y-0 right-0 flex min-h-[44px] min-w-[44px] items-center justify-center text-[var(--crm-text-muted)] hover:text-glacier-600"
          >
            <Calendar className="h-4 w-4" />
          </button>
        </div>

        {(textInput || value) && (
          <button
            type="button"
            onClick={handleClear}
            aria-label="Clear date of birth"
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-glacier-200 bg-white px-3 py-2 text-xs font-medium text-[var(--crm-text-secondary)] hover:bg-glacier-50"
          >
            <X className="h-3.5 w-3.5" />
            Clear
          </button>
        )}
      </div>

      {!displayedError && (
        <p className="mt-1 text-xs text-[var(--crm-text-muted)]">
          Format: DD-MM-YYYY (1950 to today)
        </p>
      )}
      {displayedError && (
        <p className="mt-1 text-xs text-rose-600">{displayedError}</p>
      )}

      {open && (
        <div className="crm-drop-enter absolute left-0 right-0 z-30 mt-2 w-max max-w-[calc(100vw-2rem)] overflow-x-auto rounded-2xl border border-glacier-200 bg-white/95 p-2.5 shadow-[var(--shadow-glacier-lg)] backdrop-blur-xl sm:right-auto sm:p-3">
          <DayPicker
            mode="single"
            selected={selectedDate}
            onSelect={handleCalendarSelect}
            month={month}
            onMonthChange={setMonth}
            captionLayout="dropdown"
            startMonth={startMonth}
            endMonth={endMonth}
            disabled={{ after: today }}
          />
        </div>
      )}
    </div>
  );
}
