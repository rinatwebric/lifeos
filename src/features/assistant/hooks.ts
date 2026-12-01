import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { goals } from "@/features/goals/queryKeys";
import { planner } from "@/features/planner/queryKeys";
import { tasks } from "@/features/tasks/queryKeys";

import {
  approveProposal,
  createConversation,
  deleteConversation,
  markStoppedAnswer,
  listConversations,
  listMessages,
  rejectProposal,
  sendMessage,
} from "./api";
import { assistant } from "./queryKeys";
import type { SendMessageInput } from "./schemas";

export interface SendMessageVariables extends SendMessageInput {
  /** Aborts the in-flight request when the user stops the answer. */
  signal?: AbortSignal;
}

/**
 * Dialog list (RLS-scoped read, newest first). No arguments — identity comes
 * from the session inside the service.
 */
export function useConversations() {
  return useQuery({
    queryKey: assistant.conversations,
    queryFn: () => listConversations(),
  });
}

/**
 * One dialog's messages (RLS-scoped read, chronological). Disabled without
 * an id so no request fires for an unselected dialog.
 */
export function useMessages(conversationId: string | undefined) {
  return useQuery({
    queryKey: assistant.messages(conversationId ?? ""),
    queryFn: () => listMessages(conversationId as string),
    enabled: Boolean(conversationId),
  });
}

/** Persists the stopped divider after the client aborts a waiting turn. */
export function useMarkStoppedAnswer() {
  return useMutation({
    mutationFn: ({
      conversationId,
      partial = "",
    }: {
      conversationId: string;
      partial?: string;
    }) => markStoppedAnswer(conversationId, partial),
  });
}

/** Creates a dialog before its first message so retries never fork chats. */
export function useCreateConversation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (title: string) => createConversation(title),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: assistant.conversations });
    },
  });
}

/** Delete one dialog and drop its cached messages. */
export function useDeleteConversation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (conversationId: string) => deleteConversation(conversationId),
    onSuccess: (_result, conversationId) => {
      queryClient.removeQueries({ queryKey: assistant.messages(conversationId) });
      void queryClient.invalidateQueries({ queryKey: assistant.conversations });
    },
  });
}

/**
 * One assistant turn. On success only the assistant prefix is invalidated
 * (the list — a new dialog may have been created — plus the answered
 * dialog). `["goals", "list"]` and `["tasks", ...]` are never touched here:
 * a proposal changes nothing until step 7 applies it after human approval.
 */
export function useSendMessage({
  invalidateMessages = true,
}: { invalidateMessages?: boolean } = {}) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ message, conversationId, signal }: SendMessageVariables) =>
      sendMessage({ message, conversationId }, { signal }),
    onSuccess: (result, variables) => {
      void queryClient.invalidateQueries({ queryKey: assistant.conversations });
      const conversationId = result.conversationId ?? variables.conversationId;
      // ChatPanel keeps the message cache stable while it types the summary,
      // then invalidates once. Other callers keep the eager refresh.
      if (invalidateMessages && conversationId) {
        void queryClient.invalidateQueries({
          queryKey: assistant.messages(conversationId),
        });
      }
    },
  });
}

/**
 * Approve a proposal after human confirmation (step 7–8). The server re-reads
 * the stored row as the caller, re-validates every selected action BEFORE
 * the first write, claims `pending → approved + applied_at` atomically
 * (parallel approves apply once), applies the subset in order, and rolls
 * back to `pending` on a mid-apply failure. `selectedIndexes` is the
 * per-item subset; absent means "all actions" (backward compatible).
 * Real rows changed — so every affected cache is refreshed: the assistant
 * proposal list + the answered dialog, all tasks lists/details
 * (created/rescheduled/ mirrored tasks), all goals keys (lists, details,
 * milestones), and the planner blocks (new `task` blocks + Д8 mirrors the
 * Dashboard reads).
 */
export interface ApproveProposalVariables {
  proposalId: string;
  selectedIndexes?: number[];
}

export function useApproveProposal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (variables: string | ApproveProposalVariables) =>
      typeof variables === "string"
        ? approveProposal(variables)
        : approveProposal(variables.proposalId, variables.selectedIndexes),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: assistant.proposals() });
      if (result.conversationId) {
        void queryClient.invalidateQueries({
          queryKey: assistant.messages(result.conversationId),
        });
      }
      void queryClient.invalidateQueries({ queryKey: tasks.all });
      void queryClient.invalidateQueries({ queryKey: goals.all });
      void queryClient.invalidateQueries({ queryKey: planner.blocks });
    },
  });
}

/**
 * Reject a proposal (step 7). Nothing is written except the status flip
 * (`rejected`, `applied_at` stays null per the symmetric CHECK) plus one
 * audit message — so only the assistant prefix is invalidated. A repeated
 * reject is idempotent (200); rejecting an approved proposal is a 409 and
 * leaves every cache untouched because the mutation fails.
 */
export function useRejectProposal() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (proposalId: string) => rejectProposal(proposalId),
    onSuccess: (result) => {
      void queryClient.invalidateQueries({ queryKey: assistant.proposals() });
      if (result.conversationId) {
        void queryClient.invalidateQueries({
          queryKey: assistant.messages(result.conversationId),
        });
      }
    },
  });
}
