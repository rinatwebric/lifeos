import { createBrowserRouter, RouterProvider } from "react-router-dom";

import { AppLayout } from "@/components/layout/AppLayout";
import { CheckEmailPage } from "@/features/auth/CheckEmailPage";
import { RedirectIfAuthed, RequireAuth } from "@/features/auth/RequireAuth";
import { ResetPasswordPage } from "@/features/auth/ResetPasswordPage";
import { SignInPage } from "@/features/auth/SignInPage";
import { SignUpPage } from "@/features/auth/SignUpPage";
import { AuthLayout } from "@/features/auth/AuthLayout";
import { useAuth } from "@/features/auth/useAuth";
import { useMessages } from "@/lib/i18n/I18nContext";
import { DashboardPage } from "@/features/dashboard/DashboardPage";
import { GoalDetailPage } from "@/features/goals/GoalDetailPage";
import { GoalsPage } from "@/features/goals/GoalsPage";
import { HabitsPage } from "@/features/habits/HabitsPage";
import { NotFoundPage } from "@/features/misc/NotFoundPage";
import { TasksPage } from "@/features/tasks/TasksPage";

import { RouteErrorPage } from "./RouteErrorPage";

/**
 * Picks the reset-password mode from the session. A recovery link establishes
 * a session (via `exchangeCodeFromUrl` in the provider), so an authenticated
 * visitor sets a new password while an anonymous one requests the email.
 * The `key` remounts when the status flips (loading → authenticated) so the
 * correct mode renders after the code exchange.
 */
function ResetPasswordRoute() {
  const { status } = useAuth();
  const m = useMessages();

  if (status === "loading") {
    return (
      <div role="status" className="text-ui text-muted">
        {m.common.loading}
      </div>
    );
  }

  return (
    <ResetPasswordPage
      key={status}
      initialMode={status === "authenticated" ? "update" : "request"}
    />
  );
}

const router = createBrowserRouter([
  {
    element: <AuthLayout />,
    errorElement: <RouteErrorPage />,
    children: [
      {
        path: "/sign-in",
        element: (
          <RedirectIfAuthed>
            <SignInPage />
          </RedirectIfAuthed>
        ),
      },
      {
        path: "/sign-up",
        element: (
          <RedirectIfAuthed>
            <SignUpPage />
          </RedirectIfAuthed>
        ),
      },
      {
        path: "/check-email",
        element: (
          <RedirectIfAuthed>
            <CheckEmailPage />
          </RedirectIfAuthed>
        ),
      },
      { path: "/reset-password", element: <ResetPasswordRoute /> },
    ],
  },
  {
    path: "/",
    errorElement: <RouteErrorPage />,
    element: (
      <RequireAuth>
        <AppLayout />
      </RequireAuth>
    ),
    children: [
      { index: true, element: <DashboardPage /> },
      { path: "goals", element: <GoalsPage /> },
      { path: "goals/:id", element: <GoalDetailPage /> },
      { path: "tasks", element: <TasksPage /> },
      {
        path: "planner",
        lazy: async () => {
          const { PlannerPage } = await import("@/features/planner/PlannerPage");
          return { Component: PlannerPage };
        },
      },
      { path: "habits", element: <HabitsPage /> },
      {
        path: "analytics",
        lazy: async () => {
          const { AnalyticsPage } = await import("@/features/analytics/AnalyticsPage");
          return { Component: AnalyticsPage };
        },
      },
      {
        path: "assistant",
        lazy: async () => {
          const { AssistantPage } = await import("@/features/assistant/AssistantPage");
          return { Component: AssistantPage };
        },
      },
      {
        path: "settings",
        lazy: async () => {
          const { SettingsPage } = await import("@/features/settings/SettingsPage");
          return { Component: SettingsPage };
        },
      },
    ],
  },
  {
    path: "*",
    errorElement: <RouteErrorPage />,
    element: (
      <RequireAuth>
        <NotFoundPage />
      </RequireAuth>
    ),
  },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
