import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import { AssistantServiceError, ASSISTANT_ERROR_MESSAGES } from "./errors";
import {
  useApproveProposal,
  useConversations,
  useCreateConversation,
  useDeleteConversation,
  useMarkStoppedAnswer,
  useMessages,
  useRejectProposal,
  useSendMessage,
} from "./hooks";
import { ChatPanel } from "./ChatPanel";
import { assistant } from "./queryKeys";

vi.mock("./hooks", () => ({
  useConversations: vi.fn(),
  useCreateConversation: vi.fn(),
  useDeleteConversation: vi.fn(),
  useMarkStoppedAnswer: vi.fn(),
  useMessages: vi.fn(),
  useSendMessage: vi.fn(),
  useApproveProposal: vi.fn(),
  useRejectProposal: vi.fn(),
}));

const mockedConversations = vi.mocked(useConversations);
const mockedMessages = vi.mocked(useMessages);
const mockedSend = vi.mocked(useSendMessage);
const mockedCreate = vi.mocked(useCreateConversation);
const mockedMarkStopped = vi.mocked(useMarkStoppedAnswer);
const mockedApprove = vi.mocked(useApproveProposal);
const mockedReject = vi.mocked(useRejectProposal);
const mockedDelete = vi.mocked(useDeleteConversation);

function stubDecideMocks(): void {
  mockedCreate.mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue({ id: "conv-new" }),
    isPending: false,
    error: null,
    reset: vi.fn(),
  } as unknown as ReturnType<typeof useCreateConversation>);
  mockedMarkStopped.mockReturnValue({
    mutateAsync: vi.fn().mockResolvedValue(undefined),
    isPending: false,
    error: null,
    reset: vi.fn(),
  } as unknown as ReturnType<typeof useMarkStoppedAnswer>);
  mockedApprove.mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
    error: null,
    reset: vi.fn(),
  } as unknown as ReturnType<typeof useApproveProposal>);
  mockedReject.mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
    error: null,
    reset: vi.fn(),
  } as unknown as ReturnType<typeof useRejectProposal>);
  mockedDelete.mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
    error: null,
    reset: vi.fn(),
  } as unknown as ReturnType<typeof useDeleteConversation>);
}

function stubQueries(options?: {
  conversations?: Array<{ id: string; title: string }>;
  messages?: Array<{
    id: string;
    role: "user" | "assistant";
    content: string;
    metadata?: Record<string, unknown>;
  }>;
}) {
  mockedConversations.mockReturnValue({
    data: options?.conversations ?? [],
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useConversations>);

  mockedMessages.mockReturnValue({
    data: options?.messages ?? [],
    isSuccess: true,
    isLoading: false,
    isError: false,
    error: null,
    refetch: vi.fn(),
  } as unknown as ReturnType<typeof useMessages>);
  stubDecideMocks();
}

function renderPanel() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const view = render(
    <QueryClientProvider client={client}>
      <ChatPanel />
    </QueryClientProvider>,
  );
  return { ...view, client };
}

describe("ChatPanel", () => {
  it("copies a message from the message action", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });
    stubQueries({
      conversations: [{ id: "c1", title: "Plan my week" }],
      messages: [{ id: "m1", role: "assistant", content: "Plan my week" }],
    });
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();
    await user.click(screen.getByRole("button", { name: "Copy message" }));

    await waitFor(() => expect(writeText).toHaveBeenCalledWith("Plan my week"));
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument();
  });

  it("shows the honest empty state with examples", () => {
    stubQueries();
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    expect(screen.getByText("Ask about your week, or ask for a plan.")).toBeInTheDocument();
    expect(
      screen.getAllByText(/Nothing changes until you review and confirm/)[0],
    ).toBeInTheDocument();
    expect(
      screen.getByText("I want to become a frontend developer in 6 months."),
    ).toBeInTheDocument();
  });

  it("sends a message and clears the composer", async () => {
    const user = userEvent.setup();
    stubQueries();
    const mutateAsync = vi.fn().mockResolvedValue({
      conversationId: "conv-1",
      userMessageId: "u-1",
      assistantMessageId: "a-1",
      proposalId: "p-1",
      proposal: {
        proposalType: "task_creation",
        summary: "Two starter tasks.",
        reasoning: "Small steps first.",
        actions: [],
      },
    });
    mockedSend.mockReturnValue({
      mutateAsync,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    const composer = screen.getByLabelText("Message");
    await user.type(composer, "Plan my week");
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalledWith(
        expect.objectContaining({
          message: "Plan my week",
          conversationId: "conv-new",
        }),
      );
    });
    await waitFor(() => {
      expect(composer).toHaveValue("");
    });
  });

  it("shows the user's message and a thinking state before the answer arrives", async () => {
    const user = userEvent.setup();
    stubQueries();
    const deferred: { resolve: (value: unknown) => void } = {
      resolve: () => undefined,
    };
    const mutateAsync = vi.fn(
      () =>
        new Promise((resolve) => {
          deferred.resolve = resolve;
        }),
    );
    mockedSend.mockReturnValue({
      mutateAsync,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    await user.type(screen.getByLabelText("Message"), "Plan my week");
    await user.click(screen.getByRole("button", { name: "Send" }));

    expect(screen.getByText("Plan my week")).toBeInTheDocument();
    expect(screen.getByText("Checking your goals and tasks…")).toBeInTheDocument();
    expect(screen.getByLabelText("Message")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Stop answering" })).toBeInTheDocument();

    deferred.resolve({
      conversationId: "conv-1",
      userMessageId: "u-1",
      assistantMessageId: "a-1",
      proposalId: "p-1",
      proposal: {
        proposalType: "task_creation",
        summary: "Two starter tasks.",
        reasoning: "Small steps first.",
        actions: [],
      },
    });
    await waitFor(() => {
      expect(screen.getByText("Two starter tasks.")).toBeInTheDocument();
    });
  });

  it("aborts a pending request and returns the text to the composer", async () => {
    const user = userEvent.setup();
    stubQueries();
    const mutateAsync = vi.fn(
      ({ signal }: { signal?: AbortSignal }) =>
        new Promise((_, reject) => {
          signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    mockedSend.mockReturnValue({
      mutateAsync,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    const { client } = renderPanel();

    const composer = screen.getByLabelText("Message");
    await user.type(composer, "Plan my week");
    await user.click(screen.getByRole("button", { name: "Send" }));

    const stop = await screen.findByRole("button", { name: "Stop answering" });
    await user.click(stop);

    await waitFor(() => {
      expect(screen.queryByText("Checking your goals and tasks…")).not.toBeInTheDocument();
    });
    expect(screen.queryByText("Could not send message")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
    expect(composer).not.toBeDisabled();
    expect(composer).toHaveValue("");

    // The stopped turn is not unsent: its message stays in the dialog cache.
    const cached = client.getQueryData<
      Array<{ role: string; content: string; metadata?: { stopped?: boolean } }>
    >(assistant.messages("conv-new"));
    expect(
      cached?.some((message) => message.role === "user" && message.content === "Plan my week"),
    ).toBe(true);
    expect(
      cached?.some(
        (message) =>
          message.role === "assistant" &&
          (message as { metadata?: { stopped?: boolean } }).metadata?.stopped === true,
      ),
    ).toBe(true);
  });

  it("renders a stopped-answer divider instead of a bubble", () => {
    stubQueries({
      conversations: [{ id: "c1", title: "Plan my week" }],
      messages: [
        { id: "u1", role: "user", content: "Plan my week" },
        { id: "a1", role: "assistant", content: "Stopped", metadata: { stopped: true } },
        { id: "a2", role: "assistant", content: "Late answer from the server" },
      ],
    });
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    expect(screen.getByText("You stopped the response.")).toBeInTheDocument();
    expect(screen.queryByText("Late answer from the server")).not.toBeInTheDocument();
  });

  it("keeps only the partial text of a stopped answer", () => {
    stubQueries({
      conversations: [{ id: "c1", title: "Plan my week" }],
      messages: [
        { id: "u1", role: "user", content: "Plan my week" },
        { id: "a1", role: "assistant", content: "Full answer the server finished later" },
        { id: "a2", role: "assistant", content: "Partial text", metadata: { stoppedPartial: true } },
        { id: "a3", role: "assistant", content: "Stopped", metadata: { stopped: true } },
      ],
    });
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    expect(screen.getByText("Partial text")).toBeInTheDocument();
    expect(
      screen.queryByText("Full answer the server finished later"),
    ).not.toBeInTheDocument();
    expect(screen.getByText("You stopped the response.")).toBeInTheDocument();
  });

  it("keeps the stopped divider after its user message", () => {
    stubQueries({
      conversations: [{ id: "c1", title: "Plan my week" }],
      messages: [
        { id: "a1", role: "assistant", content: "Stopped", metadata: { stopped: true } },
        { id: "u1", role: "user", content: "Plan my week" },
      ],
    });
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    const text = document.body.textContent ?? "";
    expect(text.indexOf("Plan my week")).toBeLessThan(
      text.indexOf("You stopped the response."),
    );
  });

  it("keeps one dialog when a first turn is stopped and sent again", async () => {
    const user = userEvent.setup();
    stubQueries();
    const createAsync = vi.fn().mockResolvedValue({ id: "conv-new" });
    mockedCreate.mockReturnValue({
      mutateAsync: createAsync,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useCreateConversation>);
    const sendAsync = vi.fn(
      ({ signal }: { signal?: AbortSignal }) =>
        new Promise((_, reject) => {
          signal?.addEventListener("abort", () => reject(new Error("aborted")));
        }),
    );
    mockedSend.mockReturnValue({
      mutateAsync: sendAsync,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    const composer = screen.getByLabelText("Message");
    await user.type(composer, "Plan my week");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(createAsync).toHaveBeenCalledTimes(1);
    });
    await user.click(await screen.findByRole("button", { name: "Stop answering" }));
    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Stop answering" })).not.toBeInTheDocument();
    });

    await user.type(composer, "Plan my week");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await user.click(await screen.findByRole("button", { name: "Stop answering" }));

    expect(createAsync).toHaveBeenCalledTimes(1);
    expect(sendAsync).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ conversationId: "conv-new" }),
    );
    expect(sendAsync).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({ conversationId: "conv-new" }),
    );
  });

  it("stops a typing answer without dumping the rest", async () => {
    const user = userEvent.setup();
    stubQueries();
    const fullSummary = "Two starter tasks. ".repeat(40).trim();
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({
        conversationId: "conv-1",
        userMessageId: "u-1",
        assistantMessageId: "a-1",
        proposalId: "p-1",
        proposal: {
          proposalType: "task_creation",
          summary: fullSummary,
          reasoning: "",
          actions: [],
        },
      }),
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    const { client } = renderPanel();

    await user.type(screen.getByLabelText("Message"), "Plan my week");
    await user.click(screen.getByRole("button", { name: "Send" }));
    const stop = await screen.findByRole("button", { name: "Stop answering" });

    // Let a few characters type out, then stop before the summary finishes.
    await new Promise((resolve) => setTimeout(resolve, 100));
    await user.click(stop);

    await waitFor(() => {
      expect(screen.queryByRole("button", { name: "Stop answering" })).not.toBeInTheDocument();
    });
    const cached = client.getQueryData<Array<{ role: string; content: string }>>(
      assistant.messages("conv-1"),
    );
    const answer = cached?.find((message) => message.role === "assistant");

    expect(answer?.content.startsWith("Two starter")).toBe(true);
    expect(answer?.content).not.toBe(fullSummary);
    expect(screen.getByLabelText("Message")).not.toBeDisabled();
  });

  it("disables Send on empty and overlong drafts with a counter", async () => {
    const user = userEvent.setup();
    stubQueries();
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    const send = screen.getByRole("button", { name: "Send" });
    expect(send).toBeDisabled();

    const composer = screen.getByLabelText("Message");
    await user.type(composer, "hi");
    expect(send).not.toBeDisabled();
    expect(screen.getByText("2 / 4000")).toBeInTheDocument();

    await user.clear(composer);
    fireEvent.change(composer, { target: { value: "x".repeat(4001) } });
    expect(send).toBeDisabled();
    expect(screen.getByText("4001 / 4000")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("too long");
  });

  it("does not offer a review when the answer proposes no actions", async () => {
    const user = userEvent.setup();
    stubQueries();
    const mutateAsync = vi.fn().mockResolvedValue({
      conversationId: "c1",
      userMessageId: "u1",
      assistantMessageId: "a1",
      proposalId: "p1",
      proposal: {
        proposalType: "productivity_analysis",
        summary: "Я умею создавать цели, задачи и план.",
        reasoning: "Ответ без изменений в данных.",
        actions: [],
      },
    });
    mockedSend.mockReturnValue({
      mutateAsync,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    await user.type(screen.getByLabelText("Message"), "что ты умеешь");
    await user.click(screen.getByRole("button", { name: "Send" }));

    await waitFor(() => {
      expect(mutateAsync).toHaveBeenCalled();
    });
    expect(screen.queryByRole("button", { name: "Review proposal" })).not.toBeInTheDocument();
  });

  it("explains the rate limit with the next step", () => {
    stubQueries();
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: false,
      error: new AssistantServiceError("rate_limited", ASSISTANT_ERROR_MESSAGES.rate_limited, 429),
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    expect(
      screen.getByText("You have sent a lot of messages today. Your count resets tomorrow."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("The daily limit is 50 messages. Your count resets tomorrow."),
    ).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });

  it("disables the composer while sending", () => {
    stubQueries();
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn(),
      isPending: true,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);

    renderPanel();

    expect(screen.getByLabelText("Message")).toBeDisabled();
    expect(screen.getByRole("button", { name: "Send" })).toBeDisabled();
  });

  it("shows Applied N of M actions after approve and clears on next send", async () => {
    const user = userEvent.setup();
    stubQueries();
    const sendMutate = vi.fn().mockResolvedValue({
      conversationId: "conv-1",
      userMessageId: "u-1",
      assistantMessageId: "a-1",
      proposalId: "p-1",
      proposal: {
        proposalType: "task_creation",
        summary: "Two starter tasks.",
        reasoning: "Small steps first.",
        actions: [
          {
            type: "create_task",
            title: "Write the outline",
            description: null,
            goalId: null,
            milestoneId: null,
            priority: null,
            dueDate: null,
            estimatedDurationMinutes: null,
          },
          {
            type: "create_task",
            title: "Read one chapter",
            description: null,
            goalId: null,
            milestoneId: null,
            priority: null,
            dueDate: null,
            estimatedDurationMinutes: null,
          },
        ],
      },
    });
    mockedSend.mockReturnValue({
      mutateAsync: sendMutate,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);
    const approveMutate = vi.fn().mockResolvedValue({
      proposalId: "p-1",
      status: "approved",
      conversationId: "conv-1",
      applied: 2,
      total: 2,
    });
    mockedApprove.mockReturnValue({
      mutateAsync: approveMutate,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useApproveProposal>);

    renderPanel();

    await user.type(screen.getByLabelText("Message"), "Plan my week");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Review proposal" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Review proposal" }));
    await user.click(screen.getByRole("button", { name: "Accept all" }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Applied 2 of 2 actions.");
    });
    expect(screen.queryByRole("button", { name: "Review proposal" })).not.toBeInTheDocument();

    await user.type(screen.getByLabelText("Message"), "Another week");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(screen.queryByText("Applied 2 of 2 actions.")).not.toBeInTheDocument();
    });
  });

  it("shows Rejected. Nothing was changed. after reject", async () => {
    const user = userEvent.setup();
    stubQueries();
    mockedSend.mockReturnValue({
      mutateAsync: vi.fn().mockResolvedValue({
        conversationId: "conv-1",
        userMessageId: "u-1",
        assistantMessageId: "a-1",
        proposalId: "p-1",
        proposal: {
          proposalType: "task_creation",
          summary: "Two starter tasks.",
          reasoning: "Small steps first.",
          actions: [
            {
              type: "create_task",
              title: "Review today's priorities",
              description: null,
              goalId: null,
              milestoneId: null,
              priority: null,
              dueDate: null,
              estimatedDurationMinutes: 30,
            },
          ],
        },
      }),
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useSendMessage>);
    const rejectMutate = vi.fn().mockResolvedValue({
      proposalId: "p-1",
      status: "rejected",
      conversationId: "conv-1",
      applied: 0,
      total: 0,
    });
    mockedReject.mockReturnValue({
      mutateAsync: rejectMutate,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useRejectProposal>);

    renderPanel();

    await user.type(screen.getByLabelText("Message"), "Plan my week");
    await user.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Review proposal" })).toBeInTheDocument();
    });

    await user.click(screen.getByRole("button", { name: "Review proposal" }));
    await user.click(screen.getByRole("button", { name: "Reject" }));

    await waitFor(() => {
      expect(screen.getByRole("status")).toHaveTextContent("Rejected. Nothing was changed.");
    });
  });
  it("deletes a conversation after explicit confirmation", async () => {
    stubQueries({
      conversations: [
        { id: "c1", title: "Plan my week" },
        { id: "c2", title: "Break down a goal" },
      ],
    });
    const mutateAsync = vi.fn().mockResolvedValue(undefined);
    mockedDelete.mockReturnValue({
      mutateAsync,
      isPending: false,
      error: null,
      reset: vi.fn(),
    } as unknown as ReturnType<typeof useDeleteConversation>);
    const user = userEvent.setup();

    renderPanel();
    await user.click(screen.getByRole("button", { name: "Delete conversation: Plan my week" }));

    const dialog = screen.getByRole("dialog", { name: "Delete this conversation?" });
    await user.click(within(dialog).getByRole("button", { name: "Delete conversation" }));

    await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith("c1"));
  });
});
