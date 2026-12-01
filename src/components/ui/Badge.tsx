import type { ReactNode } from "react";

import { cn } from "@/lib/cn";

type BadgeTone = "neutral" | "accent" | "outline" | "danger" | "success" | "warning";

interface BadgeProps {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "bg-surface-raised text-muted",
  accent: "border border-accent-border bg-accent-subtle text-accent",
  outline: "border border-line text-muted",
  danger: "border border-danger-border bg-danger-subtle text-danger",
  success: "border border-success-border bg-success-subtle text-success",
  warning: "border border-warning-border bg-warning-subtle text-warning",
};

export function Badge({ children, tone = "neutral", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-micro font-medium tabular-nums",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
