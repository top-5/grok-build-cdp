#!/usr/bin/env node
// code-connectivity: read-only Remote SSH checks for Code-family editors.
// Node >= 22, no dependencies. Windows and Linux.
//
//   node code-connectivity.mjs roots
//   node code-connectivity.mjs logs [--app vscode|cursor|codium|insiders]
//   node code-connectivity.mjs ssh --host alias
//   node code-connectivity.mjs drill

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";

const argv = process.argv.slice(2);
const VALUE = new Set(["--app", "--host"]);
const positional = argv.filter((a, i) => !a.startsWith("--") && !VALUE.has(argv[i - 1]));
const cmd = positional[0] ?? "roots";
const opt = (n, d) => { const i = argv.indexOf(n); return i >= 0 ? argv[i + 1] : d; };

const home = os.homedir();
const SERVERS = [
  { app: "vscode", dir: path.join(home, ".vscode-server") },
  { app: "insiders", dir: path.join(home, ".vscode-server-insiders") },
  { app: "cursor", dir: path.join(home, ".cursor-server") },
  { app: "codium", dir: path.join(home, ".vscodium-server") },
];

function existingServers() {
  const app = opt("--app");
  return SERVERS.filter((s) => (!app || s.app === app) && fs.existsSync(s.dir));
}

function latestLogs(serverDir) {
  const logs = path.join(serverDir, "data", "logs");
  if (!fs.existsSync(logs)) return [];
  return fs.readdirSync(logs)
    .map((name) => path.join(logs, name))
    .filter((p) => fs.statSync(p).isDirectory())
    .sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs)
    .slice(0, 3)
    .map((dir) => {
      const remote = path.join(dir, "remoteagent.log");
      const text = fs.existsSync(remote) ? fs.readFileSync(remote, "utf8") : "";
      const lines = text.split(/\r?\n/);
      const pick = (re) => lines.filter((l) => re.test(l)).slice(-3);
      return {
        dir,
        remoteagent: fs.existsSync(remote) ? remote : null,
        management: pick(/ManagementConnection/),
        extensionHost: pick(/ExtensionHostConnection/),
        errors: pick(/\[error\]|Extension Host Process exited|ECONNREFUSED|ENOTFOUND/),
      };
    });
}

function sshConfig(host) {
  const r = spawnSync("ssh", ["-G", host], { encoding: "utf8", timeout: 8000 });
  if (r.status !== 0) throw new Error((r.stderr || r.stdout || "ssh -G failed").trim());
  const want = new Set(["hostname", "user", "port", "proxyjump"]);
  const out = {};
  for (const line of r.stdout.split(/\r?\n/)) {
    const i = line.indexOf(" ");
    if (i < 0) continue;
    const k = line.slice(0, i);
    if (want.has(k)) out[k] = line.slice(i + 1);
  }
  return out;
}

let ok = false;
try {
  if (cmd === "roots") {
    console.log(JSON.stringify({
      servers: existingServers().map((s) => ({
        ...s,
        logs: fs.existsSync(path.join(s.dir, "data", "logs")),
      })),
    }, null, 2));
  } else if (cmd === "logs") {
    const servers = existingServers();
    if (!servers.length) throw new Error("no Code-family remote server directory found");
    console.log(JSON.stringify({
      servers: servers.map((s) => ({ app: s.app, dir: s.dir, sessions: latestLogs(s.dir) })),
    }, null, 2));
  } else if (cmd === "ssh") {
    const host = opt("--host");
    if (!host) throw new Error("usage: ssh --host alias");
    console.log(JSON.stringify({ host, resolved: sshConfig(host) }, null, 2));
  } else if (cmd === "drill") {
    const servers = existingServers();
    const ssh = spawnSync("ssh", ["-V"], { encoding: "utf8", timeout: 4000 });
    if (ssh.error && ssh.status !== 0) throw new Error("ssh is not on PATH");
    console.log(JSON.stringify({
      servers: servers.map((s) => s.dir),
      ssh: (ssh.stderr || ssh.stdout || "").trim(),
    }, null, 2));
    console.log("RESULT: PASS");
  } else {
    throw new Error(`unknown command ${cmd}; use roots | logs | ssh | drill`);
  }
  ok = true;
} catch (e) {
  console.error("ERROR " + e.message);
}
process.exit(ok ? 0 : 1);
