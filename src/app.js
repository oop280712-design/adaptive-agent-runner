import { timingSafeEqual } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { SAFE_COMMANDS, runApprovedCommand } from "./agent/command-runner.js";
import { APP_TYPES } from "./agent/adaptive-builder.js";
import { JobRunner } from "./agent/job-runner.js";

const here = path.dirname(fileURLToPath(import.meta.url));

function tokenMatches(expected, supplied) {
  if (typeof supplied !== "string") return false;
  const expectedBuffer = Buffer.from(expected);
  const suppliedBuffer = Buffer.from(supplied);
  return expectedBuffer.length === suppliedBuffer.length && timingSafeEqual(expectedBuffer, suppliedBuffer);
}

export function createApp(config, runner = new JobRunner(config)) {
  const app = express();
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(express.json({ limit: "64kb" }));
  app.use(rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: "draft-8", legacyHeaders: false }));
  app.use(express.static(path.resolve(here, "../public"), { index: "index.html", etag: true }));

  app.get("/api/health", (_request, response) => response.json({ status: "ok" }));

  app.use("/api", (request, response, next) => {
    const header = request.get("authorization") || "";
    const match = /^Bearer (.+)$/i.exec(header);
    if (!match || !tokenMatches(config.accessToken, match[1])) {
      return response.status(401).json({ error: "Unauthorized" });
    }
    next();
  });

  app.get("/api/tasks", (_request, response) => response.json({ tasks: runner.list() }));

  app.post("/api/tasks", (request, response) => {
    try {
      const { prompt, appType = "auto" } = request.body ?? {};
      if (!APP_TYPES.includes(appType)) return response.status(400).json({ error: "Unsupported appType." });
      return response.status(202).json({ task: runner.enqueue({ prompt, appType }) });
    } catch (error) {
      return response.status(400).json({ error: error.message });
    }
  });

  app.get("/api/tasks/:id", (request, response) => {
    const task = runner.get(request.params.id);
    return task ? response.json({ task }) : response.status(404).json({ error: "Task not found." });
  });

  app.get("/api/commands", (_request, response) => {
    response.json({
      requiresConfirmation: true,
      commands: Object.entries(SAFE_COMMANDS).map(([id, command]) => ({ id, label: command.label }))
    });
  });

  app.post("/api/commands/:id/run", async (request, response) => {
    if (request.body?.confirm !== true) {
      return response.status(400).json({ error: "Explicit confirmation is required to run commands." });
    }
    try {
      const result = await runApprovedCommand(config.workspaceRoot, request.params.id);
      return response.status(result.ok ? 200 : 422).json({ result });
    } catch (error) {
      return response.status(400).json({ error: error.message });
    }
  });

  app.use((error, _request, response, _next) => {
    if (error instanceof SyntaxError && "body" in error) {
      return response.status(400).json({ error: "Request body must be valid JSON." });
    }
    console.error("Unhandled request error:", error);
    return response.status(500).json({ error: "Internal server error." });
  });

  return app;
}
