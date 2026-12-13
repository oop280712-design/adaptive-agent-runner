import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { JobRunner } from "../src/agent/job-runner.js";

test("runs a task through planning, creation, and verification", async (t) => {
  const workspaceRoot = await fs.mkdtemp(path.join(os.tmpdir(), "adaptive-job-"));
  t.after(() => fs.rm(workspaceRoot, { recursive: true, force: true }));
  const runner = new JobRunner({ workspaceRoot, maxTasks: 5, aiApiKey: "" });
  const submitted = runner.enqueue({ prompt: "make a small PWA", appType: "pwa" });

  let task = runner.get(submitted.id);
  for (let attempt = 0; attempt < 50 && task.status !== "succeeded" && task.status !== "failed"; attempt += 1) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    task = runner.get(submitted.id);
  }

  assert.equal(task.status, "succeeded", task.error);
  assert.equal(task.phase, "completed");
  assert.ok(task.files.includes("manifest.webmanifest"));
  assert.equal(task.result.checks.length, task.files.length);
  assert.equal(task.result.notice.includes("AI_API_KEY"), true);
  assert.equal(await fs.readFile(path.join(workspaceRoot, "index.html"), "utf8").then((value) => value.includes("<h1>Adaptive App</h1>")), true);
});
