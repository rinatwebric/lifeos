import { GripVertical, Plus } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { pluralCategory, tmpl } from "@/lib/i18n/format";
import { useLocale, useMessages } from "@/lib/i18n/I18nContext";
import { selectCandidates } from "@/lib/planner";
import type { Priority, Task } from "@/types/domain";

import { encodeDraggedTask, TASK_DRAG_MIME } from "./dragTask";
import { formatDurationMinutes } from "./usePlannerDay";

/**
 * Open tasks the scheduler would consider for this day, as draggable chips.
 *
 * - The list is the same candidate set `planDay` uses (open tasks with a
 *   usable estimate), so a chip that is here can actually become a slot.
 * - Tasks that already own a block on this day are left out: dragging them
 *   again would book the same work twice.
 * - Dragging writes the payload into `dataTransfer` (see `dragTask.ts`);
 *   clicking the chip is the keyboard/touch path and opens the same editor.
 */
export interface DayTasksPanelProps {
  tasks: readonly Task[];
  /** Task ids that already have a block on the shown day. */
  plannedTaskIds: ReadonlySet<string>;
  now: Date;
  timeZone: string;
  isLoading?: boolean;
  /**
   * Show the card even when there is nothing to plan. The page turns this on
   * for a day without blocks, where the card carries the next step; on a busy
   * day an empty card is just a hole in the layout.
   */
  showEmptyState?: boolean;
  onSchedule: (task: Task) => void;
}

export function DayTasksPanel({
  tasks,
  plannedTaskIds,
  now,
  timeZone,
  isLoading = false,
  showEmptyState = false,
  onSchedule,
}: DayTasksPanelProps) {
  const m = useMessages();
  const t = m.planner;
  const locale = useLocale();

  const candidates = useMemo(() => {
    const open = tasks.filter((task) => !plannedTaskIds.has(task.id));

    return selectCandidates({ tasks: open, now, timeZone }).candidates;
  }, [tasks, plannedTaskIds, now, timeZone]);

  if (isLoading) {
    return null;
  }

  if (candidates.length === 0 && !showEmptyState) {
    return null;
  }

  const priorityLabels: Record<Priority, string> = {
    low: t.lowPriority,
    medium: t.mediumPriority,
    high: t.highPriority,
    critical: t.criticalPriority,
  };

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-ui font-medium text-content">{t.tasksToPlan}</h2>
        <span className="text-micro text-muted tabular-nums">
          {candidates.length === 1
            ? t.tasksOne
            : tmpl(pluralCategory(locale, candidates.length) === "few" ? t.tasksFew : t.tasksMany, {
                count: candidates.length,
              })}
        </span>
      </div>

      {candidates.length === 0 ? (
        <div className="space-y-2">
          <p className="text-ui text-muted text-pretty">{t.tasksToPlanEmpty}</p>
          <Link
            to="/tasks"
            className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-ui font-medium text-content hover:bg-surface-muted"
          >
            {t.openTasks}
          </Link>
        </div>
      ) : (
        <>
          <p className="text-micro text-muted text-pretty">{t.tasksToPlanHint}</p>
          <ul className="space-y-2">
            {candidates.map(({ task }) => (
              <li
                key={task.id}
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData(
                    TASK_DRAG_MIME,
                    encodeDraggedTask({
                      id: task.id,
                      title: task.title,
                      durationMinutes: task.estimatedDurationMinutes ?? 30,
                    }),
                  );
                  event.dataTransfer.effectAllowed = "copy";
                }}
                className="flex flex-col gap-2 rounded-control border border-line bg-surface-muted px-3 py-2 sm:flex-row sm:items-center"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2">
                  <GripVertical
                    className="mt-0.5 hidden size-4 shrink-0 text-muted sm:block"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="line-clamp-2 break-words text-ui font-medium text-content">
                      {task.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-micro text-muted tabular-nums">
                        {formatDurationMinutes(task.estimatedDurationMinutes ?? 0, locale)}
                      </span>
                      <Badge tone="outline">{priorityLabels[task.priority]}</Badge>
                    </div>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  className="w-full shrink-0 sm:w-auto"
                  onClick={() => onSchedule(task)}
                >
                  <Plus className="size-3.5" aria-hidden="true" />
                  {t.planTask}
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}
