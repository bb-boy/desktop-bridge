# Desktop Bridge npm CLI

Independent npm distribution for the Desktop Bridge **local device client**. It does not publish the upstream Desktop Commander package or cloud relay.

Version 0.2.11 compresses display-only desktop screenshots locally using WebP quality 85 and a default 1920-pixel long edge, preserving original PNG on explicit request. See the repository screenshot preview documentation.

Version 0.2.10 recovers from an unreadable task journal, isolates Cua Driver startup failures from file and terminal tools, and records rejected WebSocket upgrade status codes. The npm installer includes the Windows terminal encoding fix.

The CLI supports opt-in, checksum-pinned Cua Driver 0.38.0 installation and validation on Windows, macOS and Linux. The driver is not silently installed by regular setup or update.

Version 0.2.9 also sends large Agent results as serialized 16 KiB WebSocket fragments so ping/pong control frames can pass between fragments. Result recovery keeps the existing execution journal and never re-executes a saved command. The separate Windows/macOS screenshot viewer and protected image endpoint are relay-side code in `bridge/`; this npm package contains only the local client.

Requires Node.js 24 and npm. Native installers for computers without Node remain available at <https://mcp.ilovestudy.de/start.html>. The public 新手指引 page keeps the native-installer and npm routes side by side; users only need one local client. The current native installers set up Desktop Commander without opting in to Cua Driver; use `setup --with-cua` on a new npm installation, or `update --with-cua` on an existing paired installation.

```sh
npm install -g @justlovepl/desktop-bridge
desktop-bridge setup               # default: background, login startup enabled
desktop-bridge setup --with-cua    # alternative first-time setup: also enable Cua Driver
desktop-bridge setup --mode manual # explicitly choose foreground/manual operation
desktop-bridge status
desktop-bridge start
desktop-bridge stop
desktop-bridge restart
desktop-bridge pair                # explicitly request browser approval
desktop-bridge mode manual
desktop-bridge mode background
desktop-bridge repair              # repairs AND re-pairs in the browser
desktop-bridge uninstall           # preserves credentials/results unless --purge
```

**macOS / zsh PATH troubleshooting:** If global installation succeeds but `desktop-bridge` is not found, try `export PATH="$(npm prefix -g)/bin:$PATH"`, `rehash`, and `desktop-bridge --version`. If that works, persist it with `echo 'export PATH="$(npm prefix -g)/bin:$PATH"' >> ~/.zshrc` and `source ~/.zshrc`. Otherwise inspect `npm prefix -g`, `npm root -g`, and `ls -l "$(npm prefix -g)/bin/desktop-bridge"` to check the executable symlink.

**Installing the npm CLI does not start a service.** Run `desktop-bridge setup` to install/pair the client and select background operation by default. Use `--mode manual` for foreground operation; `--no-start` also selects manual mode. The native installers still ask the user to select a mode explicitly.

On Windows, background mode registers a Task Scheduler task for the current user with limited privileges, starts it independently of the terminal/SSH session, and starts it again on user login. The task has no runtime time limit, allows battery operation, and restarts on failures. This mode requires that user to be logged into Windows; running before login is the separate administrator service option. `stop` leaves the task registered but stops the client; `start` resumes it; `mode manual` and `uninstall` remove it. An update migrates the old login shortcut to the managed task while preserving pairing and the saved mode.

`--administrator` requires explicit OS authorization and respects the existing protected service restrictions. `--root <directory>` selects a dedicated custom data directory. **There is no install/start action in npm postinstall**.

`desktop-bridge uninstall --purge` permanently deletes local credentials and result journals. Uninstalling locally does not revoke the server token; use device management at <https://mcp.ilovestudy.de/start.html> to revoke device authorization. Existing administrator service installations require the protected service's own approved uninstall flow.

Update the npm CLI and then apply the local client release:

```sh
desktop-bridge update
# First-time Cua Driver opt-in: updates npm CLI, Agent and verified Cua Driver in one operation
desktop-bridge update --with-cua
```

The first Cua opt-in downloads the upstream Cua Driver 0.38.0 installer for Windows/macOS/Linux from its versioned GitHub release, verifies its embedded SHA-256, runs the official installer with a pinned release version, verifies the resulting binary and MCP tool catalog, then writes `cuaDriver` into the Agent config. Future updates automatically preserve and validate Cua when already enabled. No Desktop Bridge device tokens are sent to the Cua installer. Before installing, ensure you trust the Cua desktop-control capabilities; macOS may still require local Screen Recording and Accessibility approvals. Installation is deliberately **opt-in**; regular upgrades keep Cua disabled if it was not enabled before.

`npm update` alone does not replace an already running agent. `desktop-bridge update` upgrades the CLI and Agent while explicitly passing the existing saved mode, with credential, mode, and task journal protection. It refuses to install a CLI older than the current version. `repair` also preserves the saved mode, but deliberately requires browser re-pairing approval. A revoked device always requires explicit new pairing.

## Packaging / tests

The npm package lives in `npm-installer/`, distinct from the root upstream `package.json` and `bridge/client/package.json`. Packing stages files from an explicit allowlist in `bridge/client/` and `bridge/agent/`; no cloud server, installed user data or secret credentials enter the package.

```sh
cd npm-installer
npm test
npm pack --dry-run
```

Review the resulting npm tarball and run real setup/stop/re-pair/update/uninstall tests on Windows, macOS and Linux before first publication. **Never run npm publish from the repository root or bridge/client directory.**
