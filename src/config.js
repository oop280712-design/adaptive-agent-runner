import path from "node:path";

function readPositiveInteger(env, name, fallback) {
  const parsed = Number.parseInt(env[name] ?? "", 10);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
}

export function loadConfig(env = process.env) {
  const token = env.ACCESS_TOKEN?.trim();
  if (!token || token.length < 32) {
    throw new Error("ACCESS_TOKEN must be set to a random secret of at least 32 characters.");
  }

  const root = path.resolve(env.WORKSPACE_ROOT || "./workspace");
  const baseUrl = (env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");

  return {
    host: env.HOST || "127.0.0.1",
    port: readPositiveInteger(env, "PORT", 3000),
    accessToken: token,
    workspaceRoot: root,
    aiApiKey: env.AI_API_KEY?.trim() || "",
    aiBaseUrl: baseUrl,
    aiModel: env.AI_MODEL || "gpt-4o-mini",
    aiTimeoutMs: readPositiveInteger(env, "AI_TIMEOUT_MS", 60_000),
    maxTasks: readPositiveInteger(env, "MAX_TASKS", 50)
  };
}
