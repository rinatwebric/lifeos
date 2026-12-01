import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useQueryClient } from "@tanstack/react-query";

import { preferencesQueryKey, profileQueryKey, updatePreferences, updateProfile } from "./api";
import { preferencesFormSchema, type PreferencesFormValues } from "./schemas";
import { zodResolver } from "@/features/auth/resolver";
import { Button } from "@/components/ui/Button";
import { Field } from "@/components/ui/Field";
import { TimePicker } from "@/components/ui/TimePicker";
import { useLocale, useMessages } from "@/lib/i18n/I18nContext";

import { TimezoneInput } from "./TimezoneInput";

interface PreferencesFormProps {
  defaultValues: PreferencesFormValues;
  /** Called after both tables saved; onboarding uses it to mark onboarded. */
  onSaved?: () => void | Promise<void>;
  submitLabel?: string;
  idPrefix?: string;
}

/**
 * Shared day-setup form (time zone + wake/sleep). Owns the two-table save:
 * `profiles.timezone` and `user_preferences` wake/sleep are updated
 * independently, each failure is reported separately, and only the fulfilled
 * query keys are invalidated (never `clear()`).
 */
export function PreferencesForm({
  defaultValues,
  onSaved,
  submitLabel,
  idPrefix = "prefs",
}: PreferencesFormProps) {
  const m = useMessages();
  const t = m.preferences;
  const locale = useLocale();
  const queryClient = useQueryClient();
  const [isPending, setIsPending] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [preferencesError, setPreferencesError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<PreferencesFormValues>({
    resolver: zodResolver(preferencesFormSchema),
    defaultValues,
  });

  const wakeUpTime = watch("wakeUpTime") ?? "";
  const sleepTime = watch("sleepTime") ?? "";

  const onSubmit = async (values: PreferencesFormValues): Promise<void> => {
    setProfileError(null);
    setPreferencesError(null);
    setSaved(false);
    setIsPending(true);

    try {
      const [profileResult, preferencesResult] = await Promise.allSettled([
        updateProfile({ timezone: values.timezone }),
        updatePreferences({ wakeUpTime: values.wakeUpTime, sleepTime: values.sleepTime }),
      ]);

      let ok = true;

      if (profileResult.status === "fulfilled") {
        await queryClient.invalidateQueries({ queryKey: profileQueryKey });
      } else {
        ok = false;
        setProfileError(
          `${t.profileErrorPrefix} ${messageOf(profileResult.reason, t.fallbackError)}`,
        );
      }

      if (preferencesResult.status === "fulfilled") {
        await queryClient.invalidateQueries({ queryKey: preferencesQueryKey });
      } else {
        ok = false;
        setPreferencesError(
          `${t.preferencesErrorPrefix} ${messageOf(preferencesResult.reason, t.fallbackError)}`,
        );
      }

      if (ok) {
        setSaved(true);
        await onSaved?.();
      }
    } finally {
      setIsPending(false);
    }
  };

  const timezoneId = `${idPrefix}-timezone`;
  const wakeId = `${idPrefix}-wake`;
  const sleepId = `${idPrefix}-sleep`;

  return (
    <form
      noValidate
      aria-busy={isPending || undefined}
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="space-y-5"
    >
      <div className="space-y-1.5">
        <label htmlFor={timezoneId} className="block text-ui font-medium text-content">
          {t.timezoneLabel}
        </label>
        <Controller
          control={control}
          name="timezone"
          render={({ field }) => (
            <TimezoneInput
              id={timezoneId}
              value={field.value}
              locale={locale}
              disabled={isPending}
              invalid={Boolean(errors.timezone)}
              aria-describedby={errors.timezone ? `${timezoneId}-error` : undefined}
              onChange={(zone) => {
                setSaved(false);
                field.onChange(zone);
              }}
              onEdit={() => setSaved(false)}
            />
          )}
        />
        {errors.timezone ? (
          <p id={`${timezoneId}-error`} role="alert" className="text-micro text-danger">
            {errors.timezone.message}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field id={wakeId} label={t.wakeLabel} error={errors.wakeUpTime?.message}>
          <TimePicker
            value={wakeUpTime}
            disabled={isPending}
            className="min-w-0"
            onChange={(next) => {
              setSaved(false);
              setValue("wakeUpTime", next, { shouldValidate: true, shouldDirty: true });
            }}
          />
        </Field>

        <Field id={sleepId} label={t.sleepLabel} error={errors.sleepTime?.message}>
          <TimePicker
            value={sleepTime}
            disabled={isPending}
            className="min-w-0"
            onChange={(next) => {
              setSaved(false);
              setValue("sleepTime", next, { shouldValidate: true, shouldDirty: true });
            }}
          />
        </Field>
      </div>

      {profileError ? (
        <p role="alert" className="text-caption text-danger">
          {profileError}
        </p>
      ) : null}
      {preferencesError ? (
        <p role="alert" className="text-caption text-danger">
          {preferencesError}
        </p>
      ) : null}
      {saved ? (
        <p role="status" className="text-caption text-success">
          {t.saved}
        </p>
      ) : null}

      <Button
        type="submit"
        className="min-h-11 w-full sm:w-auto"
        disabled={isPending}
        loading={isPending}
      >
        {isPending ? t.saving : (submitLabel ?? t.submit)}
      </Button>
    </form>
  );
}

function messageOf(reason: unknown, fallback: string): string {
  return reason instanceof Error && reason.message ? reason.message : fallback;
}
