import "dotenv/config";
import { pathToFileURL } from "node:url";
import { createApp } from "./app.js";
import { loadConfig, parsePort } from "./config.js";

export { createApp, parsePort };

export function startServer(port = loadConfig().port) {
  const app = createApp();

  return app.listen(port, () => {
    console.log(`Jira Project Assistant backend listening on port ${port}`);
  });
}

const entryUrl = process.argv[1]
  ? pathToFileURL(process.argv[1]).href
  : undefined;

if (import.meta.url === entryUrl) {
  startServer();
}
