import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createStarter, detectAppType, validateGeneratedResult } from "../src/agent/adaptive-builder.js";

test("detects an explicitly selected app type", async () => {
  assert.deepEqual(await detectAppType("/not-used", "game"), { type: "game", reason: "selected" });
});

test("detects app type from existing workspace markers", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "adaptive-detect-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  await fs.mkdir(path.join(root, "web", "client"), { recursive: true });
  await fs.writeFile(path.join(root, "web", "client", "manifest.webmanifest"), "{}");
  assert.equal((await detectAppType(root, "auto")).type, "pwa");
});

test("creates different starter files for supported app types", () => {
  assert.ok(createStarter("pwa", "make app").files.some((file) => file.path === "manifest.webmanifest"));
  assert.ok(createStarter("script", "make script").files.some((file) => file.path === "src/main.js"));
  assert.ok(createStarter("game", "make game").files.some((file) => file.path === "project.godot"));
  assert.ok(createStarter("tool", "make tool").files.some((file) => file.path === "README.md"));
});

test("rejects malformed agent output", () => {
  assert.throws(() => validateGeneratedResult({ summary: "x", plan: [], files: [] }), /invalid plan/);
});
