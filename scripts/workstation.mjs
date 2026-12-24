// Use the same environment and startup commands as compose.workstation.yaml.
import { createServer } from "node:net";

const service = process.argv[2];
const port = Number(process.env.RESCUE_WORKSTATION_PORT ?? "3215");
if (!["web", "worker", "seed"].includes(service) || !Number.isInteger(port) || port < 1024 || port > 65535) {
  console.error("Use workstation:web, workstation:worker, or workstation:seed with a valid local port.");
  process.exit(1);
}
process.env.RF_RUNTIME = "workstation";
delete process.env.RF_WORKSTATION_DOCKER;
process.env.PORT = String(port);
process.env.APP_BASE_URL = `http://127.0.0.1:${port}`;
if (service === "web") {
  try {
    process.loadEnvFile(".env.workstation-cohorts");
  } catch (error) {
    if (error?.code !== "ENOENT") throw error;
  }
  const listener = createServer();
  try {
    await new Promise((resolve, reject) => {
      listener.once("error", reject);
      listener.listen(port, "127.0.0.1", () => listener.close(resolve));
    });
  } catch (error) {
    if (error?.code !== "EADDRINUSE") throw error;
    console.error(`Port ${port} is occupied. Stop the other workstation web service before switching.`);
    process.exit(1);
  }
  await import("./start-web.mjs");
}
else if (service === "worker") await import("./start-worker.mjs");
else await import("./seed-workstation.mjs");
