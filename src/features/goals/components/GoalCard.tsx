import { Archive, CalendarDays, ChevronRight, Pencil, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";

import { ActionMenu } from "@/components/ui/ActionMenu";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ProgressBar } from "@/components/ui/ProgressBar";
import { useUpdateGoal } from "@/features/goals/hooks";
import { formatDateKey, formatDateKeyRange } from "@/lib/dates";
import { tmpl } from "@/lib/i18n/format";
import { useIntlLocale, useMessages } from "@/lib/i18n/I18nContext";
import type { Goal, GoalStatus } from "@/types/domain";

interface GoalCardProps {
  goal: Goal;
  progress: number;
  onEdit: (goal: Goal) => void;
  onDelete: (goal: Goal) => void;
}

function statusTone(status: GoalStatus): "neutral" | "accent" | "success" | "warning" | "outline" {
  switch (status) {
    case "active":
      return "accent";
    case "completed":
      return "success";
    case "paused":
      return "warning";
    case "archived":
      return "outline";
    default:
      return "neutral";
  }
}

export function GoalCard({ goal, progress, onEdit, onDelete }: GoalCardProps) {
  const m = useMessages();
  const t = m.goals;
  const intlLocale = useIntlLocale();
  const updateGoal = useUpdateGoal();
  const tone = statusTone(goal.status);
  const dates = goal.targetDate
    ? formatDateKeyRange(goal.startDate, goal.targetDate, intlLocale)
    : tmpl(t.started, { date: formatDateKey(goal.startDate, intlLocale) });

  const handleArchive = (): void => {
    if (goal.status === "archived" || updateGoal.isPending) {
      return;
    }
    updateGoal.mutate({ id: goal.id, patch: { status: "archived" } });
  };

  return (
    <Card className="group relative flex h-full flex-col p-0 transition-colors duration-fast ease-standard hover:border-control focus-within:border-control">
      <div className="flex flex-1 flex-col gap-3.5 p-5">
        <div className="flex items-start justify-between gap-3">
          <h3 className="min-w-0 text-[17px] leading-snug font-semibold tracking-[-0.015em] text-content">
            <Link
              to={`/goals/${goal.id}`}
              className="underline-offset-4 after:absolute after:inset-0 after:content-[''] hover:underline sm:line-clamp-2"
              title={goal.title}
            >
              {goal.title}
            </Link>
          </h3>
          <span className="flex shrink-0 items-center gap-2">
            <Badge tone={tone}>{m.enums.status[goal.status]}</Badge>
            <ChevronRight
              className="size-4 text-muted transition-colors duration-fast ease-standard group-hover:text-content"
              aria-hidden="true"
            />
          </span>
        </div>

        {goal.description ? (
          <p className="line-clamp-2 text-caption leading-relaxed text-muted break-words">
            {goal.description}
          </p>
        ) : null}

        <div className="space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] font-semibold tracking-[-0.01em] text-content tabular-nums">
              {tmpl(t.percentComplete, { percent: progress })}
            </span>
            <span className="text-micro text-muted">
              {goal.progressMode === "milestones" ? t.fromMilestones : t.manual}
            </span>
          </div>
          <ProgressBar value={progress} label={tmpl(t.progressLabel, { title: goal.title })} />
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-micro text-muted">
          <span>
            {t.filtersCategory}{" "}
            <span className="text-content">{m.enums.category[goal.category]}</span>
          </span>
          <span>
            {t.filtersPriority}{" "}
            <span className="text-content">{m.enums.priority[goal.priority]}</span>
          </span>
        </div>

        <p className="mt-auto flex items-center gap-1.5 pt-0.5 text-micro text-muted tabular-nums">
          <CalendarDays className="size-3.5 shrink-0" aria-hidden="true" />
          <span>{dates}</span>
        </p>
      </div>

      <div className="relative z-10 flex items-center justify-between gap-2 border-t border-line px-2 py-1">
        <Button
          variant="ghost"
          size="sm"
          className="h-10 gap-2 px-3 text-[13px]"
          onClick={() => onEdit(goal)}
          aria-label={t.edit}
        >
          <Pencil className="size-4" aria-hidden="true" />
          <span>{t.edit}</span>
        </Button>
        <ActionMenu
          label={tmpl(t.actionsAria, { title: goal.title })}
          items={[
            ...(goal.status === "archived"
              ? []
              : [{ label: t.archive, icon: Archive, onSelect: handleArchive }]),
            {
              label: t.delete,
              ariaLabel: tmpl(t.deleteAria, { title: goal.title }),
              icon: Trash2,
              danger: true,
              onSelect: () => onDelete(goal),
            },
          ]}
        />
      </div>
    </Card>
  );
}
