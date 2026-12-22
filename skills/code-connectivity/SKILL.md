---
name: code-connectivity
description: Check Code-family Remote SSH connectivity. Resolves the SSH alias, then reads the remote server logs for VS Code, Cursor, or VSCodium. Use when a remote window fails to connect or a reconnect needs confirming. Read-only.
---

# Code Remote SSH connectivity

VS Code, Cursor / Grok Build, and VSCodium all install a remote server over SSH and write the same kind of `remoteagent.log`. This skill checks transport and those logs. It does not restart the server.

```
scripts/code-connectivity.mjs roots
scripts/code-connectivity.mjs logs [--app vscode|cursor|codium|insiders]
scripts/code-connectivity.mjs ssh --host alias
scripts/code-connectivity.mjs drill
```

Node >= 22, no dependencies. Run `logs` on the **remote** host. Run `ssh` on the client.

## Server directories

| App | Remote server |
|---|---|
| VS Code | `~/.vscode-server` |
| Insiders | `~/.vscode-server-insiders` |
| Cursor / Grok Build | `~/.cursor-server` |
| VSCodium | `~/.vscodium-server` |

Logs: `<server>/data/logs/<session>/remoteagent.log`. Also `<server>/.cli.*.log` when present.

## Check

1. On the client, `ssh --host <alias>` prints `ssh -G` hostname, user, port, and jump. That is the path the client will use.
2. With a timeout, `ssh -o BatchMode=yes -o ConnectTimeout=4 <user>@<host> hostname` proves login. `ssh -W 127.0.0.1:22 <user>@<host>` should return the remote SSH banner.
3. On the remote, `logs` shows the newest sessions. A live editor connection has a new `ManagementConnection` and `ExtensionHostConnection`. A later disconnect or `Extension Host Process exited` is the failure.
4. If transport is intermittent, check free disk on the remote server and temp filesystems, then the SSH daemon log. Keep the window small. Strip tokens from any excerpt.
5. Report the resolved address, whether login worked, and the newest matching log lines. If the server has no matching evidence, ask for the client **Output → Remote - SSH** error.

Reconnect, kill the remote server, or change network state only when the task asks for that.

## Drill

```bash
node <skill>/scripts/code-connectivity.mjs drill
```

The drill lists any local remote-server directories and confirms `ssh` is on PATH. It does not open a remote session.
