// Next also uses Watchpack for routes and config outside the bundler.
// Set polling before the CLI loads it, and respect explicit bundler flags.
if (process.platform === "linux") {
  process.env.WATCHPACK_POLLING ??= "1200";
  const bundlers = ["--webpack", "--turbo", "--turbopack"];
  if (!process.argv.slice(2).some((arg) => bundlers.includes(arg))) {
    process.argv.push("--webpack");
  }
}

process.argv.splice(2, 0, "dev");
await import("next/dist/bin/next");
