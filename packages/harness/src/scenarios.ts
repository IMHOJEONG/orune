import { commandPreviewFixtures } from "@orune/shared";
import type { HarnessScenario } from "./types";

export const scenarios: HarnessScenario[] = commandPreviewFixtures.map(
  (fixture) => ({
    id: fixture.id,
    instruction: fixture.instruction,
    context: fixture.context,
    expected: fixture.expected,
  }),
);
