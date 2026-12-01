import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { CheckCircle } from "@/components/ui/CheckCircle";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useDashboardData } from "@/features/dashboard/useDashboardData";
import { useDashboardSchedule } from "@/features/dashboard/useDashboardSchedule";
import { useSetTaskStatus } from "@/features/tasks/hooks";
import { formatDurationMinutes } from "@/features/planner/usePlannerDay";
import { cn } from "@/lib/cn";
import { pluralCategory, tmpl } from "@/lib/i18n/format";
import { useIntlLocale, useLocale, useMessages } from "@/lib/i18n/I18nContext";
import type { Task } from "@/types/domain";

const PRIMARY_LINK_CLASS =
  "flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-pill bg-content px-5 text-ui font-medium text-canvas transition-[opacity,scale] duration-fast ease-standard hover:opacity-90 motion-safe:active:scale-[0.97] sm:inline-flex sm:min-h-9 sm:w-auto sm:px-4";

const QUIET_LINK_CLASS =
  "inline-flex items-center gap-1 rounded-full text-micro font-medium text-muted transition-colors duration-fast ease-standard hover:text-content";

const TEXT_LINK_CLASS =
  "inline-flex min-h-9 items-center gap-1 text-ui font-medium text-content transition-colors duration-fast hover:text-accent";

function formatDateLabel(now: Date, timeZone: string, intl: string): string {
  return new Intl.DateTimeFormat(intl, {
    timeZone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(now);
}

function formatShortDate(value: string, timeZone: string, intl: string): string {
  const date = new Date(`${value}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(intl, { timeZone, day: "numeric", month: "short" }).format(date);
}

function SkeletonLine({ className }: { className?: string }) {
  return <div className={cn("h-3 rounded-full bg-surface-muted", className)} />;
}

function InlineError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const m = useMessages();
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 py-3 text-caption text-muted">
      <span>{message}</span>
      <Button variant="secondary" size="sm" onClick={onRetry}>
        {m.common.retry}
      </Button>
    </div>
  );
}

function PanelHeader({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
      <div className="flex items-baseline gap-2">
        <h2 className="text-[15px] font-medium text-content">{title}</h2>
        {detail ? <span className="text-micro text-muted tabular-nums">{detail}</span> : null}
      </div>
      {action}
    </div>
  );
}

function PanelEmpty({
  title,
  description,
  href,
  action,
}: {
  title: string;
  description: string;
  href: string;
  action: string;
}) {
  return (
    <div className="px-5 py-5">
      <p className="text-ui font-medium text-content">{title}</p>
      <p className="mt-1 max-w-sm text-caption leading-relaxed text-muted text-pretty">
        {description}
      </p>
      <Link to={href} className={cn(TEXT_LINK_CLASS, "mt-2")}>
        {action}
        <ArrowRight className="size-3.5" aria-hidden="true" />
      </Link>
    </div>
  );
}

function ProgressCell({
  value,
  label,
  detail,
  loading,
}: {
  value: number | null;
  label: string | null;
  detail: string | null;
  loading: boolean;
}) {
  const m = useMessages();
  const t = m.dashboard;

  return (
    <div className="flex flex-col gap-2 px-5 py-4">
      <dt className="text-micro text-muted">{t.overviewProgress}</dt>
      {loading ? (
        <div className="space-y-2">
          <SkeletonLine className="h-7 w-20" />
          <SkeletonLine className="w-28" />
        </div>
      ) : value === null ? (
        <div className="space-y-1">
          <dd className="text-[24px] leading-none font-normal text-content tabular-nums">0%</dd>
          <p className="text-caption leading-snug text-muted text-pretty">{t.emptyToday}</p>
        </div>
      ) : (
        <>
          <dd className="text-[24px] leading-none font-normal text-content tabular-nums">
            {value}
            <span className="text-[13px] font-medium text-muted">%</span>
          </dd>
          {label ? (
            <p className="text-micro text-muted text-pretty">{label}</p>
          ) : null}
          <div className="mt-1">
            <ProgressBar value={value} label={t.todayProgress} />
          </div>
          {detail ? <p className="text-micro text-muted">{detail}</p> : null}
        </>
      )}
    </div>
  );
}

export function DashboardPage() {
  const now = new Date();
  const m = useMessages();
  const t = m.dashboard;
  const locale = useLocale();
  const intl = useIntlLocale();
  const {
    timeZone,
    todayTasks,
    completedToday,
    totalToday,
    dailyProgress,
    overdueTasks,
    activeGoals,
    todayQuery,
    goalsQuery,
    milestonesQuery,
    goalTitleById,
    profileQuery,
  } = useDashboardData(now);
  const {
    schedule,
    isLoading: scheduleLoading,
    isError: scheduleError,
    retry: retrySchedule,
  } = useDashboardSchedule({ now });
  const { mutate: setTaskStatus, isError: taskStatusError } = useSetTaskStatus();

  const profileReady = profileQuery.isSuccess;
  const nowMs = now.getTime();
  const todayDate = formatDateLabel(now, timeZone, intl);

  const overdueCount = overdueTasks.length;
  const overdueCategory = pluralCategory(locale, overdueCount);
  const overdueText =
    overdueCount > 0
      ? tmpl(
          overdueCategory === "one"
            ? t.overdueOne
            : overdueCategory === "few"
              ? t.overdueFew
              : t.overdueMany,
          { count: overdueCount },
        )
      : null;

  const nextBlock = schedule.dayBlocks.find((block) => Date.parse(block.start) > nowMs);
  const scheduleCaption = nextBlock
    ? tmpl(t.nextAt, { title: nextBlock.title, time: nextBlock.startLabel })
    : schedule.dayBlocks.length === 0
      ? t.nothingScheduled
      : t.blocksDone;

  const pendingTasks = todayTasks.filter(
    (task) => task.status === "todo" || task.status === "in_progress",
  );
  const taskBlockTimes = new Map<string, { startMs: number; label: string }>();
  for (const block of schedule.dayBlocks) {
    if (!block.taskId) continue;
    const startMs = Date.parse(block.start);
    if (Number.isNaN(startMs)) continue;
    const existing = taskBlockTimes.get(block.taskId);
    if (!existing || startMs < existing.startMs) {
      taskBlockTimes.set(block.taskId, { startMs, label: block.startLabel });
    }
  }
  pendingTasks.sort(
    (a, b) =>
      (taskBlockTimes.get(a.id)?.startMs ?? Number.MAX_SAFE_INTEGER) -
      (taskBlockTimes.get(b.id)?.startMs ?? Number.MAX_SAFE_INTEGER),
  );
  const nextActions = pendingTasks.slice(0, 3);

  const goalsLoading = goalsQuery.isLoading || milestonesQuery.isLoading;
  const goalsError = goalsQuery.isError || milestonesQuery.isError;
  const goals = activeGoals.slice(0, 3);

  const completeTask = (task: Task): void => {
    setTaskStatus({ id: task.id, status: "completed" });
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h1 className="text-[24px] leading-tight font-semibold tracking-[-0.03em] text-content">
            {t.today}
          </h1>
          <p className="max-w-2xl text-caption leading-relaxed text-muted text-pretty">
            {profileQuery.isError
              ? m.dbErrors.network
              : profileReady
                ? todayDate
                : m.common.loading}
            {profileReady && overdueText ? (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-medium text-danger">{overdueText}</span>
              </>
            ) : null}
            {profileReady && overdueCount > 0 ? (
              <>
                <span aria-hidden="true"> · </span>
                <Link
                  to="/tasks"
                  className="inline text-content underline-offset-2 hover:underline"
                >
                  {t.reschedule}
                </Link>
              </>
            ) : null}
          </p>
        </div>
        <Link to="/planner" className={PRIMARY_LINK_CLASS}>
          {t.planToday}
          <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </header>

      <Card className="overflow-hidden p-0">
        <dl className="grid divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {profileQuery.isError ? (
            <div className="px-5 py-4 sm:col-span-3">
              <InlineError
                message={t.profileLoadError}
                onRetry={() => void profileQuery.refetch()}
              />
            </div>
          ) : todayQuery.isError ? (
            <div className="px-5 py-4 sm:col-span-3">
              <InlineError message={t.loadTodayError} onRetry={() => void todayQuery.refetch()} />
            </div>
          ) : (
            <>
              <ProgressCell
                value={dailyProgress}
                label={
                  completedToday !== null && totalToday !== null
                    ? tmpl(t.tasksDoneOf, { completed: completedToday, total: totalToday })
                    : null
                }
                detail={null}
                loading={!profileReady || todayQuery.isLoading}
              />
              <div className="flex flex-col gap-1 px-5 py-4">
                <dt className="text-micro text-muted">{t.blocksToday}</dt>
                {scheduleLoading ? (
                  <SkeletonLine className="mt-1 h-7 w-12" />
                ) : (
                  <>
                    <dd className="text-[24px] leading-none font-normal text-content tabular-nums">
                      {schedule.dayBlocks.length}
                    </dd>
                    <p className="line-clamp-2 text-micro text-muted text-pretty">
                      {scheduleCaption}
                    </p>
                  </>
                )}
              </div>
              <div className="flex flex-col gap-1 px-5 py-4">
                <dt className="text-micro text-muted">{t.activeGoals}</dt>
                {goalsLoading ? (
                  <SkeletonLine className="mt-1 h-7 w-12" />
                ) : goalsError ? (
                  <span className="text-[24px] leading-none font-normal text-muted">—</span>
                ) : (
                  <dd className="text-[24px] leading-none font-normal text-content tabular-nums">
                    {activeGoals.length}
                  </dd>
                )}
              </div>
            </>
          )}
        </dl>
      </Card>

      <div className="grid items-start gap-5 lg:grid-cols-12">
        <Card className="overflow-hidden p-0 lg:col-span-7">
          <PanelHeader title={t.nextActions} />

          {profileQuery.isError ? (
            <div className="px-5">
              <InlineError
                message={t.profileLoadError}
                onRetry={() => void profileQuery.refetch()}
              />
            </div>
          ) : !profileReady || todayQuery.isLoading ? (
            <div className="space-y-3 px-5 py-4">
              <SkeletonLine className="w-4/5" />
              <SkeletonLine className="w-2/3" />
              <SkeletonLine className="w-3/5" />
            </div>
          ) : todayQuery.isError ? (
            <div className="px-5">
              <InlineError message={t.loadTodayError} onRetry={() => void todayQuery.refetch()} />
            </div>
          ) : nextActions.length === 0 ? (
            totalToday === 0 ? (
              <PanelEmpty
                title={t.noTasksToday}
                description={t.noTasksTodayHint}
                href="/tasks"
                action={t.addTask}
              />
            ) : (
              <div className="px-5 py-5">
                <p className="text-ui font-medium text-content">{t.noTasksLeft}</p>
                <p className="mt-1 max-w-sm text-caption leading-relaxed text-muted text-pretty">
                  {t.noTasksLeftHint}
                </p>
              </div>
            )
          ) : (
            <ul className="flex flex-col">
              {nextActions.map((task, index) => {
                const goalTitle = task.goalId ? goalTitleById.get(task.goalId) : undefined;
                const priority =
                  task.priority === "critical" || task.priority === "high"
                    ? tmpl(t.priorityBadge, { priority: m.enums.priority[task.priority] })
                    : null;

                return (
                  <li
                    key={task.id}
                    className={cn(
                      "flex items-center gap-3 px-5 py-3",
                      index !== nextActions.length - 1 && "border-b border-line",
                    )}
                  >
                    <CheckCircle
                      checked={task.status === "completed"}
                      onChange={() => completeTask(task)}
                      ariaLabel={
                        task.status === "completed"
                          ? tmpl(t.markIncomplete, { title: task.title })
                          : tmpl(t.markComplete, { title: task.title })
                      }
                      className="size-[18px]"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-ui leading-snug text-content">{task.title}</p>
                      {goalTitle || priority ? (
                        <p className="mt-0.5 truncate text-micro text-muted">
                          {goalTitle}
                          {goalTitle && priority ? " · " : null}
                          {priority}
                        </p>
                      ) : null}
                    </div>
                    <span className="shrink-0 text-micro text-muted tabular-nums">
                      {task.status === "in_progress"
                        ? m.common.now
                        : (taskBlockTimes.get(task.id)?.label ?? m.common.today)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}

          {taskStatusError ? (
            <p role="alert" className="px-5 pb-2 text-micro text-danger">
              {t.updateStatusError}
            </p>
          ) : null}

          {nextActions.length > 0 ? (
            <div className="mt-auto flex items-center justify-between gap-3 border-t border-line px-5 py-2.5">
              <Link to="/tasks" className={cn(QUIET_LINK_CLASS, "text-content")}>
                {t.openAllTasks}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
              <Link to="/tasks" className={QUIET_LINK_CLASS}>
                {t.addTask}
              </Link>
            </div>
          ) : null}
        </Card>

        <Card className="overflow-hidden p-0 lg:col-span-5">
          <PanelHeader title={t.todayBlocks} />

          {profileQuery.isError ? (
            <div className="px-5">
              <InlineError
                message={t.profileLoadError}
                onRetry={() => void profileQuery.refetch()}
              />
            </div>
          ) : scheduleLoading ? (
            <div className="space-y-3 px-5 py-4">
              <SkeletonLine className="w-3/4" />
              <SkeletonLine className="w-2/3" />
              <SkeletonLine className="w-1/2" />
            </div>
          ) : scheduleError ? (
            <div className="px-5">
              <InlineError message={t.loadScheduleError} onRetry={retrySchedule} />
            </div>
          ) : schedule.dayBlocks.length === 0 ? (
            <PanelEmpty
              title={t.nothingScheduled}
              description={t.nothingScheduledHint}
              href="/planner"
              action={t.openPlanner}
            />
          ) : (
            <>
              <ol className="flex flex-col">
                {schedule.dayBlocks.map((block, index) => {
                  const isPast = Date.parse(block.end) <= nowMs;
                  const isCurrent =
                    Date.parse(block.start) <= nowMs && nowMs < Date.parse(block.end);

                  return (
                    <li
                      key={block.id}
                      className={cn(
                        "grid grid-cols-[52px_minmax(0,1fr)_auto] items-center gap-3 px-5 py-3",
                        index !== schedule.dayBlocks.length - 1 && "border-b border-line",
                      )}
                    >
                      <span className="text-micro text-muted tabular-nums">
                        {block.startLabel}
                      </span>
                      <span
                        title={block.title}
                        className={cn(
                          "min-w-0 truncate text-ui leading-snug",
                          isPast ? "text-muted" : "text-content",
                          isCurrent && "font-medium",
                        )}
                      >
                        {block.title}
                      </span>
                      <span className="text-micro text-muted tabular-nums">
                        {formatDurationMinutes(block.durationMinutes, locale)}
                      </span>
                    </li>
                  );
                })}
              </ol>
              <div className="mt-auto border-t border-line px-5 py-2.5">
                <Link to="/planner" className={QUIET_LINK_CLASS}>
                  {t.openPlanner}
                  <ArrowRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>
            </>
          )}
        </Card>
      </div>

      <Card className="overflow-hidden p-0">
        <PanelHeader
          title={t.activeGoals}
          action={
            goals.length > 0 ? (
              <Link to="/goals" className={QUIET_LINK_CLASS}>
                {t.viewAll}
                <ArrowRight className="size-3.5" aria-hidden="true" />
              </Link>
            ) : undefined
          }
        />

        {goalsLoading ? (
          <div className="space-y-3 px-5 py-4">
            <SkeletonLine className="w-2/3" />
            <SkeletonLine className="w-1/2" />
            <SkeletonLine className="w-3/5" />
          </div>
        ) : goalsError ? (
          <div className="px-5">
            <InlineError
              message={t.loadGoalsError}
              onRetry={() => {
                if (goalsQuery.isError) void goalsQuery.refetch();
                if (milestonesQuery.isError) void milestonesQuery.refetch();
              }}
            />
          </div>
        ) : goals.length === 0 ? (
          <PanelEmpty
            title={t.noActiveGoals}
            description={t.noActiveGoalsHint}
            href="/goals"
            action={t.goToGoals}
          />
        ) : (
          <ul
            className={cn(
              "grid gap-5 px-5 py-4",
              goals.length > 1 && "sm:grid-cols-2",
              goals.length > 2 && "lg:grid-cols-3",
            )}
          >
            {goals.map((item) => (
              <li key={item.goal.id} className="min-w-0">
                <div className="flex items-baseline justify-between gap-3">
                  <Link
                    to={`/goals/${item.goal.id}`}
                    className="min-w-0 truncate text-ui font-medium text-content transition-colors duration-fast hover:text-accent"
                  >
                    {item.goal.title}
                  </Link>
                  <span className="shrink-0 text-ui font-normal text-content tabular-nums">
                    {item.progress}%
                  </span>
                </div>
                <div className="mt-2">
                  <ProgressBar
                    value={item.progress}
                    label={tmpl(t.goalProgressLabel, { title: item.goal.title })}
                  />
                </div>
                <p className="mt-1.5 text-micro text-muted">
                  {item.totalMilestones === 0
                    ? t.noMilestones
                    : tmpl(
                        item.remainingMilestones > 0
                          ? pluralCategory(locale, item.remainingMilestones) === "one"
                            ? t.milestonesRemainingOne
                            : pluralCategory(locale, item.remainingMilestones) === "few"
                              ? t.milestonesRemainingFew
                              : t.milestonesRemainingMany
                          : t.milestonesAllComplete,
                        { remaining: item.remainingMilestones, total: item.totalMilestones },
                      )}
                  {item.goal.targetDate ? (
                    <>
                      <span aria-hidden="true"> · </span>
                      {tmpl(t.due, {
                        date: formatShortDate(item.goal.targetDate, timeZone, intl),
                      })}
                    </>
                  ) : null}
                </p>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
