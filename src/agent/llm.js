import { APP_TYPES } from "./adaptive-builder.js";

export async function requestPlan({ config, prompt, appType, workspaceFiles }) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.aiTimeoutMs);
  try {
    const response = await fetch(`${config.aiBaseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.aiApiKey}`,
        "Content-Type": "application/json"
      },
      signal: controller.signal,
      body: JSON.stringify({
        model: config.aiModel,
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `You are a coding assistant. Return only JSON with shape {"summary":"...","plan":["..."],"files":[{"path":"relative/path","content":"complete UTF-8 file content"}]}. Create or edit at most 20 files, each under 256 KiB. Never request shell commands, secrets, credentials, or deletion. Keep paths relative and inside the project. App type is ${appType}. Supported app types are ${APP_TYPES.filter((type) => type !== "auto").join(", ")}.`
          },
          {
            role: "user",
            content: `Task:\n${prompt}\n\nExisting workspace entries:\n${workspaceFiles.join("\n") || "(empty)"}\n\nPlan the work, then return the complete file contents to create or edit.`
          }
        ]
      })
    });
    if (!response.ok) {
      const detail = (await response.text()).slice(0, 1000);
      throw new Error(`AI provider returned HTTP ${response.status}: ${detail}`);
    }
    const payload = await response.json();
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("AI provider returned no message content.");
    return JSON.parse(content);
  } catch (error) {
    if (error.name === "AbortError") throw new Error("AI provider request timed out.");
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}
