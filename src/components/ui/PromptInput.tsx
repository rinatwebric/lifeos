import { useEffect, useId, useRef, useState, type FormHTMLAttributes, type ReactNode } from "react";
import { ArrowUp, Square } from "lucide-react";

import { cn } from "@/lib/cn";

export type PromptInputStatus = "ready" | "streaming";

export interface PromptInputProps
  extends Omit<FormHTMLAttributes<HTMLFormElement>, "onSubmit" | "children"> {
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  onSubmit?: (value: string) => void;
  onStop?: () => void;
  status?: PromptInputStatus;
  placeholder?: string;
  label?: string;
  disabled?: boolean;
  /** Blocks sending without blocking the field, e.g. for an overlong draft. */
  submitDisabled?: boolean;
  maxRows?: number;
  describedBy?: string;
  actions?: ReactNode;
  submitLabel?: string;
  stopLabel?: string;
}

const LINE_HEIGHT_FALLBACK = 20;

/**
 * Chat composer: a single bordered surface that grows with the text.
 * Enter sends, Shift+Enter inserts a line break, and the trailing action
 * turns into Stop while the answer is streaming.
 */
export function PromptInput({
  value,
  defaultValue = "",
  onValueChange,
  onSubmit,
  onStop,
  status = "ready",
  placeholder = "Ask anything…",
  label = "Message",
  disabled = false,
  submitDisabled = false,
  maxRows = 8,
  describedBy,
  actions,
  submitLabel = "Send message",
  stopLabel = "Stop generating",
  className,
  ...formProps
}: PromptInputProps) {
  const fieldId = useId();
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const [uncontrolled, setUncontrolled] = useState(defaultValue);

  const text = value ?? uncontrolled;
  const streaming = status === "streaming";
  const canSend = text.trim().length > 0 && !disabled && !submitDisabled;

  const setText = (next: string): void => {
    if (value === undefined) setUncontrolled(next);
    onValueChange?.(next);
  };

  useEffect(() => {
    const field = fieldRef.current;
    if (!field) return;

    field.style.height = "auto";

    const styles = window.getComputedStyle(field);
    const lineHeight = Number.parseFloat(styles.lineHeight) || LINE_HEIGHT_FALLBACK;
    const padding = Number.parseFloat(styles.paddingTop) + Number.parseFloat(styles.paddingBottom);
    const max = lineHeight * maxRows + padding;

    field.style.height = `${Math.min(field.scrollHeight, max)}px`;
    field.style.overflowY = field.scrollHeight > max ? "auto" : "hidden";
  }, [text, maxRows]);

  const submit = (): void => {
    if (!canSend) return;
    onSubmit?.(text.trim());
    if (value === undefined) setUncontrolled("");
  };

  return (
    <form
      data-slot="prompt-input"
      data-status={status}
      className={cn(
        "rounded-card border border-line bg-surface transition-[border-color,box-shadow] duration-fast ease-standard",
        "focus-within:border-control",
        className,
      )}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
      {...formProps}
    >
      <label className="sr-only" htmlFor={fieldId}>
        {label}
      </label>
      <textarea
        ref={fieldRef}
        id={fieldId}
        data-slot="prompt-input-field"
        rows={1}
        disabled={disabled}
        placeholder={placeholder}
        value={text}
        aria-describedby={describedBy}
        className="block w-full resize-none bg-transparent px-4 pt-3.5 pb-1 text-ui leading-relaxed text-content outline-none placeholder:text-muted disabled:opacity-60 sm:px-5"
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => {
          // Enter sends; Shift+Enter starts a new line. During IME
          // composition Enter belongs to the IME, never to the form.
          if (event.key !== "Enter" || event.shiftKey) return;
          if (event.nativeEvent.isComposing) return;

          event.preventDefault();
          submit();
        }}
      />

      <div
        data-slot="prompt-input-toolbar"
        className="flex min-h-11 items-center gap-2 px-2.5 pb-2 sm:px-3"
      >
        {actions}

        {streaming ? (
          <button
            type="button"
            data-slot="prompt-input-stop"
            aria-label={stopLabel}
            className="ml-auto inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-pill bg-content text-canvas transition-opacity duration-fast ease-standard hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 motion-reduce:transition-none"
            onClick={onStop}
          >
            <Square aria-hidden="true" size={12} fill="currentColor" />
          </button>
        ) : (
          <button
            type="submit"
            data-slot="prompt-input-submit"
            aria-label={submitLabel}
            disabled={!canSend}
            className="ml-auto inline-flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-pill bg-content text-canvas transition-opacity duration-fast ease-standard hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
          >
            <ArrowUp aria-hidden="true" size={16} />
          </button>
        )}
      </div>
    </form>
  );
}
