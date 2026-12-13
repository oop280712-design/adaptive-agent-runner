import fs from "node:fs/promises";
import path from "node:path";

const MAX_FILE_BYTES = 256 * 1024;
const MAX_FILES_PER_TASK = 20;

export function resolveWorkspacePath(root, relativePath) {
  if (typeof relativePath !== "string" || relativePath.trim() === "") {
    throw new Error("File path must be a non-empty relative path.");
  }
  if (relativePath.includes("\0") || path.isAbsolute(relativePath)) {
    throw new Error("Absolute paths and null bytes are not allowed.");
  }

  const normalized = relativePath.replaceAll("\\", "/");
  const segments = normalized.split("/");
  if (segments.some((segment) => segment === ".." || segment === "." || segment === "")) {
    throw new Error("File path contains an invalid path segment.");
  }

  const destination = path.resolve(root, ...segments);
  if (!destination.startsWith(`${path.resolve(root)}${path.sep}`)) {
    throw new Error("File path escapes the configured workspace.");
  }
  return destination;
}

async function ensureSafeParent(root, destination) {
  await fs.mkdir(root, { recursive: true });
  const realRoot = await fs.realpath(root);
  const parent = path.dirname(destination);
  await fs.mkdir(parent, { recursive: true });
  const realParent = await fs.realpath(parent);
  if (realParent !== realRoot && !realParent.startsWith(`${realRoot}${path.sep}`)) {
    throw new Error("File path resolves outside the configured workspace.");
  }
  return realRoot;
}

export async function writeWorkspaceFiles(root, files) {
  if (!Array.isArray(files) || files.length === 0 || files.length > MAX_FILES_PER_TASK) {
    throw new Error(`A task must contain between 1 and ${MAX_FILES_PER_TASK} files.`);
  }

  const seen = new Set();
  const prepared = files.map(({ path: relativePath, content }) => {
    const destination = resolveWorkspacePath(root, relativePath);
    if (seen.has(destination)) throw new Error(`Duplicate file path: ${relativePath}`);
    seen.add(destination);
    if (typeof content !== "string" || Buffer.byteLength(content, "utf8") > MAX_FILE_BYTES) {
      throw new Error(`File content must be text no larger than ${MAX_FILE_BYTES} bytes.`);
    }
    return { relativePath, destination, content };
  });

  for (const file of prepared) {
    const realRoot = await ensureSafeParent(root, file.destination);
    try {
      const info = await fs.lstat(file.destination);
      if (info.isSymbolicLink() || !info.isFile()) {
        throw new Error(`Refusing to overwrite a non-regular file: ${file.relativePath}`);
      }
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
    const realParent = await fs.realpath(path.dirname(file.destination));
    if (realParent !== realRoot && !realParent.startsWith(`${realRoot}${path.sep}`)) {
      throw new Error("File path resolves outside the configured workspace.");
    }
  }

  for (const file of prepared) {
    await fs.writeFile(file.destination, file.content, { encoding: "utf8", flag: "w", mode: 0o600 });
  }
  return prepared.map(({ relativePath }) => relativePath);
}

export async function inspectWorkspace(root) {
  await fs.mkdir(root, { recursive: true });
  const files = [];
  const ignoredDirectories = new Set([".git", "node_modules", ".next", "dist", "build"]);
  async function visit(directory, prefix = "", depth = 0) {
    if (depth > 3 || files.length >= 1000) return;
    const entries = await fs.readdir(directory, { withFileTypes: true });
    for (const entry of entries) {
      if (files.length >= 1000) break;
      const relativePath = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isFile()) files.push(relativePath);
      if (entry.isDirectory() && !ignoredDirectories.has(entry.name)) {
        files.push(`${relativePath}/`);
        await visit(path.join(directory, entry.name), relativePath, depth + 1);
      }
    }
  }
  await visit(root);
  return files;
}

export async function verifyWorkspaceFiles(root, relativePaths) {
  const checks = [];
  for (const relativePath of relativePaths) {
    const filePath = resolveWorkspacePath(root, relativePath);
    const info = await fs.lstat(filePath);
    if (info.isSymbolicLink() || !info.isFile()) {
      throw new Error(`Verification failed: ${relativePath} is not a regular file.`);
    }
    const content = await fs.readFile(filePath, "utf8");
    if (relativePath.endsWith(".json") || relativePath.endsWith(".webmanifest")) {
      JSON.parse(content);
    }
    checks.push({ path: relativePath, bytes: info.size, status: "ok" });
  }
  return checks;
}

export const workspaceLimits = Object.freeze({
  maxFileBytes: MAX_FILE_BYTES,
  maxFilesPerTask: MAX_FILES_PER_TASK
});
