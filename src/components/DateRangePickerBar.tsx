import React, { useMemo, useState } from "react";
import { Calendar as CalendarIcon, RotateCcw, X } from "lucide-react";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "./ui/popover";
import { DateRangeSelection, RangeCalendar } from "./ui/calendar";
import { cn } from "../lib/utils";

export interface DateRangePickerBarProps {
  value: DateRangeSelection;
  onChange: (next: DateRangeSelection) => void;
  totalCount?: number;
  filteredCount?: number;
  className?: string;
}

type PresetId = "all" | "today" | "7d" | "14d" | "30d" | "this_month" | "last_month";

function toDateInputValue(d: Date | null): string {
  if (!d || Number.isNaN(d.getTime())) return "";
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

function parseDateInputValue(raw: string): Date | null {
  if (!raw) return null;
  const parts = raw.split("-");
  if (parts.length !== 3) return null;
  const year = Number(parts[0]);
  const month = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  const parsed = new Date(year, month, day);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function sameDay(a: Date | null, b: Date | null): boolean {
  if (!a && !b) return true;
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function formatShortFr(d: Date): string {
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getPresetRange(preset: PresetId, now = new Date()): DateRangeSelection {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  switch (preset) {
    case "all":
      return { from: null, to: null };
    case "today":
      return { from: today, to: today };
    case "7d":
      return {
        from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6),
        to: today,
      };
    case "14d":
      return {
        from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 13),
        to: today,
      };
    case "30d":
      return {
        from: new Date(today.getFullYear(), today.getMonth(), today.getDate() - 29),
        to: today,
      };
    case "this_month":
      return {
        from: new Date(today.getFullYear(), today.getMonth(), 1),
        to: today,
      };
    case "last_month":
      return {
        from: new Date(today.getFullYear(), today.getMonth() - 1, 1),
        to: new Date(today.getFullYear(), today.getMonth(), 0),
      };
  }
}

const PRESET_OPTIONS: { id: PresetId; label: string }[] = [
  { id: "all", label: "Tout" },
  { id: "today", label: "Aujourd'hui" },
  { id: "7d", label: "7 jours" },
  { id: "14d", label: "14 jours" },
  { id: "30d", label: "30 jours" },
  { id: "this_month", label: "Ce mois" },
  { id: "last_month", label: "Mois dernier" },
];

export function DateRangePickerBar({
  value,
  onChange,
  totalCount,
  filteredCount,
  className,
}: DateRangePickerBarProps) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<DateRangeSelection>(value);

  const hasCustomRange = Boolean(value.from || value.to);

  const activePreset = useMemo<PresetId | null>(() => {
    if (!value.from && !value.to) return "all";
    const now = new Date();
    for (const option of PRESET_OPTIONS) {
      if (option.id === "all") continue;
      const expected = getPresetRange(option.id, now);
      if (sameDay(value.from, expected.from) && sameDay(value.to, expected.to)) {
        return option.id;
      }
    }
    return null;
  }, [value.from, value.to]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setDraft(value);
    }
    setOpen(nextOpen);
  };

  const handlePresetClick = (preset: PresetId) => {
    const next = getPresetRange(preset);
    setDraft(next);
    onChange(next);
    setOpen(false);
  };

  const handleApplyDraft = () => {
    let nextFrom = draft.from;
    let nextTo = draft.to;
    if (nextFrom && !nextTo) {
      nextTo = nextFrom;
    } else if (!nextFrom && nextTo) {
      nextFrom = nextTo;
    } else if (nextFrom && nextTo && nextFrom.getTime() > nextTo.getTime()) {
      const tmp = nextFrom;
      nextFrom = nextTo;
      nextTo = tmp;
    }
    onChange({ from: nextFrom, to: nextTo });
    setOpen(false);
  };

  const handleClear = () => {
    const empty = { from: null, to: null };
    setDraft(empty);
    onChange(empty);
    setOpen(false);
  };

  const triggerLabel = useMemo(() => {
    if (value.from && value.to) {
      if (sameDay(value.from, value.to)) {
        return formatShortFr(value.from);
      }
      return `${formatShortFr(value.from)} – ${formatShortFr(value.to)}`;
    }
    if (value.from) {
      return `Depuis le ${formatShortFr(value.from)}`;
    }
    if (value.to) {
      return `Jusqu'au ${formatShortFr(value.to)}`;
    }
    return "Période personnalisée";
  }, [value.from, value.to]);

  return (
    <div
      className={cn(
        "flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-white/10 bg-white/95 dark:bg-white/5 px-4 py-3 backdrop-blur-md shadow-sm",
        className
      )}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {/* Left: Quick Time Presets */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium text-muted-foreground mr-1">
          Période d'analyse
        </span>
        <div
          className="flex flex-wrap items-center gap-1 rounded-xl bg-slate-100 dark:bg-white/5 p-1 border border-slate-200/70 dark:border-white/5"
          role="group"
          aria-label="Préréglages de période"
        >
          {PRESET_OPTIONS.map((preset) => {
            const isActive = activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handlePresetClick(preset.id)}
                className={cn(
                  "px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer",
                  isActive
                    ? "bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm"
                    : "text-slate-500 hover:text-slate-800 dark:hover:text-slate-200"
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Right: Custom Popover Calendar + Counts + Reset */}
      <div className="flex flex-wrap items-center gap-2.5">
        {typeof filteredCount === "number" && typeof totalCount === "number" && (
          <span className="text-xs text-muted-foreground font-mono tabular-nums mr-1">
            {hasCustomRange
              ? `${filteredCount} / ${totalCount} tx`
              : `${totalCount} tx`}
          </span>
        )}

        <Popover open={open} onOpenChange={handleOpenChange}>
          <PopoverTrigger asChild>
            <Button
              type="button"
              variant={hasCustomRange ? "default" : "outline"}
              size="default"
              className={cn(
                "justify-start text-left font-medium h-9 px-3 gap-2",
                !hasCustomRange && "bg-slate-50/70 dark:bg-black/20"
              )}
              aria-label="Choisir une plage de dates personnalisée"
            >
              <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
              <span className="font-mono text-xs tabular-nums">{triggerLabel}</span>
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-auto max-w-[95vw] p-4">
            <div className="space-y-4">
              {/* Direct Date Inputs for exact keyboard/input selection */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pb-3 border-b border-border">
                <div className="space-y-1">
                  <label
                    htmlFor="date-range-start"
                    className="text-xs font-medium text-muted-foreground block"
                  >
                    Date de début
                  </label>
                  <Input
                    id="date-range-start"
                    type="date"
                    value={toDateInputValue(draft.from)}
                    max={toDateInputValue(new Date())}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        from: parseDateInputValue(e.target.value),
                      }))
                    }
                    className="h-9 text-xs font-mono tabular-nums"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="date-range-end"
                    className="text-xs font-medium text-muted-foreground block"
                  >
                    Date de fin
                  </label>
                  <Input
                    id="date-range-end"
                    type="date"
                    value={toDateInputValue(draft.to)}
                    max={toDateInputValue(new Date())}
                    onChange={(e) =>
                      setDraft((prev) => ({
                        ...prev,
                        to: parseDateInputValue(e.target.value),
                      }))
                    }
                    className="h-9 text-xs font-mono tabular-nums"
                  />
                </div>
              </div>

              {/* Visual Range Calendar */}
              <RangeCalendar
                selected={draft}
                onSelect={setDraft}
                numberOfMonths={2}
                maxDate={new Date()}
              />

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-3 pt-3 border-t border-border">
                <span className="text-[11px] text-muted-foreground font-mono tabular-nums">
                  {draft.from && draft.to
                    ? `${formatShortFr(draft.from)} → ${formatShortFr(draft.to)}`
                    : draft.from
                    ? `Début : ${formatShortFr(draft.from)} (choisir fin)`
                    : "Sélectionnez une plage de dates"}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleClear}
                  >
                    <X className="h-3.5 w-3.5" />
                    Effacer
                  </Button>
                  <Button
                    type="button"
                    variant="default"
                    size="sm"
                    onClick={handleApplyDraft}
                    disabled={!draft.from && !draft.to}
                  >
                    Appliquer
                  </Button>
                </div>
              </div>
            </div>
          </PopoverContent>
        </Popover>

        {hasCustomRange && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleClear}
            title="Réinitialiser la période"
            aria-label="Réinitialiser la période"
            className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Réinitialiser</span>
          </Button>
        )}
      </div>
    </div>
  );
}

export default DateRangePickerBar;
