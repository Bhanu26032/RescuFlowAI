// Preserve the historical CLI while using the same budgeted end-to-end smoke suite.
process.argv.splice(2, 0, "smoke");
await import("./benchmark.mjs");
