# Vaeon Code Plugins

Vaeon plugins are developed in [vaeonai/vaeon-code](https://github.com/vaeonai/vaeon-code). Official plugins live in the [`plugins/`](./) directory of this repository, and the `vaeon-plugins` marketplace lists and installs them from there.

> [!NOTE]
> **Status: specification.** This document describes the plugin format Vaeon is being built around. The plugin loader (`vaeon plugin ...`) is on the [roadmap](../README.md#roadmap) and is not implemented yet. Treat the commands below as the planned interface, and expect details to change before the first plugin release.

## What are Vaeon Code Plugins?

Vaeon Code plugins are extensions that enhance Vaeon with custom slash commands, specialized agents, skills, hooks, and MCP servers. A plugin is a plain folder, so it can be shared across projects and teams, versioned in git, and reviewed like any other code.

Plugins are how Vaeon grows without bloating the core: install only what you need, and the rest never touches your context window.

## Installation

To use plugins in your own projects:

1. Install Vaeon Code globally:
```bash
npm install -g vaeon-code
```

2. Navigate to your project and run Vaeon Code:
```bash
vaeon
```

3. Use the `/plugin` command to install plugins from marketplaces, or configure them in your project's `.vaeon/settings.json`.

From the shell, the same actions are available as commands:

```bash
vaeon plugin marketplace add vaeonai/vaeon-code     # add the official marketplace
vaeon plugin list                                   # show installed plugins
vaeon plugin install <name>@vaeon-plugins           # install from a marketplace
vaeon plugin install ./path/to/plugin               # install from a local folder
vaeon plugin disable <name>                         # turn off without uninstalling
vaeon plugin remove <name>                          # uninstall
```

Declarative setup in `.vaeon/settings.json` (commit it so your whole team gets the same plugins):

```json
{
  "marketplaces": {
    "vaeon-plugins": { "source": { "type": "github", "repo": "vaeonai/vaeon-code" } }
  },
  "plugins": {
    "tdd-guard@vaeon-plugins": true
  }
}
```

## Plugin Structure

Each plugin follows the standard Vaeon Code plugin structure:

```
plugin-name/
├── .vaeon-plugin/
│   └── plugin.json          # Plugin metadata and permissions
├── commands/                # Slash commands (optional)
├── agents/                  # Specialized agents (optional)
├── skills/                  # Agent Skills (optional)
├── hooks/                   # Event handlers (optional)
├── .mcp.json                # External tool configuration (optional)
└── README.md                # Plugin documentation
```

### `plugin.json`

```json
{
  "name": "tdd-guard",
  "version": "0.1.0",
  "description": "Enforces a red-green-refactor loop before edits are accepted.",
  "author": "Your Name",
  "license": "MIT",
  "vaeon": ">=0.2.0",
  "permissions": {
    "tools": ["read_file", "grep", "bash"],
    "network": false
  },
  "components": {
    "commands": "commands/",
    "agents": "agents/",
    "skills": "skills/",
    "hooks": "hooks/hooks.json",
    "mcp": ".mcp.json"
  }
}
```

| Field | Purpose |
| --- | --- |
| `name` | Unique id, lowercase with hyphens. Used as `name@marketplace`. |
| `version` | [Semver](https://semver.org). Bump it on every release so updates are detected. |
| `vaeon` | Supported Vaeon version range. Vaeon refuses to load plugins it is not compatible with. |
| `permissions` | The most this plugin may ask for. Anything outside this list is denied. |
| `components` | Where each optional part lives. Omit what you do not use. |

## Components

### Commands

Markdown files in `commands/`. The file name becomes the slash command, and the front matter configures it.

```markdown
---
description: Run the full verification pass
allowed-tools: bash, read_file
---
Run the test suite, the linter and the type-checker. Fix any failures, then report a short summary.
```

Invoke it with `/verify`. When two plugins define the same name, Vaeon namespaces them as `/plugin-name:command`.

### Agents

Specialized subagents in `agents/`, each with its own context window and tool allow-list. Good for review, search and other jobs that should not pollute the main conversation.

```markdown
---
name: code-reviewer
description: Reviews a diff for bugs and security issues, in a fresh context
tools: read_file, grep
---
You are a strict code reviewer. Report only real problems, with file and line.
```

### Skills

Reusable workflows in `skills/<skill-name>/SKILL.md`, loaded **only when the task needs them**, so they cost no context until used.

### Hooks

Scripts that run on events, outside the model's context, so checks are deterministic instead of depending on the prompt. Defined in `hooks/hooks.json`:

```json
{
  "PreToolUse": [
    { "matcher": "bash", "command": "node ${PLUGIN_ROOT}/hooks/block-destructive.js" }
  ],
  "PostToolUse": [
    { "matcher": "edit_file", "command": "npm run lint --silent" }
  ]
}
```

| Event | Fires | Can block? |
| --- | --- | --- |
| `SessionStart` | When a session begins | No |
| `PreToolUse` | Before a tool runs | Yes (non-zero exit denies the call) |
| `PostToolUse` | After a tool finishes | No (output is fed back to the agent) |
| `Stop` | When the agent finishes a turn | Yes (can ask it to keep going) |

`${PLUGIN_ROOT}` always resolves to the plugin's install directory, so hooks work the same on macOS, Linux, Windows and Termux. Write hooks in Node.js for the best cross-platform behavior.

### MCP servers

External tools declared in `.mcp.json`, started automatically when the plugin is enabled:

```json
{
  "servers": {
    "docs": { "command": "npx", "args": ["-y", "your-docs-mcp-server"] }
  }
}
```

## Marketplaces

A marketplace is any git repository containing `.vaeon-plugin/marketplace.json`:

```json
{
  "name": "my-team-plugins",
  "plugins": [
    { "name": "tdd-guard", "source": "./plugins/tdd-guard" },
    { "name": "release-notes", "source": { "type": "github", "repo": "your-org/release-notes" } }
  ]
}
```

Teams can host a private marketplace and point `.vaeon/settings.json` at it.

## Security model

Plugins can run code on your machine, so Vaeon is designed to treat them as untrusted until you decide otherwise:

- **Declared permissions:** a plugin can only use the tools and network access listed in `plugin.json`. Anything else is denied.
- **Approval still applies:** a plugin cannot silently grant itself permission to run shell commands or edit files. Your normal approval prompts stay in force.
- **Review before install:** Vaeon shows a plugin's permissions, hooks and MCP servers before enabling it for the first time.
- **Pin versions:** use `name@marketplace` with an exact version in team settings to avoid surprise updates.
- **Install only from sources you trust,** and read hook scripts first. Report problems through the [security policy](../SECURITY.md).

## Developing a plugin

1. Create the folder structure above and write `plugin.json`.
2. Install it locally: `vaeon plugin install ./path/to/plugin`.
3. Run `vaeon plugin validate ./path/to/plugin` to check the manifest, front matter and hook paths.
4. Test every hook on macOS/Linux **and** Windows if you can.
5. Document each command, agent and hook in the plugin's own `README.md`, including exactly what it runs and what it needs.
6. Tag a release (`git tag v0.1.0`) and add it to a marketplace.

**Good plugin checklist**

- [ ] Asks for the smallest `permissions` it needs
- [ ] No network access unless essential, and documented when used
- [ ] Hooks are fast, idempotent and cross-platform
- [ ] Clear `README.md` with examples
- [ ] Semver version bumped, `CHANGELOG.md` updated

## Contributing

New official plugins belong in this repository's [`plugins/`](./) directory. Open an issue first to discuss the idea, then send a pull request that includes the plugin, its `README.md`, and tests where applicable. Community plugins can live in your own repository and be listed in any marketplace.

## Learn More

- [Vaeon Code README](../README.md)
- [Security Policy](../SECURITY.md)
- [Changelog](../CHANGELOG.md)
- [Report an issue](https://github.com/vaeonai/vaeon-code/issues)
