import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";

export const SAFE_COMMANDS = Object.freeze({
  "npm-test": { label: "npm test", executable: "npm", args: ["test"] },
  "npm-build": { label: "npm run build", executable: "npm", args: ["run", "build"] },
  "npm-lint": { label: "npm run lint", executable: "npm", args: ["run", "lint"] },
  "npm-check": { label: "npm run check", executable: "npm", args: ["run", "check"] }
});

export async function runApprovedCommand(root, commandId) {
  const command = SAFE_COMMANDS[commandId];
  if (!command) throw new Error("Unsupported command.");
  const packagePath = path.join(root, "package.json");
  try {
    await fs.access(packagePath);
  } catch {
    throw new Error("No package.json exists in the configured workspace.");
  }

  return new Promise((resolve, reject) => {
    const child = spawn(command.executable, command.args, {
      cwd: root,
      shell: false,
      windowsHide: true,
      timeout: 60_000,
      env: { ...process.env, CI: "1" },
      stdio: ["ignore", "pipe", "pipe"]
    });
    let stdout = "";
    let stderr = "";
    const maxOutput = 20_000;
    child.stdout.setEncoding("utf8").on("data", (chunk) => {
      stdout = (stdout + chunk).slice(-maxOutput);
    });
    child.stderr.setEncoding("utf8").on("data", (chunk) => {
      stderr = (stderr + chunk).slice(-maxOutput);
    });
    child.on("error", reject);
    child.on("close", (code, signal) => {
      resolve({
        command: command.label,
        exitCode: code,
        signal,
        stdout,
        stderr,
        ok: code === 0
      });
    });
  });
}
