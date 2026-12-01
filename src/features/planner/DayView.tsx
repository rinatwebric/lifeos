import { AlertTriangle } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { cn } from "@/lib/cn";
import { toDateKey } from "@/lib/dates";
import { formatTimeZone } from "@/lib/timezones";
import { pluralCategory, tmpl } from "@/lib/i18n/format";
import { useLocale, useMessages } from "@/lib/i18n/I18nContext";
import type { BlockType } from "@/types/domain";

import { formatDurationMinutes, type PlannerDay, type PlannerDayBlock } from "./usePlannerDay";
import { decodeDraggedTask, TASK_DRAG_MIME, type DraggedTask } from "./dragTask";

function minutesFromLabel(label: string): number {
  const [hours, minutes] = label.split(":").map(Number);
  return (hours || 0) * 60 + (minutes || 0);
}

function minutesToLabel(minutes: number): string {
  const normalized = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(normalized / 60)).padStart(2, "0")}:${String(normalized % 60).padStart(2, "0")}`;
}

function formatTime(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(now);
}

/** Wall-clock label for now, but only while it lies inside this day's scale. */
function nowWithinDay(day: PlannerDay, now: Date): string | null {
  const start = day.scale.startMinutes;
  const span = Math.max(60, day.scale.endMinutes - start);
  if (day.dateKey !== toDateKey(now, day.timeZone)) return null;
  const label = formatTime(now, day.timeZone);
  const minutes = minutesFromLabel(label);
  return minutes >= start && minutes <= start + span ? label : null;
}

function blockCountLabel(
  count: number,
  t: { blocksOne: string; blocksFew: string; blocksMany: string },
  locale: "en" | "ru",
): string {
  if (count === 1) return t.blocksOne;
  const category = pluralCategory(locale, count);
  return tmpl(category === "few" ? t.blocksFew : t.blocksMany, { count });
}

function describeConflicts(
  day: PlannerDay,
  t: { conflictBoth: string; conflictOverlap: string; conflictSleep: string },
): string {
  const overlaps = day.overlappingBlocks > 0;
  const sleep = day.sleepBlocks > 0;

  if (overlaps && sleep) return t.conflictBoth;
  if (overlaps) return t.conflictOverlap;
  return t.conflictSleep;
}

function DayTimeline({
  day,
  now,
  onDropTask,
}: {
  day: PlannerDay;
  now: Date;
  onDropTask?: (task: DraggedTask, startMinutes: number) => void;
}) {
  const start = day.scale.startMinutes;
  const span = Math.max(60, day.scale.endMinutes - start);
  const [isDragOver, setIsDragOver] = useState(false);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const [trackWidth, setTrackWidth] = useState(0);

  // Block titles only appear when the bar is wide enough to hold them, so the
  // strip reads as "what is planned" instead of anonymous bars.
  useEffect(() => {
    const node = trackRef.current;
    if (!node) return;

    const measure = (px: number) => {
      if (px > 0) setTrackWidth(px);
    };

    measure(node.getBoundingClientRect().width);
    if (typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver((entries) => {
      measure(entries[0]?.contentRect.width ?? 0);
    });
    observer.observe(node);

    return () => observer.disconnect();
  }, []);
  const ticks = Array.from({ length: 5 }, (_, index) => Math.round(start + (span * index) / 4));
  const nowMs = now.getTime();
  const nowLabel = nowWithinDay(day, now);
  const showNow = nowLabel !== null;
  const nowPercent = showNow ? ((minutesFromLabel(nowLabel) - start) / span) * 100 : 0;

  return (
    <div aria-hidden="true">
      <div
        data-day-scale
        ref={trackRef}
        className={cn(
          "relative h-14 rounded-control transition-shadow duration-fast",
          isDragOver && "ring-1 ring-accent",
        )}
        onDragOver={(event) => {
          if (!onDropTask) {
            return;
          }

          event.preventDefault();
          event.dataTransfer.dropEffect = "copy";
          setIsDragOver(true);
        }}
        onDragLeave={() => setIsDragOver(false)}
        onDrop={(event) => {
          if (!onDropTask) {
            return;
          }

          event.preventDefault();
          setIsDragOver(false);
          const task = decodeDraggedTask(event.dataTransfer.getData(TASK_DRAG_MIME));

          if (!task) {
            return;
          }

          // Horizontal position → wall time, snapped to 15 minutes so every
          // drop lands on a readable quarter hour.
          const rect = event.currentTarget.getBoundingClientRect();
          const ratio = rect.width > 0 ? (event.clientX - rect.left) / rect.width : 0;
          const snapped = Math.round((start + ratio * span) / 15) * 15;

          onDropTask(task, Math.min(Math.max(snapped, start), start + span - 15));
        }}
      >
        {/* The window itself: waking hours as a quiet track, so a gap reads as
            free time instead of as missing data. */}
        <span
          className={cn(
            "absolute inset-0 rounded-control border border-line bg-surface-muted transition-colors duration-fast",
            isDragOver && "bg-accent-subtle",
          )}
        />
        {ticks.map((tick) => (
          <span
            key={tick}
            className="absolute inset-y-2.5 w-px bg-line"
            style={{ left: `${((tick - start) / span) * 100}%` }}
          />
        ))}
        {day.blocks.map((block) => {
          const blockStart = minutesFromLabel(block.startLabel);
          const rawEnd = minutesFromLabel(block.endLabel);
          const blockEnd = rawEnd <= blockStart ? rawEnd + 1440 : rawEnd;
          const left = Math.min(100, Math.max(0, ((blockStart - start) / span) * 100));
          const width = Math.min(
            100 - left,
            Math.max(
              1.5,
              ((Math.min(blockEnd, start + span) - Math.max(blockStart, start)) / span) * 100,
            ),
          );
          const isCurrent = Date.parse(block.start) <= nowMs && nowMs < Date.parse(block.end);
          const isPast = Date.parse(block.end) <= nowMs;
          const blockPx = ((width / 100) * trackWidth);
          const showTitle = blockPx >= 72;

          return (
            <span
              key={block.id}
              title={`${block.startLabel}–${block.endLabel} ${block.title}`}
              className={cn(
                "absolute top-1/2 h-5 -translate-y-1/2 overflow-hidden rounded-[5px] border transition-colors duration-fast",
                isCurrent
                  ? "border-accent bg-accent"
                  : isPast
                    ? "border-transparent bg-muted/20"
                    : "border-accent/40 bg-accent-subtle",
              )}
              style={{ left: `${left}%`, width: `${Math.max(0, width)}%` }}
            >
              {showTitle ? (
                <span
                  className={cn(
                    "absolute inset-0 flex items-center px-1.5 text-[10px] font-medium leading-none",
                    isCurrent ? "text-accent-content" : isPast ? "text-muted" : "text-content",
                  )}
                >
                  <span className="truncate">{block.title}</span>
                </span>
              ) : null}
            </span>
          );
        })}
        {showNow ? (
          <>
            <span className="absolute inset-y-1 w-px bg-accent" style={{ left: `${nowPercent}%` }} />
            <span
              className="absolute top-1.5 size-1.5 -translate-x-1/2 rounded-full bg-accent"
              style={{ left: `${nowPercent}%` }}
            />
          </>
        ) : null}
      </div>
      <div className="mt-2 flex justify-between gap-2 text-micro text-muted tabular-nums">
        {ticks.map((tick, index) => (
          <span key={tick} className={cn(index % 2 === 1 && "hidden sm:inline")}>
            {tick === 1440 ? "24:00" : minutesToLabel(tick)}
          </span>
        ))}
      </div>
    </div>
  );
}

/** «Сейчас 13:40» — caption for the marker on the scale, not a second axis label. */
function NowBadge({ day, now }: { day: PlannerDay; now: Date }) {
  const m = useMessages();
  const label = nowWithinDay(day, now);
  if (!label) return null;

  return (
    <span className="text-micro font-medium text-accent tabular-nums">
      {m.common.now} {label}
    </span>
  );
}

function DayStat({
  label,
  minutes,
  unavailable = false,
}: {
  label: string;
  minutes: number;
  unavailable?: boolean;
}) {
  const m = useMessages();
  const locale = useLocale();

  return (
    <div className="space-y-0.5">
      <dt className="text-micro text-muted">{label}</dt>
      <dd className="text-body font-medium text-content tabular-nums">
        {unavailable ? m.planner.unknown : formatDurationMinutes(minutes, locale)}
      </dd>
    </div>
  );
}

function DayBlockRow({
  block,
  onEdit,
  nowMs,
}: {
  block: PlannerDayBlock;
  onEdit?: (block: PlannerDayBlock) => void;
  nowMs: number;
}) {
  const m = useMessages();
  const t = m.planner;
  const locale = useLocale();
  const isCurrent = Date.parse(block.start) <= nowMs && nowMs < Date.parse(block.end);
  const isPast = Date.parse(block.end) <= nowMs;
  const content = (
    <>
      <p
        className={cn(
          "flex shrink-0 items-baseline gap-1 text-ui tabular-nums sm:min-w-32",
          isPast ? "text-muted" : "text-content",
        )}
      >
        <time dateTime={block.start}>{block.startLabel}</time>
        <span aria-hidden="true">–</span>
        <span className="sr-only">{m.common.to}</span>
        <time dateTime={block.end}>{block.endLabel}</time>
      </p>
      <div className="min-w-0 flex-1 space-y-1.5">
        <p
          className={cn("text-ui font-medium text-pretty", isPast ? "text-muted" : "text-content")}
        >
          {block.title}
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge tone={block.blockType === "task" ? "neutral" : "outline"}>
            {m.enums.blockType[block.blockType]}
          </Badge>
          <span className="text-micro text-muted tabular-nums">
            {formatDurationMinutes(block.durationMinutes, locale)}
          </span>
          {block.overlaps ? <Badge tone="danger">{t.overlapsBadge}</Badge> : null}
          {block.crossesSleep ? <Badge tone="danger">{t.outsideBadge}</Badge> : null}
        </div>
      </div>
    </>
  );

  // The row is one hit area once the page passes a handler: an overlay button
  // instead of a nested icon, so the row keeps its layout and the markup stays
  // valid (a <button> may not wrap the row's block content). The hover tint
  // lives on the row, never on the overlay: an opaque overlay would cover the
  // text it sits on.
  return (
    <li
      className={cn(
        "relative flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:gap-4",
        isPast && "bg-surface-muted/40",
        isCurrent && "bg-accent-subtle/30",
        onEdit &&
          "transition-[background-color] duration-fast ease-standard hover:bg-surface-muted",
      )}
    >
      {isCurrent ? (
        <span className="absolute inset-y-4 left-0 w-0.5 bg-accent" aria-hidden="true" />
      ) : null}
      {content}
      {onEdit ? (
        <button
          type="button"
          onClick={() => onEdit(block)}
          aria-label={tmpl(t.editBlock, {
            title: block.title,
            start: block.startLabel,
            end: block.endLabel,
          })}
          className="absolute inset-0 cursor-pointer"
        />
      ) : null}
    </li>
  );
}

function DayViewSkeleton() {
  const m = useMessages();

  return (
    <Card>
      <div role="status" aria-label={m.planner.loadingDay}>
        <span className="sr-only">{m.planner.loadingDay}</span>
        <div className="space-y-3" aria-hidden="true">
          <div className="h-4 w-1/3 rounded-control bg-surface-muted" />
          <div className="h-14 w-full rounded-control bg-surface-muted" />
          <div className="h-14 w-full rounded-control bg-surface-muted" />
        </div>
      </div>
    </Card>
  );
}

function DayViewError({ onRetry }: { onRetry: () => void }) {
  const m = useMessages();

  return (
    <Card>
      <div role="alert" className="space-y-3">
        <p className="text-ui font-medium text-content">{m.planner.loadDayError}</p>
        <p className="text-ui text-muted text-pretty">{m.planner.loadDayHintLong}</p>
        <Button variant="secondary" size="lg" onClick={onRetry}>
          {m.planner.tryAgain}
        </Button>
      </div>
    </Card>
  );
}

export interface DayViewProps {
  day: PlannerDay;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  /**
   * Opens the block editor. Without it the rows stay static text, so the view
   * keeps working for readers that only render the day.
   */
  onEditBlock?: (block: PlannerDayBlock) => void;
  /**
   * A task dropped on the timeline: the view resolves the drop position to a
   * snapped start time and hands both to the page, which owns the editor.
   */
  onDropTask?: (task: DraggedTask, startMinutes: number) => void;
}

export function DayView({
  day,
  isLoading,
  isError,
  onRetry,
  onEditBlock,
  onDropTask,
}: DayViewProps) {
  const m = useMessages();
  const t = m.planner;
  const locale = useLocale();
  const now = new Date();
  const nowMs = now.getTime();
  // Capacity the planner measures against: booked time plus the free windows
  // left inside the waking hours. Unknown waking hours make it unknowable,
  // not zero.
  const capacityTotal = day.hasWakingHours ? day.totals.scheduled + day.totals.free : null;
  const typeTotals = [
    { key: "task", label: t.task, minutes: day.totals.task },
    { key: "break", label: t.break, minutes: day.totals.break },
    { key: "personal", label: t.personal, minutes: day.totals.personal },
  ].filter((stat) => stat.minutes > 0);

  if (isLoading) {
    return <DayViewSkeleton />;
  }

  if (isError) {
    return <DayViewError onRetry={onRetry} />;
  }

  if (day.isEmpty) {
    // One surface, one instruction: the scale itself is the drop target, and
    // the task panel above already carries the next step. A second empty-state
    // card would only repeat the same three sentences.
    return (
      <Card className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-ui font-medium text-content">{t.dayScale}</h2>
          <NowBadge day={day} now={now} />
        </div>
        <p className="text-micro text-muted text-pretty">{t.dropHint}</p>
        <DayTimeline day={day} now={now} onDropTask={onDropTask} />
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-ui font-medium text-content">{t.daySummary}</h2>
          <NowBadge day={day} now={now} />
        </div>
        <DayTimeline day={day} now={now} onDropTask={onDropTask} />
        {/* Only what happened: zero types are noise, and «scheduled» is the
            capacity line's job, so the breakdown never repeats it. */}
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {typeTotals.map((stat) => (
            <DayStat key={stat.key} label={stat.label} minutes={stat.minutes} />
          ))}
          <DayStat label={t.free} minutes={day.totals.free} unavailable={!day.hasWakingHours} />
        </dl>
        {capacityTotal !== null ? (
          <div className="space-y-1.5">
            <ProgressBar
              value={(day.totals.scheduled / capacityTotal) * 100}
              label={t.capacityAria}
            />
            <p className="text-micro text-muted tabular-nums">
              {tmpl(t.capacity, {
                used: formatDurationMinutes(day.totals.scheduled, locale),
                total: formatDurationMinutes(capacityTotal, locale),
              })}
            </p>
          </div>
        ) : null}
        <p className="text-micro text-muted tabular-nums">
          {tmpl(t.timesIn, { timeZone: formatTimeZone(day.timeZone, locale) ?? day.timeZone })} ·{" "}
          <span className="whitespace-nowrap">
            {tmpl(t.dayRuns, { start: day.scale.startLabel, end: day.scale.endLabel })}
          </span>
        </p>
        {day.hasConflicts ? (
          <div className="flex items-start gap-2 rounded-control border border-danger-border bg-danger-subtle p-3">
            <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
            <div className="space-y-1">
              <p className="text-ui font-medium text-content">{t.checkSchedule}</p>
              <p className="text-ui text-muted text-pretty">{describeConflicts(day, t)}</p>
            </div>
          </div>
        ) : null}
      </Card>

      <Card className="space-y-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-ui font-medium text-content">{t.blocks}</h2>
          <span className="text-micro text-muted tabular-nums">
            {blockCountLabel(day.blocks.length, t, locale)}
          </span>
        </div>
        <ol className="space-y-3">
          {day.blocks.map((block) => (
            <DayBlockRow key={block.id} block={block} onEdit={onEditBlock} nowMs={nowMs} />
          ))}
        </ol>
      </Card>

      <Card className="space-y-3">
        <h2 className="text-ui font-medium text-content">{t.freeTime}</h2>
        {!day.hasWakingHours ? (
          <p className="text-ui text-muted text-pretty">{t.freeTimeNoWaking}</p>
        ) : day.free.length === 0 ? (
          <p className="text-ui text-muted text-pretty">{t.freeTimeFull}</p>
        ) : (
          <>
            <p className="text-micro text-muted text-pretty">{t.freeTimeRemainsLong}</p>
            <ul className="space-y-2">
              {day.free.map((window) => (
                <li
                  key={`${window.startMinutes}-${window.endMinutes}`}
                  className="flex flex-wrap items-baseline justify-between gap-2 rounded-control border border-line px-3 py-2"
                >
                  <span className="text-ui text-content tabular-nums">
                    {window.startLabel} – {window.endLabel}
                  </span>
                  <span className="text-micro text-muted tabular-nums">
                    {formatDurationMinutes(window.durationMinutes, locale)}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
      </Card>
    </div>
  );
}

export type { BlockType };
