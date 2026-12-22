process.env.NODE_ENV = "production";
await import("../dist/jobs/worker.js");
