import { useQuery } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { PageHeader } from "@/components/ui/PageHeader";
import { getProfile, profileQueryKey } from "@/features/settings/api";
import { listTasks } from "@/features/tasks/api";
import { tasks as taskKeys } from "@/features/tasks/queryKeys";
import { cn } from "@/lib/cn";
import { formatLongDate, localDateTimeToIso, toDateKey } from "@/lib/dates";
import { pluralCategory, tmpl } from "@/lib/i18n/format";
import { useIntlLocale, useLocale, useMessages } from "@/lib/i18n/I18nContext";
import type { Task } from "@/types/domain";

import { DayTasksPanel } from "./DayTasksPanel";
import { DayView } from "./DayView";
import { DeleteBlockDialog, type DeleteBlockTarget } from "./DeleteBlockDialog";
import { type DraggedTask } from "./dragTask";
import { PlanAcceptPanel } from "./PlanAcceptPanel";
import { TimeBlockDialog, type EditableTimeBlock } from "./TimeBlockDialog";
import {
  isValidDateKey,
  minutesToLabel,
  shiftDateKey,
  usePlannerDay,
  type PlannerDayBlock,
} from "./usePlannerDay";
import { plannerWeekLabel, usePlannerWeek } from "./usePlannerWeek";
import { WeekView } from "./WeekView";

/**
 * The planner keeps its whole state in the URL:
 * `/planner?view=day|week&date=YYYY-MM-DD`. Both parameters are always
 * written, so every screen is a shareable link, the browser back button steps
 * through the days and weeks a user visited, and the week view can open a day
 * without extra client state.
 */
const DATE_PARAM = "date";
const VIEW_PARAM = "view";

export type PlannerView = "day" | "week";

const VIEW_OPTIONS: readonly { value: PlannerView; labelKey: "day" | "week" }[] = [
  { value: "day", labelKey: "day" },
  { value: "week", labelKey: "week" },
];

/** Anything that is not an explicit `week` is the day view (the default). */
function readPlannerView(value: string | null | undefined): PlannerView {
  return value === "week" ? "week" : "day";
}

function plannerHref(view: PlannerView, dateKey: string): string {
  return `/planner?${VIEW_PARAM}=${view}&${DATE_PARAM}=${dateKey}`;
}

function ViewSwitch({ view, dateKey }: { view: PlannerView; dateKey: string }) {
  const m = useMessages();

  return (
    <nav
      aria-label={m.planner.viewLabel}
      className="grid w-full grid-cols-2 items-center gap-1 rounded-control bg-surface-muted p-1 sm:flex sm:w-auto"
    >
      {VIEW_OPTIONS.map((option) => {
        const isActive = option.value === view;

        return (
          <Link
            key={option.value}
            to={plannerHref(option.value, dateKey)}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "inline-flex min-h-11 min-w-16 items-center justify-center rounded-control px-3 text-ui",
              "transition-[color,background-color] duration-fast ease-standard",
              isActive
                ? "bg-surface font-medium text-content"
                : "font-medium text-muted hover:bg-surface hover:text-content",
            )}
          >
            {m.planner[option.labelKey]}
          </Link>
        );
      })}
    </nav>
  );
}

/** Next step offered by both empty states (PRD §9.4). */
function OpenTasksLink() {
  const m = useMessages();

  return (
    <Link
      to="/tasks"
      className="inline-flex min-h-11 items-center gap-1.5 rounded-control px-2 text-ui font-medium text-content hover:bg-surface-muted"
    >
      {m.planner.openTasks}
    </Link>
  );
}

interface PlannerSectionProps {
  dateKey: string;
  now: Date;
}

/** A day block as the editor needs it: stored values, not display labels. */
function toEditableBlock(block: PlannerDayBlock): EditableTimeBlock {
  return {
    id: block.id,
    taskId: block.taskId,
    blockType: block.blockType,
    title: block.title,
    startTime: block.start,
    endTime: block.end,
  };
}

/** `null` = closed; create and edit share one dialog. */
type BlockDialogState =
  | { mode: "create"; initial?: EditableTimeBlock }
  | { mode: "edit"; block: EditableTimeBlock }
  | null;

/**
 * Both views need their own blocks range, so each one lives in its own
 * component: switching the view mounts exactly one of them and only that one
 * issues a request. Mounting both and hiding one would query the week while
 * the user reads a day.
 */
function PlannerDaySection({
  dateKey,
  now,
  onEditBlock,
  onScheduleTask,
}: PlannerSectionProps & {
  onEditBlock: (block: PlannerDayBlock) => void;
  onScheduleTask: (task: DraggedTask, startMinutes: number) => void;
}) {
  const { day, isLoading, isError, retry } = usePlannerDay({ dateKey, now });
  const tasksQuery = useQuery({
    queryKey: taskKeys.list(),
    queryFn: () => listTasks(),
    staleTime: 60_000,
  });
  // A task that already owns a block on this day is not offered again: the
  // same rule the scheduler applies.
  const plannedTaskIds = new Set(
    day.blocks.flatMap((block) => (block.taskId === null ? [] : [block.taskId])),
  );
  // Clicking a chip (the touch and keyboard path) schedules at the first free
  // minute of the day; dragging lets the user choose the time itself.
  const nextFreeMinutes = day.free[0]?.startMinutes ?? day.scale.startMinutes;

  return (
    <div className="space-y-6">
      <DayTasksPanel
        tasks={tasksQuery.data ?? []}
        plannedTaskIds={plannedTaskIds}
        now={now}
        timeZone={day.timeZone}
        isLoading={tasksQuery.isLoading}
        showEmptyState={day.isEmpty}
        onSchedule={(task: Task) =>
          onScheduleTask(
            {
              id: task.id,
              title: task.title,
              durationMinutes: task.estimatedDurationMinutes ?? 30,
            },
            nextFreeMinutes,
          )
        }
      />
      <DayView
        day={day}
        isLoading={isLoading}
        isError={isError}
        onRetry={retry}
        onEditBlock={onEditBlock}
        onDropTask={onScheduleTask}
      />
    </div>
  );
}

function PlannerWeekSection({ dateKey, now }: PlannerSectionProps) {
  const { week, isLoading, isError, retry } = usePlannerWeek({ dateKey, now });

  return (
    <WeekView
      week={week}
      isLoading={isLoading}
      isError={isError}
      onRetry={retry}
      dayHref={(dayKey) => plannerHref("day", dayKey)}
      emptyAction={<OpenTasksLink />}
    />
  );
}

export function PlannerPage() {
  const m = useMessages();
  const t = m.planner;
  const intl = useIntlLocale();
  const locale = useLocale();
  const [searchParams, setSearchParams] = useSearchParams();
  const [blockDialog, setBlockDialog] = useState<BlockDialogState>(null);
  const isCreatingBlock = searchParams.get("new") === "1";
  const activeBlockDialog = blockDialog ?? (isCreatingBlock ? { mode: "create" } : null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteBlockTarget | null>(null);
  const [previewOpen, setPreviewOpen] = useState(false);
  // The proposal is modal now, so after Accept the user is back on the page
  // with no visible trace of the write. A short status line confirms it.
  const [planNotice, setPlanNotice] = useState<number | null>(null);

  useEffect(() => {
    if (planNotice === null) {
      return;
    }

    const timer = window.setTimeout(() => setPlanNotice(null), 12_000);

    return () => window.clearTimeout(timer);
  }, [planNotice]);

  const closeBlockDialog = (): void => {
    setBlockDialog(null);
    if (searchParams.has("new")) {
      const next = new URLSearchParams(searchParams);
      next.delete("new");
      setSearchParams(next, { replace: true });
    }
  };
  // Same query key as both planner hooks: one profile read, shared by all.
  const profileQuery = useQuery({
    queryKey: profileQueryKey,
    queryFn: getProfile,
    staleTime: 60_000,
  });
  const timeZone = profileQuery.data?.timezone ?? "UTC";

  const now = new Date();
  const todayKey = toDateKey(now, timeZone);
  const requestedDate = searchParams.get(DATE_PARAM);
  const dateKey = isValidDateKey(requestedDate) ? requestedDate : todayKey;
  const view = readPlannerView(searchParams.get(VIEW_PARAM));
  const isToday = dateKey === todayKey;

  const goTo = (nextView: PlannerView, nextDateKey: string): void => {
    setSearchParams({ [VIEW_PARAM]: nextView, [DATE_PARAM]: nextDateKey });
  };

  // Russian needs one/few/many: "1 блок", "2 блока", "5 блоков".
  const formatAppliedCount = (count: number): string => {
    const category = pluralCategory(locale, count);
    const template =
      category === "one"
        ? t.planAppliedOne
        : category === "few"
          ? t.planAppliedFew
          : t.planAppliedMany;

    return tmpl(template, { count });
  };

  /**
   * A task dropped on the timeline or picked from the task list: open the
   * block editor prefilled with that task, the chosen start and its estimate.
   * Nothing is written until the dialog's Save, so a drop is always reversible.
   */
  const scheduleTaskAt = (task: DraggedTask, startMinutes: number): void => {
    const startLabel = minutesToLabel(startMinutes);
    const endLabel = minutesToLabel(
      Math.min(23 * 60 + 59, startMinutes + Math.max(15, task.durationMinutes)),
    );

    setBlockDialog({
      mode: "create",
      initial: {
        id: "",
        taskId: task.id,
        blockType: "task",
        title: task.title,
        startTime: localDateTimeToIso(`${dateKey}T${startLabel}`, timeZone),
        endTime: localDateTimeToIso(`${dateKey}T${endLabel}`, timeZone),
      },
    });
  };

  // A day steps one day, a week steps seven: the arrow keeps the meaning the
  // header promises ("previous day" / "previous week").
  const stepDays = view === "week" ? 7 : 1;

  // Noon probe: the calendar date rendered in `timeZone`, never shifted by DST.
  const selectedDate = new Date(localDateTimeToIso(`${dateKey}T12:00`, timeZone));
  const title =
    view === "week"
      ? plannerWeekLabel(dateKey, timeZone, intl)
      : formatLongDate(selectedDate, timeZone, intl);
  const description = view === "week" ? t.weekDescription : t.dayDescription;

  const prevLabel = view === "week" ? t.prevWeek : t.prevDay;
  const nextLabel = view === "week" ? t.nextWeek : t.nextDay;

  return (
    <div className="space-y-6">
      <PageHeader
        title={title}
        description={description}
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Button
              size="lg"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => setPreviewOpen(true)}
            >
              {t.generatePlan}
            </Button>
            <Button
              size="lg"
              variant="secondary"
              className="min-h-11 w-full sm:w-auto"
              onClick={() => setBlockDialog({ mode: "create" })}
            >
              <Plus className="size-4" aria-hidden="true" />
              {t.addBlock}
            </Button>
          </div>
        }
      />

      <div className="flex flex-col gap-3 border-b border-line pb-4 sm:flex-row sm:items-center sm:justify-between">
        <ViewSwitch view={view} dateKey={dateKey} />
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <Button
            variant="secondary"
            size="lg"
            className="min-h-11 min-w-11 px-3"
            aria-label={prevLabel}
            onClick={() => goTo(view, shiftDateKey(dateKey, -stepDays))}
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="min-h-11 flex-1 sm:flex-none"
            disabled={isToday}
            onClick={() => goTo(view, todayKey)}
          >
            {t.today}
          </Button>
          <Button
            variant="secondary"
            size="lg"
            className="min-h-11 min-w-11 px-3"
            aria-label={nextLabel}
            onClick={() => goTo(view, shiftDateKey(dateKey, stepDays))}
          >
            <ChevronRight className="size-4" aria-hidden="true" />
          </Button>
        </div>
      </div>

      {planNotice !== null ? (
        <p
          role="status"
          className="rounded-control border border-line bg-surface-muted px-3 py-2.5 text-ui text-content"
        >
          {formatAppliedCount(planNotice)}
        </p>
      ) : null}

      {view === "week" ? (
        <PlannerWeekSection dateKey={dateKey} now={now} />
      ) : (
        <PlannerDaySection
          dateKey={dateKey}
          now={now}
          onEditBlock={(block) => setBlockDialog({ mode: "edit", block: toEditableBlock(block) })}
          onScheduleTask={scheduleTaskAt}
        />
      )}

      {previewOpen ? (
        <PlanAcceptPanel
          dateKey={dateKey}
          timeZone={timeZone}
          now={now}
          onClose={() => setPreviewOpen(false)}
          onApplied={(count) => {
            setPreviewOpen(false);
            setPlanNotice(count);
          }}
        />
      ) : null}

      <TimeBlockDialog
        open={activeBlockDialog !== null}
        onClose={closeBlockDialog}
        timeZone={timeZone}
        dateKey={dateKey}
        block={activeBlockDialog?.mode === "edit" ? activeBlockDialog.block : null}
        initial={activeBlockDialog?.mode === "create" ? (activeBlockDialog.initial ?? null) : null}
        now={now}
        onRequestDelete={(block) => {
          // Close the editor first: one modal at a time, and the confirmation
          // carries the block so the delete never depends on editor state.
          setBlockDialog(null);
          setDeleteTarget({ id: block.id, title: block.title, taskId: block.taskId });
        }}
      />

      <DeleteBlockDialog
        open={deleteTarget !== null}
        onClose={() => setDeleteTarget(null)}
        block={deleteTarget}
      />
    </div>
  );
}
