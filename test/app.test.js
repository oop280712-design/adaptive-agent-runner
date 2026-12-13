import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { createApp } from "../src/app.js";

test("protects the task API and requires explicit command confirmation", async (t) => {
  const token = "test-token-with-at-least-32-characters";
  const runner = {
    list: () => [],
    get: () => null,
    enqueue: ({ prompt, appType }) => ({ id: "task-1", prompt, appType })
  };
  const app = createApp({
    accessToken: token,
    workspaceRoot: "/tmp/unused-workspace",
    maxTasks: 5
  }, runner);
  const server = createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  assert.equal((await fetch(`${baseUrl}/api/health`)).status, 200);
  assert.equal((await fetch(`${baseUrl}/api/tasks`)).status, 401);
  const accepted = await fetch(`${baseUrl}/api/tasks`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ prompt: "create a page", appType: "pwa" })
  });
  assert.equal(accepted.status, 202);

  const unconfirmed = await fetch(`${baseUrl}/api/commands/npm-test/run`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ confirm: false })
  });
  assert.equal(unconfirmed.status, 400);
});
