import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import type { Task } from "@/types/domain";

import { DayTasksPanel } from "./DayTasksPanel";
import { TASK_DRAG_MIME } from "./dragTask";

const NOW = new Date("2026-11-04T08:00:00.000Z");
const TASK_ID = "11111111-1111-4111-8111-111111111111";

function makeTask(overrides: Partial<Task> = {}): Task {
  return {
    id: TASK_ID,
    userId: "user-1",
    goalId: null,
    milestoneId: null,
    title: "Write the report",
    description: null,
    priority: "high",
    status: "todo",
    dueDate: null,
    scheduledStart: null,
    scheduledEnd: null,
    estimatedDurationMinutes: 60,
    completedAt: null,
    recurrenceRuleId: null,
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    ...overrides,
  } as Task;
}

function renderPanel(overrides: Partial<Parameters<typeof DayTasksPanel>[0]> = {}) {
  const onSchedule = vi.fn();

  render(
    <MemoryRouter>
      <DayTasksPanel
        tasks={[makeTask()]}
        plannedTaskIds={new Set<string>()}
        now={NOW}
        timeZone="UTC"
        onSchedule={onSchedule}
        {...overrides}
      />
    </MemoryRouter>,
  );

  return { onSchedule };
}

describe("DayTasksPanel", () => {
  it("offers only open tasks with an estimate that are not already in the plan", () => {
    renderPanel({
      tasks: [
        makeTask({ id: "ok", title: "Ready to plan" }),
        makeTask({ id: "done", title: "Finished already", status: "completed" }),
        makeTask({ id: "rough", title: "No estimate yet", estimatedDurationMinutes: null }),
        makeTask({ id: "booked", title: "Already blocked" }),
      ],
      plannedTaskIds: new Set(["booked"]),
    });

    expect(screen.getByText("Ready to plan")).toBeInTheDocument();
    expect(screen.queryByText("Finished already")).not.toBeInTheDocument();
    expect(screen.queryByText("No estimate yet")).not.toBeInTheDocument();
    expect(screen.queryByText("Already blocked")).not.toBeInTheDocument();
  });

  it("hands the picked task over when the schedule button is pressed", async () => {
    const user = userEvent.setup();
    const { onSchedule } = renderPanel();

    await user.click(screen.getByRole("button", { name: "Schedule" }));

    expect(onSchedule).toHaveBeenCalledTimes(1);
    expect(onSchedule).toHaveBeenCalledWith(expect.objectContaining({ id: TASK_ID }));
  });

  it("writes the drag payload the day scale reads", () => {
    renderPanel();
    const row = screen.getByText("Write the report").closest("li") as HTMLElement;
    const setData = vi.fn();

    fireEvent.dragStart(row, { dataTransfer: { setData, effectAllowed: "" } });

    expect(setData).toHaveBeenCalledWith(
      TASK_DRAG_MIME,
      JSON.stringify({ id: TASK_ID, title: "Write the report", durationMinutes: 60 }),
    );
  });

  it("explains the empty case instead of showing an empty card", () => {
    renderPanel({ tasks: [], showEmptyState: true });

    expect(
      screen.getByText("No open tasks with an estimate are left to schedule."),
    ).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open tasks" })).toHaveAttribute("href", "/tasks");
  });

  it("stays out of the layout on a busy day with nothing to plan", () => {
    const { container } = render(
      <MemoryRouter>
        <DayTasksPanel
          tasks={[]}
          plannedTaskIds={new Set<string>()}
          now={NOW}
          timeZone="UTC"
          onSchedule={vi.fn()}
        />
      </MemoryRouter>,
    );

    expect(container).toBeEmptyDOMElement();
  });
});
