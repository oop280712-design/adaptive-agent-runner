import { randomUUID } from "node:crypto";
import { createStarter, detectAppType, validateGeneratedResult } from "./adaptive-builder.js";
import { requestPlan } from "./llm.js";
import { inspectWorkspace, verifyWorkspaceFiles, writeWorkspaceFiles } from "./workspace.js";

const MAX_PROMPT_LENGTH = 10_000;

export class JobRunner {
  #config;
  #jobs = new Map();
  #queue = [];
  #processing = false;

  constructor(config) {
    this.#config = config;
  }

  enqueue({ prompt, appType = "auto" }) {
    if (typeof prompt !== "string" || prompt.trim().length === 0 || prompt.length > MAX_PROMPT_LENGTH) {
      throw new Error(`prompt must contain 1-${MAX_PROMPT_LENGTH} characters.`);
    }
    if (this.#jobs.size >= this.#config.maxTasks) {
      for (const [id, job] of this.#jobs) {
        if (job.status === "succeeded" || job.status === "failed") this.#jobs.delete(id);
        if (this.#jobs.size < this.#config.maxTasks) break;
      }
    }
    if (this.#jobs.size >= this.#config.maxTasks) throw new Error("Task queue is full.");

    const job = {
      id: randomUUID(),
      prompt: prompt.trim(),
      requestedAppType: appType,
      status: "queued",
      phase: "queued",
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      plan: [],
      files: [],
      result: null,
      error: null
    };
    this.#jobs.set(job.id, job);
    this.#queue.push(job.id);
    this.#processQueue();
    return this.#publicJob(job);
  }

  get(id) {
    const job = this.#jobs.get(id);
    return job ? this.#publicJob(job) : null;
  }

  list() {
    return [...this.#jobs.values()].reverse().map((job) => this.#publicJob(job));
  }

  #publicJob(job) {
    const { prompt: _prompt, ...publicJob } = job;
    return structuredClone(publicJob);
  }

  async #processQueue() {
    if (this.#processing) return;
    this.#processing = true;
    try {
      while (this.#queue.length > 0) {
        const job = this.#jobs.get(this.#queue.shift());
        if (!job) continue;
        try {
          await this.#run(job);
        } catch (error) {
          job.status = "failed";
          job.phase = "failed";
          job.error = error.message;
          job.updatedAt = new Date().toISOString();
        }
      }
    } finally {
      this.#processing = false;
    }
  }

  async #run(job) {
    const update = (phase) => {
      job.phase = phase;
      job.status = "running";
      job.updatedAt = new Date().toISOString();
    };

    update("planning");
    const detected = await detectAppType(this.#config.workspaceRoot, job.requestedAppType);
    const existing = await inspectWorkspace(this.#config.workspaceRoot);
    let result;
    let usedFallback = false;
    if (this.#config.aiApiKey) {
      result = await requestPlan({
        config: this.#config,
        prompt: job.prompt,
        appType: detected.type,
        workspaceFiles: existing
      });
    } else {
      result = createStarter(detected.type, job.prompt);
      usedFallback = true;
    }

    result = validateGeneratedResult(result);
    job.plan = result.plan;
    job.appType = detected.type;
    job.appTypeReason = detected.reason;
    job.summary = result.summary;

    update("creating/editing");
    job.files = await writeWorkspaceFiles(this.#config.workspaceRoot, result.files);

    update("verifying");
    const checks = await verifyWorkspaceFiles(this.#config.workspaceRoot, job.files);
    job.result = {
      summary: result.summary,
      checks,
      ...(usedFallback ? { notice: "AI_API_KEY is not configured; generated a starter scaffold without an AI provider." } : {})
    };
    job.status = "succeeded";
    job.phase = "completed";
    job.updatedAt = new Date().toISOString();
  }
}
