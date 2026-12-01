import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { getPreferences, getProfile, updatePreferences, updateProfile } from "./api";
import { signOut } from "@/features/auth/api";
import type { Profile, UserPreferences } from "@/types/domain";
import { SETTINGS_COPY, SettingsPage } from "./SettingsPage";
import { ThemeProvider } from "@/app/theme";
import { LocaleProvider } from "@/lib/i18n/I18nContext";
import { en } from "@/lib/i18n/dictionaries/en";

vi.mock("@/features/auth/api", () => ({ signOut: vi.fn() }));

vi.mock("./api", () => ({
  getProfile: vi.fn(),
  getPreferences: vi.fn(),
  updateProfile: vi.fn(),
  updatePreferences: vi.fn(),
  markOnboarded: vi.fn(),
  profileQueryKey: ["profile"],
  preferencesQueryKey: ["preferences"],
}));

vi.mock("@/features/auth/useAuth", () => ({
  useAuth: () => ({
    status: "authenticated" as const,
    user: { id: "u1", email: "ada@example.com" },
    session: { user: { id: "u1" } },
  }),
}));

vi.mock("@/lib/env", () => ({ isSupabaseConfigured: true }));

const mockedGetProfile = vi.mocked(getProfile);
const mockedGetPreferences = vi.mocked(getPreferences);
const mockedUpdateProfile = vi.mocked(updateProfile);
const mockedUpdatePreferences = vi.mocked(updatePreferences);

const mockedSignOut = vi.mocked(signOut);

const PROFILE: Profile = {
  id: "u1",
  fullName: "Ada",
  avatarUrl: null,
  timezone: "Asia/Bishkek",
  language: "en",
  theme: "light",
  onboardedAt: "2026-11-03T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const PREFERENCES: UserPreferences = {
  id: "p1",
  userId: "u1",
  wakeUpTime: "07:00",
  sleepTime: "23:00",
  workingHours: {},
  studyHours: {},
  preferredWorkPeriods: {},
  notificationPreferences: {},
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

function renderSettings() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidateSpy = vi.spyOn(client, "invalidateQueries");

  const view = render(
    <QueryClientProvider client={client}>
      <LocaleProvider>
        <ThemeProvider>
          <SettingsPage />
        </ThemeProvider>
      </LocaleProvider>
    </QueryClientProvider>,
  );

  return { invalidateSpy, ...view };
}
beforeEach(() => {
  vi.clearAllMocks();
  window.localStorage.clear();
  document.documentElement.classList.remove("dark");
  document.documentElement.lang = "en";
  mockedSignOut.mockResolvedValue(undefined);
  mockedGetProfile.mockResolvedValue({ ...PROFILE });
  mockedGetPreferences.mockResolvedValue({ ...PREFERENCES });
  mockedUpdateProfile.mockImplementation(async (input) => ({ ...PROFILE, ...input }) as never);
  mockedUpdatePreferences.mockImplementation(
    async (input) =>
      ({
        ...PREFERENCES,
        wakeUpTime: input.wakeUpTime ?? PREFERENCES.wakeUpTime,
        sleepTime: input.sleepTime ?? PREFERENCES.sleepTime,
      }) as never,
  );
});

describe("SettingsPage", () => {
  it("shows a loading placeholder while the profile loads", () => {
    mockedGetProfile.mockReturnValue(new Promise(() => {}) as never);
    mockedGetPreferences.mockReturnValue(new Promise(() => {}) as never);
    renderSettings();

    expect(screen.getByRole("status")).toHaveTextContent(en.settings.loading);
  });

  it("renders the email read-only with profile and day-setup values", async () => {
    renderSettings();

    const email = (await screen.findByLabelText(en.settings.emailLabel)) as HTMLInputElement;
    expect(email).toHaveValue("ada@example.com");
    expect(email).toHaveAttribute("readonly");

    expect(screen.getByLabelText(en.settings.nameLabel)).toHaveValue("Ada");
    expect(screen.getByLabelText(en.preferences.timezoneLabel)).toHaveValue(
      "Bishkek (UTC+06:00)",
    );
    expect(screen.getByLabelText(en.preferences.wakeLabel)).toHaveAttribute("data-value", "07:00");
    expect(screen.getByLabelText(en.preferences.sleepLabel)).toHaveAttribute("data-value", "23:00");
  });

  it("saves only the name with its own button", async () => {
    const user = userEvent.setup();
    const { invalidateSpy } = renderSettings();

    await screen.findByLabelText(en.settings.nameLabel);

    await user.clear(screen.getByLabelText(en.settings.nameLabel));
    await user.type(screen.getByLabelText(en.settings.nameLabel), "Ada Lovelace");
    await user.click(screen.getByRole("button", { name: en.settings.nameSubmit }));

    await waitFor(() =>
      expect(mockedUpdateProfile).toHaveBeenCalledWith({ fullName: "Ada Lovelace" }),
    );
    expect(mockedUpdateProfile).not.toHaveBeenCalledWith(
      expect.objectContaining({ language: expect.anything() }),
    );
    expect(mockedUpdateProfile).not.toHaveBeenCalledWith(
      expect.objectContaining({ theme: expect.anything() }),
    );
    expect(await screen.findByText(en.settings.nameSaved)).toBeInTheDocument();
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["profile"] });
  });

  it("clears the name-saved notice as soon as the name is edited again", async () => {
    const user = userEvent.setup();
    renderSettings();

    await screen.findByLabelText(en.settings.nameLabel);
    await user.clear(screen.getByLabelText(en.settings.nameLabel));
    await user.type(screen.getByLabelText(en.settings.nameLabel), "Ada Lovelace");
    await user.click(screen.getByRole("button", { name: en.settings.nameSubmit }));

    expect(await screen.findByText(en.settings.nameSaved)).toBeInTheDocument();

    await user.type(screen.getByLabelText(en.settings.nameLabel), " Cooper");

    await waitFor(() => expect(screen.queryByText(en.settings.nameSaved)).not.toBeInTheDocument());
  });

  it("clears the day-setup saved notice when its fields are edited again", async () => {
    const user = userEvent.setup();
    renderSettings();

    await screen.findByLabelText(en.preferences.wakeLabel);
    await user.click(screen.getByRole("button", { name: en.preferences.submit }));

    expect(await screen.findByText(en.preferences.saved)).toBeInTheDocument();

    await user.clear(screen.getByLabelText(en.preferences.timezoneLabel));
    await user.type(screen.getByLabelText(en.preferences.timezoneLabel), "Europe/Berlin");

    await waitFor(() => expect(screen.queryByText(en.preferences.saved)).not.toBeInTheDocument());
  });

  it("resolves a typed city and restores the zone when the text means nothing", async () => {
    const user = userEvent.setup();
    renderSettings();

    const field = (await screen.findByLabelText(
      en.preferences.timezoneLabel,
    )) as HTMLInputElement;

    await user.clear(field);
    await user.type(field, "Berlin");
    await user.tab();
    expect(field.value).toMatch(/^Berlin \(UTC\+0[12]:00\)$/);

    await user.clear(field);
    await user.type(field, "Nowhere");
    await user.tab();
    expect(field.value).toMatch(/^Berlin \(UTC\+0[12]:00\)$/);
  });

  it("suggests cities for a typed country and commits the picked zone", async () => {
    const user = userEvent.setup();
    renderSettings();

    const field = (await screen.findByLabelText(
      en.preferences.timezoneLabel,
    )) as HTMLInputElement;

    await user.clear(field);
    await user.type(field, "Germa");

    const option = (await screen.findAllByRole("option")).find((item) =>
      item.textContent?.includes("Germany · Berlin"),
    );
    expect(option).toBeDefined();
    await user.click(option as HTMLElement);

    expect(field.value).toMatch(/^Berlin \(UTC\+0[12]:00\)$/);

    await user.click(screen.getByRole("button", { name: en.preferences.submit }));

    await waitFor(() =>
      expect(mockedUpdateProfile).toHaveBeenCalledWith({ timezone: "Europe/Berlin" }),
    );
  });

  it("saves the day setup across both tables and invalidates both keys", async () => {
    const user = userEvent.setup();
    const { invalidateSpy } = renderSettings();

    await screen.findByLabelText(en.preferences.wakeLabel);

    // A city alone is enough: the field resolves it to the stored zone id.
    await user.clear(screen.getByLabelText(en.preferences.timezoneLabel));
    await user.type(screen.getByLabelText(en.preferences.timezoneLabel), "Berlin");
    await user.click(screen.getByRole("button", { name: en.preferences.submit }));

    await waitFor(() =>
      expect(mockedUpdateProfile).toHaveBeenCalledWith({ timezone: "Europe/Berlin" }),
    );
    await waitFor(() =>
      expect(mockedUpdatePreferences).toHaveBeenCalledWith({
        wakeUpTime: "07:00",
        sleepTime: "23:00",
      }),
    );
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["profile"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["preferences"] });
  });

  it("reports which table failed instead of swallowing the error", async () => {
    const user = userEvent.setup();
    mockedUpdateProfile.mockRejectedValueOnce(new Error("profiles down"));
    renderSettings();

    await screen.findByLabelText(en.preferences.wakeLabel);
    await user.click(screen.getByRole("button", { name: en.preferences.submit }));

    expect(await screen.findByRole("alert")).toHaveTextContent(en.preferences.profileErrorPrefix);
    // The preferences write still landed and its key was invalidated.
    expect(mockedUpdatePreferences).toHaveBeenCalled();
  });

  it("signs out from settings", async () => {
    const user = userEvent.setup();
    renderSettings();

    await screen.findByLabelText(en.preferences.wakeLabel);
    await user.click(screen.getByRole("button", { name: en.settings.signOut }));

    await waitFor(() => expect(mockedSignOut).toHaveBeenCalledTimes(1));
  });

  it("reports a sign-out failure instead of failing silently", async () => {
    const user = userEvent.setup();
    mockedSignOut.mockRejectedValueOnce(new Error("network down"));
    renderSettings();

    await screen.findByLabelText(en.preferences.wakeLabel);
    await user.click(screen.getByRole("button", { name: en.settings.signOut }));

    expect(await screen.findByRole("alert")).toHaveTextContent(en.settings.signOutFailed);
  });

  it("keeps SETTINGS_COPY for backward compatibility", () => {
    expect(SETTINGS_COPY.title).toBe("Settings");
  });
});
