import { inspectWorkspace } from "./workspace.js";

export const APP_TYPES = Object.freeze(["auto", "pwa", "script", "game", "tool"]);

const MARKERS = [
  { type: "pwa", match: (files) => files.some((file) => file.endsWith("manifest.webmanifest") || file.endsWith("service-worker.js")) },
  { type: "game", match: (files) => files.some((file) => file.endsWith(".godot") || file.endsWith(".rbxlx") || file.endsWith(".unity")) },
  { type: "script", match: (files) => files.some((file) => ["pyproject.toml", "requirements.txt", "scripts", "Cargo.toml"].some((marker) => file === marker || file.endsWith(`/${marker}`))) },
  { type: "tool", match: (files) => files.some((file) => ["package.json", "go.mod", "Cargo.toml"].some((marker) => file === marker || file.endsWith(`/${marker}`))) }
];

export async function detectAppType(root, requestedType = "auto") {
  if (!APP_TYPES.includes(requestedType)) throw new Error(`Unsupported app type: ${requestedType}`);
  if (requestedType !== "auto") return { type: requestedType, reason: "selected" };
  const files = await inspectWorkspace(root);
  for (const marker of MARKERS) {
    if (marker.match(files)) return { type: marker.type, reason: "detected from workspace markers" };
  }
  return { type: "tool", reason: "no app marker found; using the general tool scaffold" };
}

export function createStarter(type, prompt) {
  const request = prompt.replaceAll("\n", " ").slice(0, 300);
  const requestNote = `<!-- Requested task: ${request.replaceAll("--", "- -")} -->`;

  if (type === "pwa") {
    return {
      summary: "Created a responsive Progressive Web App starter with an install manifest and offline shell.",
      plan: ["Create an accessible web app shell", "Add PWA manifest and service worker", "Validate generated JSON and file paths"],
      files: [
        {
          path: "index.html",
          content: `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#111827">
    <link rel="manifest" href="/manifest.webmanifest">
    <title>Adaptive App</title>
  </head>
  <body>
    <main>
      <h1>Adaptive App</h1>
      <p>Your app workspace is ready. Describe a task in the runner to customize it.</p>
    </main>
    <script>if ("serviceWorker" in navigator) navigator.serviceWorker.register("/service-worker.js");</script>
  </body>
</html>
${requestNote}
`
        },
        { path: "manifest.webmanifest", content: `${JSON.stringify({ name: "Adaptive App", short_name: "Adaptive", start_url: "/", display: "standalone", background_color: "#ffffff", theme_color: "#111827" }, null, 2)}\n` },
        { path: "service-worker.js", content: `const CACHE_NAME = "adaptive-app-v1";\nself.addEventListener("install", (event) => event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(["/"]))));\nself.addEventListener("fetch", (event) => event.respondWith(caches.match(event.request).then((cached) => cached || fetch(event.request))));\n` }
      ]
    };
  }

  if (type === "script") {
    return {
      summary: "Created a small script project scaffold with an executable entry point.",
      plan: ["Add a JavaScript script entry point", "Document how to run it", "Validate generated files"],
      files: [
        { path: "src/main.js", content: `#!/usr/bin/env node\n\nexport function main() {\n  console.log("Script workspace ready.");\n}\n\nif (process.argv[1] && import.meta.url === new URL(\`file://\${process.argv[1]}\`).href) main();\n` },
        { path: "README.md", content: `# Script workspace\n\nRun with \`node src/main.js\`.\n\nRequested task: ${request}\n` }
      ]
    };
  }

  if (type === "game") {
    return {
      summary: "Created a Godot starter project with a simple main scene script.",
      plan: ["Create a Godot project configuration", "Add a minimal main scene script", "Validate generated files"],
      files: [
        { path: "project.godot", content: `config_version=5\n\n[application]\nconfig/name="Adaptive Game"\nrun/main_scene="res://src/main.tscn"\n\n[rendering]\nrenderer/rendering_method="gl_compatibility"\n` },
        { path: "src/main.tscn", content: `[gd_scene load_steps=2 format=3]\n\n[ext_resource type="Script" path="res://src/main.gd" id="1_main"]\n\n[node name="Main" type="Node2D"]\nscript = ExtResource("1_main")\n` },
        { path: "src/main.gd", content: `extends Node2D\n\nfunc _ready() -> void:\n    print("Game workspace ready.")\n` },
        { path: "README.md", content: `# Game workspace\n\nOpen \`project.godot\` with Godot 4.\n\nRequested task: ${request}\n` }
      ]
    };
  }

  return {
    summary: "Created a general-purpose JavaScript tool scaffold.",
    plan: ["Add a reusable JavaScript entry point", "Document how to run the tool", "Validate generated files"],
    files: [
      { path: "src/main.js", content: `export function main() {\n  console.log("Tool workspace ready.");\n}\n\nmain();\n` },
      { path: "README.md", content: `# Tool workspace\n\nRun with \`node src/main.js\`.\n\nRequested task: ${request}\n` }
    ]
  };
}

export function validateGeneratedResult(result) {
  if (!result || typeof result.summary !== "string" || !Array.isArray(result.plan) || !Array.isArray(result.files)) {
    throw new Error("The agent returned an invalid plan or file list.");
  }
  if (result.plan.length < 1 || result.plan.length > 10 || result.plan.some((step) => typeof step !== "string")) {
    throw new Error("The agent returned an invalid plan.");
  }
  for (const file of result.files) {
    if (!file || typeof file.path !== "string" || typeof file.content !== "string") {
      throw new Error("The agent returned an invalid file operation.");
    }
  }
  return result;
}
