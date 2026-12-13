import "dotenv/config";
import { createApp } from "./app.js";
import { loadConfig } from "./config.js";

const config = loadConfig();
const app = createApp(config);
const server = app.listen(config.port, config.host, () => {
  console.log(`Adaptive Agent Runner listening on http://${config.host}:${config.port}`);
});

function shutdown() {
  server.close((error) => {
    if (error) {
      console.error("Failed to close server cleanly:", error);
      process.exitCode = 1;
    }
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
