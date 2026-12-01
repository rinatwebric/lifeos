/**
 * Drag payload for "task → day timeline" (planner unit: drag to schedule).
 *
 * The data transfer object is the only channel between the task list and the
 * timeline: no shared React state, so the panel and the day view stay
 * independent and either one can be tested alone.
 */
export const TASK_DRAG_MIME = "application/x-lifeos-plan-task";

export interface DraggedTask {
  id: string;
  title: string;
  /** Minutes the task asks for; the drop decides only the start. */
  durationMinutes: number;
}

export function encodeDraggedTask(task: DraggedTask): string {
  return JSON.stringify(task);
}

/** Returns null for anything that is not our payload (files, text, junk). */
export function decodeDraggedTask(raw: string | null | undefined): DraggedTask | null {
  if (!raw) {
    return null;
  }

  try {
    const parsed = JSON.parse(raw) as Partial<DraggedTask>;

    if (typeof parsed.id !== "string" || typeof parsed.title !== "string") {
      return null;
    }

    const duration = Number(parsed.durationMinutes);

    return {
      id: parsed.id,
      title: parsed.title,
      durationMinutes: Number.isFinite(duration) && duration > 0 ? duration : 30,
    };
  } catch {
    return null;
  }
}
