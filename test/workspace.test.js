import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { resolveWorkspacePath, verifyWorkspaceFiles, writeWorkspaceFiles } from "../src/agent/workspace.js";

test("rejects absolute paths and traversal", () => {
  assert.throws(() => resolveWorkspacePath("/tmp/workspace", "../secret"), /invalid path segment/);
  assert.throws(() => resolveWorkspacePath("/tmp/workspace", "/secret"), /Absolute paths/);
});

test("writes files inside workspace and verifies JSON", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "adaptive-workspace-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const written = await writeWorkspaceFiles(root, [
    { path: "src/app.js", content: "export const ready = true;" },
    { path: "config.json", content: '{"ready":true}' }
  ]);
  assert.deepEqual(written, ["src/app.js", "config.json"]);
  const checks = await verifyWorkspaceFiles(root, written);
  assert.equal(checks.length, 2);
  await assert.rejects(writeWorkspaceFiles(root, [{ path: "broken.json", content: "{" }]).then((files) => verifyWorkspaceFiles(root, files)));
});

test("rejects symlink parents escaping the workspace", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "adaptive-link-"));
  const outside = await fs.mkdtemp(path.join(os.tmpdir(), "adaptive-outside-"));
  t.after(async () => {
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(outside, { recursive: true, force: true });
  });
  await fs.symlink(outside, path.join(root, "escape"), "dir");
  await assert.rejects(writeWorkspaceFiles(root, [{ path: "escape/file.txt", content: "no" }]), /outside/);
});
