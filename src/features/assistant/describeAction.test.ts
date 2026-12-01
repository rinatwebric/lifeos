import { describe, expect, it } from "vitest";

import type { ProposalAction } from "@/lib/aiProposals";
import { en } from "@/lib/i18n/dictionaries/en";
import { ru } from "@/lib/i18n/dictionaries/ru";

import { describeProposalActionType } from "./describeAction";

const CASES: Array<[ProposalAction["type"], string, string]> = [
  ["create_goal", "Create goal", "Создать цель"],
  ["create_milestone", "Create milestone", "Создать этап"],
  ["complete_milestone", "Complete milestone", "Завершить этап"],
  ["create_task", "Create task", "Создать задачу"],
  ["reschedule_task", "Reschedule task", "Перенести задачу"],
  ["schedule_blocks", "Schedule time", "Запланировать время"],
  ["update_preferences", "Update preferences", "Обновить настройки"],
];

describe("describeProposalActionType", () => {
  it.each(CASES)("localizes %s", (type, english, russian) => {
    expect(describeProposalActionType(type, en.assistant)).toBe(english);
    expect(describeProposalActionType(type, ru.assistant)).toBe(russian);
  });

  it("never leaks the raw snake_case type into Russian", () => {
    for (const [type] of CASES) {
      expect(describeProposalActionType(type, ru.assistant)).not.toMatch(/[a-z]+_[a-z]+/);
    }
  });
});
