import React, { useMemo, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "../../lib/utils";
import { Button } from "./button";

export interface DateRangeSelection {
  from: Date | null;
  to: Date | null;
}

export interface RangeCalendarProps {
  selected: DateRangeSelection;
  onSelect: (range: DateRangeSelection) => void;
  numberOfMonths?: 1 | 2;
  maxDate?: Date;
  className?: string;
}

const WEEKDAYS_FR = ["Lu", "Ma", "Me", "Je", "Ve", "Sa", "Di"];

const MONTHS_FR = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function isSameDay(a: Date | null, b: Date | null): boolean {
  if (!a || !b) return false;
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function addMonths(base: Date, delta: number): Date {
  return new Date(base.getFullYear(), base.getMonth() + delta, 1);
}

function buildMonthGrid(monthDate: Date): (Date | null)[] {
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDayOfMonth = new Date(year, month, 1);
  // Monday-first index (0 = Monday, 6 = Sunday)
  const leadingEmpty = (firstDayOfMonth.getDay() + 6) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: (Date | null)[] = [];
  for (let i = 0; i < leadingEmpty; i++) {
    cells.push(null);
  }
  for (let day = 1; day <= daysInMonth; day++) {
    cells.push(new Date(year, month, day));
  }
  while (cells.length % 7 !== 0) {
    cells.push(null);
  }
  return cells;
}

export function RangeCalendar({
  selected,
  onSelect,
  numberOfMonths = 2,
  maxDate,
  className,
}: RangeCalendarProps) {
  const initialAnchor = useMemo(() => {
    const ref = selected.to || selected.from || new Date();
    const first = new Date(ref.getFullYear(), ref.getMonth(), 1);
    return numberOfMonths === 2 ? addMonths(first, -1) : first;
  }, [numberOfMonths, selected.from, selected.to]);

  const [displayMonth, setDisplayMonth] = useState<Date>(initialAnchor);
  const [hoverDate, setHoverDate] = useState<Date | null>(null);

  const today = useMemo(() => startOfDay(new Date()), []);
  const maxAllowed = useMemo(() => (maxDate ? startOfDay(maxDate) : null), [maxDate]);

  const monthsToRender = useMemo(() => {
    const list: Date[] = [displayMonth];
    if (numberOfMonths === 2) {
      list.push(addMonths(displayMonth, 1));
    }
    return list;
  }, [displayMonth, numberOfMonths]);

  const handleDayClick = (day: Date) => {
    const normalized = startOfDay(day);
    if (maxAllowed && normalized.getTime() > maxAllowed.getTime()) return;

    // Start a fresh selection if none or both ends are already chosen
    if (!selected.from || (selected.from && selected.to)) {
      onSelect({ from: normalized, to: null });
      setHoverDate(null);
      return;
    }

    const fromTime = startOfDay(selected.from).getTime();
    const clickTime = normalized.getTime();
    if (clickTime < fromTime) {
      onSelect({ from: normalized, to: startOfDay(selected.from) });
    } else {
      onSelect({ from: startOfDay(selected.from), to: normalized });
    }
    setHoverDate(null);
  };

  // Compute effective highlight endpoints (including hover preview when selecting second date)
  const previewStart = selected.from ? startOfDay(selected.from) : null;
  const previewEndRaw =
    selected.to
      ? startOfDay(selected.to)
      : previewStart && hoverDate
      ? startOfDay(hoverDate)
      : null;

  let rangeMin: Date | null = null;
  let rangeMax: Date | null = null;
  if (previewStart && previewEndRaw) {
    if (previewStart.getTime() <= previewEndRaw.getTime()) {
      rangeMin = previewStart;
      rangeMax = previewEndRaw;
    } else {
      rangeMin = previewEndRaw;
      rangeMax = previewStart;
    }
  } else if (previewStart) {
    rangeMin = previewStart;
    rangeMax = previewStart;
  }

  return (
    <div className={cn("select-none", className)}>
      <div className="flex flex-col sm:flex-row gap-6">
        {monthsToRender.map((monthDate, monthIdx) => {
          const cells = buildMonthGrid(monthDate);
          const monthLabel = `${MONTHS_FR[monthDate.getMonth()]} ${monthDate.getFullYear()}`;
          const isFirst = monthIdx === 0;
          const isLast = monthIdx === monthsToRender.length - 1;

          return (
            <div key={`${monthDate.getFullYear()}-${monthDate.getMonth()}`} className="w-[260px]">
              {/* Month Header */}
              <div className="flex items-center justify-between mb-3 h-8">
                {isFirst ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-lg"
                    onClick={() => setDisplayMonth((prev) => addMonths(prev, -1))}
                    aria-label="Mois précédent"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                ) : (
                  <div className="w-7" />
                )}

                <span className="text-sm font-semibold text-foreground">{monthLabel}</span>

                {isLast ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="icon"
                    className="h-7 w-7 rounded-lg"
                    onClick={() => setDisplayMonth((prev) => addMonths(prev, 1))}
                    aria-label="Mois suivant"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                ) : (
                  <div className="w-7" />
                )}
              </div>

              {/* Weekday Headers */}
              <div className="grid grid-cols-7 mb-1">
                {WEEKDAYS_FR.map((wd) => (
                  <div
                    key={wd}
                    className="h-8 flex items-center justify-center text-[11px] font-medium text-muted-foreground"
                  >
                    {wd}
                  </div>
                ))}
              </div>

              {/* Days Grid */}
              <div className="grid grid-cols-7 gap-y-1">
                {cells.map((day, cellIdx) => {
                  if (!day) {
                    return <div key={`empty-${cellIdx}`} className="h-8" />;
                  }

                  const dayTime = day.getTime();
                  const isDisabled = maxAllowed ? dayTime > maxAllowed.getTime() : false;
                  const isToday = isSameDay(day, today);
                  const isStart = isSameDay(day, rangeMin);
                  const isEnd = isSameDay(day, rangeMax);
                  const isInRange =
                    rangeMin &&
                    rangeMax &&
                    dayTime > rangeMin.getTime() &&
                    dayTime < rangeMax.getTime();

                  return (
                    <div
                      key={day.toISOString()}
                      className={cn(
                        "h-8 flex items-center justify-center relative",
                        isInRange && "bg-primary/12 dark:bg-primary/20",
                        isStart && rangeMax && !isEnd && "bg-primary/12 dark:bg-primary/20 rounded-l-lg",
                        isEnd && rangeMin && !isStart && "bg-primary/12 dark:bg-primary/20 rounded-r-lg"
                      )}
                    >
                      <button
                        type="button"
                        disabled={isDisabled}
                        onClick={() => handleDayClick(day)}
                        onMouseEnter={() => {
                          if (!isDisabled && selected.from && !selected.to) {
                            setHoverDate(day);
                          }
                        }}
                        onMouseLeave={() => {
                          if (selected.from && !selected.to) {
                            setHoverDate(null);
                          }
                        }}
                        className={cn(
                          "h-8 w-8 rounded-lg text-xs font-mono tabular-nums transition-colors flex items-center justify-center cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          isDisabled && "opacity-35 cursor-not-allowed",
                          !isDisabled && !isStart && !isEnd && "hover:bg-accent hover:text-accent-foreground",
                          (isStart || isEnd) &&
                            "bg-primary text-primary-foreground font-semibold shadow-sm",
                          isToday &&
                            !isStart &&
                            !isEnd &&
                            "border border-primary/50 text-primary font-semibold"
                        )}
                      >
                        {day.getDate()}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default RangeCalendar;
