import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { HarnessResult, HarnessRun } from "./types";

export function printReport(results: HarnessResult[]) {
  const passed = results.filter((result) => result.passed).length;
  const failed = results.length - passed;

  console.log("Orune Harness Report");
  console.log("====================");
  console.log(`Scenarios: ${results.length}`);
  console.log(`Passed: ${passed}`);
  console.log(`Failed: ${failed}`);
  console.log("");

  for (const result of results) {
    const mark = result.passed ? "PASS" : "FAIL";
    console.log(`${mark} ${result.scenario.id}`);
    console.log(`  instruction: ${result.scenario.instruction}`);
    console.log(`  command: ${result.preview.command}`);
    console.log(`  risk: ${result.preview.risk}`);
    console.log(`  allowed: ${result.preview.allowed}`);
    console.log(`  requiresApproval: ${result.preview.requiresApproval}`);
    console.log(`  reason: ${result.preview.reason}`);
    console.log(`  execution: ${result.execution.status}`);
    console.log(`  dryRun: ${result.execution.reason}`);
    console.log("  messages:");
    for (const message of result.messages) {
      console.log(
        `    - #${message.sequence} ${message.from} -> ${message.to}: ${message.type}`,
      );
    }
    console.log(`  pendingMessages: ${result.queue.pending.length}`);

    if (result.failures.length) {
      console.log("  failures:");
      for (const failure of result.failures) {
        console.log(`    - ${failure}`);
      }
    }

    console.log("  trace:");
    for (const trace of result.trace) {
      console.log(
        `    - #${trace.sequence} ${trace.role}: ${trace.action} - ${trace.note}`,
      );
    }
    console.log("");
  }

  if (failed > 0) {
    process.exitCode = 1;
  }
}

export async function writeRunLog(run: HarnessRun) {
  const outputDir = join(process.cwd(), "harness-runs");
  await mkdir(outputDir, { recursive: true });
  await writeFile(
    join(outputDir, "latest.json"),
    `${JSON.stringify(run, null, 2)}\n`,
    "utf8",
  );
  await writeFile(
    join(outputDir, `${run.runId}.json`),
    `${JSON.stringify(run, null, 2)}\n`,
    "utf8",
  );
}
