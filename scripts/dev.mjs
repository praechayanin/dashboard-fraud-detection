import { spawn } from "node:child_process";

const isWin = process.platform === "win32";
const npmCmd = isWin ? "npm.cmd" : "npm";

function startService(name, prefixDir, colorCode) {
  const child = spawn(npmCmd, ["--prefix", prefixDir, "run", "dev"], {
    stdio: ["inherit", "pipe", "pipe"],
    shell: isWin,
  });

  const tag = `\x1b[${colorCode}m[${name}]\x1b[0m`;

  child.stdout?.on("data", (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.trim()) console.log(`${tag} ${line}`);
    }
  });

  child.stderr?.on("data", (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    for (const line of lines) {
      if (line.trim()) console.error(`${tag} ${line}`);
    }
  });

  child.on("exit", (code) => {
    if (code && code !== 0) {
      console.error(`${tag} exited with code ${code}`);
    }
  });

  return child;
}

console.log("Starting BAAC Fraud Dashboard (API :4000 + Web :3000)...");
const apiProc = startService("API", "api", "36");
const webProc = startService("WEB", "web", "32");

function shutdown() {
  apiProc.kill("SIGINT");
  webProc.kill("SIGINT");
  process.exit(0);
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
