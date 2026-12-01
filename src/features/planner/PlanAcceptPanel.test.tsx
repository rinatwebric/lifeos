import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getPreferences, getProfile } from "@/features/settings/api";
import { listTasks } from "@/features/tasks/api";
import type { Task, TimeBlock } from "@/types/domain";

import { applyPlan, createBlock, deleteBlock, listBlocks, updateBlock } from "./api";
import { BLOCK_ERROR_MESSAGES, BlockServiceError } from "./errors";
import { PlanAcceptPanel } from "./PlanAcceptPanel";

vi.mock("./api", () => ({
  applyPlan: vi.fn(),
  createBlock: vi.fn(),
  deleteBlock: vi.fn(),
  listBlocks: vi.fn(),
  updateBlock: vi.fn(),
}));

vi.mock("@/features/settings/api", () => ({
  getProfile: vi.fn(),
  getPreferences: vi.fn(),
  profileQueryKey: ["profile"],
  preferencesQueryKey: ["preferences"],
}));

vi.mock("@/features/tasks/api", () => ({
  listTasks: vi.fn(),
}));

const TIME_ZONE = "UTC";
const DATE_KEY = "2026-11-04";
const NOW = new Date("2026-11-04T08:00:00.000Z");
const TASK_ID = "11111111-1111-4111-8111-111111111111";
const TASK_TITLE = "Write the report";

const TASK = {
  id: TASK_ID,
  userId: "user-1",
  goalId: null,
  milestoneId: null,
  title: TASK_TITLE,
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
} as unknown as Task;

function block(overrides: Partial<TimeBlock> & Pick<TimeBlock, "id">): TimeBlock {
  return {
    userId: "user-1",
    taskId: null,
    title: "Existing",
    startTime: "2026-11-04T08:30:00.000Z",
    endTime: "2026-11-04T09:30:00.000Z",
    blockType: "personal",
    createdAt: "2026-11-01T00:00:00.000Z",
    updatedAt: "2026-11-01T00:00:00.000Z",
    ...overrides,
  };
}

function renderPanel(
  onClose: () => void = vi.fn(),
  onApplied?: (blockCount: number) => void,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const close = onClose;

  render(
    <QueryClientProvider client={queryClient}>
      <PlanAcceptPanel
        dateKey={DATE_KEY}
        timeZone={TIME_ZONE}
        now={NOW}
        onClose={close}
        onApplied={onApplied}
      />
    </QueryClientProvider>,
  );

  return { onClose: close };
}

function noWrites(): void {
  expect(applyPlan).not.toHaveBeenCalled();
  expect(createBlock).not.toHaveBeenCalled();
  expect(updateBlock).not.toHaveBeenCalled();
  expect(deleteBlock).not.toHaveBeenCalled();
}

/**
 * The dialog title paints before the proposal is computed, so the title is
 * not a signal that the body exists. Wait for the editable slot list.
 */
async function findProposal(): Promise<void> {
  await screen.findByText("Adjust the times");
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getProfile).mockResolvedValue({ timezone: TIME_ZONE } as never);
  vi.mocked(getPreferences).mockResolvedValue({
    wakeUpTime: "07:00",
    sleepTime: "23:00",
    workingHours: {},
    studyHours: {},
    preferredWorkPeriods: {},
    notificationPreferences: {},
  } as never);
  vi.mocked(listTasks).mockResolvedValue([TASK]);
  vi.mocked(listBlocks).mockResolvedValue([]);
  vi.mocked(applyPlan).mockResolvedValue({
    blocks: [],
    mirroredTaskIds: [TASK_ID],
    skippedTaskIds: [],
  });
});

function chooseListboxValue(control: HTMLElement, value: string): void {
  fireEvent.click(control);
  const listbox = screen.getByRole("listbox");
  const option = Array.from(listbox.querySelectorAll<HTMLElement>("[data-value]")).find(
    (node) => node.getAttribute("data-value") === value,
  );
  if (!option) throw new Error(`Option ${value} not found`);
  fireEvent.click(option);
}

function setPlanTime(label: RegExp, time: string): void {
  fireEvent.click(screen.getByLabelText(label));
  chooseListboxValue(screen.getByLabelText("Hours"), time.slice(0, 2));
  chooseListboxValue(screen.getByLabelText("Minutes"), time.slice(3, 5));
  fireEvent.click(screen.getByRole("button", { name: "Done" }));
}

describe("PlanAcceptPanel", () => {
  it("shows the computed proposal with editable times", async () => {
    renderPanel();

    expect(await screen.findByRole("dialog", { name: "Plan preview" })).toBeInTheDocument();
    expect(await screen.findByText("Adjust the times")).toBeInTheDocument();

    // The 60-minute task lands in the first free window after now (08:00).
    const starts = screen.getByLabelText(/^Starts for /);
    expect(starts).toHaveAttribute("data-value", "2026-11-04T08:00");
    expect(screen.getByLabelText(/^Ends for /)).toHaveAttribute("data-value", "2026-11-04T09:00");
    expect(screen.getByRole("button", { name: "Accept plan" })).toBeEnabled();
  });

  it("reports the task that already has a block instead of planning it twice", async () => {
    vi.mocked(listBlocks).mockResolvedValue([
      block({
        id: "existing",
        taskId: TASK_ID,
        blockType: "task",
        title: TASK_TITLE,
        startTime: "2026-11-04T09:00:00.000Z",
        endTime: "2026-11-04T10:00:00.000Z",
      }),
    ]);
    renderPanel();

    expect(await screen.findByText("Already in your plan")).toBeInTheDocument();
    expect(screen.getByText("Write the report")).toBeInTheDocument();
    expect(screen.getByText("09:00")).toBeInTheDocument();
    expect(screen.getByText("10:00")).toBeInTheDocument();
    // Nothing new to accept: the only task is already planned.
    expect(screen.getByRole("button", { name: "Accept plan" })).toBeDisabled();
    expect(applyPlan).not.toHaveBeenCalled();
  });

  it("cancel writes nothing", async () => {
    const user = userEvent.setup();
    const { onClose } = renderPanel();

    await findProposal();
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    noWrites();
  });

  it("editing the times then cancelling writes nothing", async () => {
    const user = userEvent.setup();
    const { onClose } = renderPanel();

    await findProposal();
    setPlanTime(/^Starts for /, "10:00");
    setPlanTime(/^Ends for /, "11:00");
    await user.click(screen.getByRole("button", { name: "Cancel" }));

    expect(onClose).toHaveBeenCalledTimes(1);
    noWrites();
  });

  it("regenerate discards the local edits back to the proposal without writing", async () => {
    const user = userEvent.setup();
    renderPanel();

    await findProposal();
    setPlanTime(/^Starts for /, "10:00");
    expect(screen.getByLabelText(/^Starts for /)).toHaveAttribute("data-value", "2026-11-04T10:00");

    await user.click(screen.getByRole("button", { name: "Regenerate" }));

    expect(screen.getByLabelText(/^Starts for /)).toHaveAttribute("data-value", "2026-11-04T08:00");
    noWrites();
  });

  it("accept writes the edited slots and closes the panel", async () => {
    const user = userEvent.setup();
    vi.mocked(applyPlan).mockResolvedValue({
      blocks: [
        block({
          id: "written",
          taskId: TASK_ID,
          blockType: "task",
          title: TASK_TITLE,
          startTime: "2026-11-04T10:00:00.000Z",
          endTime: "2026-11-04T11:00:00.000Z",
        }),
      ],
      mirroredTaskIds: [TASK_ID],
      skippedTaskIds: [],
    });
    const { onClose } = renderPanel();

    await findProposal();
    setPlanTime(/^Starts for /, "10:00");
    setPlanTime(/^Ends for /, "11:00");

    await user.click(screen.getByRole("button", { name: "Accept plan" }));

    await waitFor(() => {
      expect(applyPlan).toHaveBeenCalledTimes(1);
    });
    expect(applyPlan).toHaveBeenCalledWith({
      dateKey: DATE_KEY,
      timeZone: TIME_ZONE,
      allowConflicts: false,
      slots: [
        {
          taskId: TASK_ID,
          title: TASK_TITLE,
          start: "2026-11-04T10:00:00.000Z",
          end: "2026-11-04T11:00:00.000Z",
        },
      ],
    });
    expect(createBlock).not.toHaveBeenCalled();
    expect(updateBlock).not.toHaveBeenCalled();
    expect(deleteBlock).not.toHaveBeenCalled();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the panel open and explains that nothing was saved", async () => {
    const user = userEvent.setup();
    vi.mocked(applyPlan).mockResolvedValue({
      blocks: [],
      mirroredTaskIds: [],
      skippedTaskIds: [TASK_ID],
    });
    const { onClose } = renderPanel();

    await findProposal();
    await user.click(screen.getByRole("button", { name: "Accept plan" }));

    await waitFor(() => {
      expect(applyPlan).toHaveBeenCalledTimes(1);
    });
    expect(
      screen.getByText("These tasks are already in your plan — nothing new was saved."),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes the panel when at least one block was written", async () => {
    const user = userEvent.setup();
    vi.mocked(applyPlan).mockResolvedValue({
      blocks: [
        block({
          id: "written",
          taskId: TASK_ID,
          blockType: "task",
          title: TASK_TITLE,
          startTime: "2026-11-04T08:00:00.000Z",
          endTime: "2026-11-04T09:00:00.000Z",
        }),
      ],
      mirroredTaskIds: [TASK_ID],
      skippedTaskIds: ["22222222-2222-4222-8222-222222222222"],
    });
    const { onClose } = renderPanel();

    await findProposal();
    await user.click(screen.getByRole("button", { name: "Accept plan" }));

    await waitFor(() => {
      expect(onClose).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("reports the written block count to the page", async () => {
    const user = userEvent.setup();
    vi.mocked(applyPlan).mockResolvedValue({
      blocks: [
        block({
          id: "written",
          taskId: TASK_ID,
          blockType: "task",
          title: TASK_TITLE,
          startTime: "2026-11-04T08:00:00.000Z",
          endTime: "2026-11-04T09:00:00.000Z",
        }),
      ],
      mirroredTaskIds: [TASK_ID],
      skippedTaskIds: [],
    });
    const onApplied = vi.fn();
    const { onClose } = renderPanel(vi.fn(), onApplied);

    await findProposal();
    await user.click(screen.getByRole("button", { name: "Accept plan" }));

    await waitFor(() => {
      expect(onApplied).toHaveBeenCalledWith(1);
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("a conflicting edit needs an explicit confirmation before accept", async () => {
    const user = userEvent.setup();
    vi.mocked(listBlocks).mockResolvedValue([block({ id: "existing" })]);
    renderPanel();

    // The proposal avoids the 08:30–09:30 block (09:30–10:30); the user drags
    // the start into it.
    await findProposal();
    expect(screen.getByLabelText(/^Starts for /)).toHaveAttribute("data-value", "2026-11-04T09:30");

    setPlanTime(/^Starts for /, "09:00");
    expect(
      await screen.findByText(
        "This planned time overlaps with another block. Both stay in your plan and are marked as overlapping.",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Accept plan" }));

    expect(
      await screen.findByText("Tick the box above to keep this plan at these times."),
    ).toBeInTheDocument();
    expect(applyPlan).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole("checkbox", { name: "Keep this plan at these times anyway" }),
    );
    await user.click(screen.getByRole("button", { name: "Accept plan" }));

    await waitFor(() => {
      expect(applyPlan).toHaveBeenCalledTimes(1);
    });
    expect(applyPlan).toHaveBeenCalledWith({
      dateKey: DATE_KEY,
      timeZone: TIME_ZONE,
      allowConflicts: true,
      slots: [
        {
          taskId: TASK_ID,
          title: TASK_TITLE,
          start: "2026-11-04T09:00:00.000Z",
          end: "2026-11-04T10:30:00.000Z",
        },
      ],
    });
  });

  it("drops the confirmation when the times change again", async () => {
    const user = userEvent.setup();
    vi.mocked(listBlocks).mockResolvedValue([block({ id: "existing" })]);
    renderPanel();

    await findProposal();
    setPlanTime(/^Starts for /, "09:00");
    await screen.findByText(/overlaps with another block/);

    await user.click(
      screen.getByRole("checkbox", { name: "Keep this plan at these times anyway" }),
    );

    // Another conflicting interval: the old consent must not carry over.
    setPlanTime(/^Starts for /, "09:15");
    await user.click(screen.getByRole("button", { name: "Accept plan" }));

    expect(
      await screen.findByText("Tick the box above to keep this plan at these times."),
    ).toBeInTheDocument();
    expect(applyPlan).not.toHaveBeenCalled();
  });

  it("a failed accept keeps the panel open with the coded message", async () => {
    const user = userEvent.setup();
    vi.mocked(applyPlan).mockRejectedValue(
      new BlockServiceError("forbidden", BLOCK_ERROR_MESSAGES.forbidden),
    );
    const { onClose } = renderPanel();

    await findProposal();
    await user.click(screen.getByRole("button", { name: "Accept plan" }));

    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(
      "You do not have access to change this block. Sign in again and retry.",
    );
    expect(onClose).not.toHaveBeenCalled();
  });
});
