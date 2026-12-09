<p align="center">
  <img src="./banner.svg" alt="Vaeon Code" width="100%" />
</p>

# Vaeon Code

![](https://img.shields.io/badge/Node.js-18%2B-brightgreen?style=flat-square) [![npm]](https://www.npmjs.com/package/vaeon-code) ![](https://img.shields.io/badge/platforms-macOS%20%7C%20Linux%20%7C%20Windows%20%7C%20Termux-8b5cf6?style=flat-square) ![](https://img.shields.io/badge/license-MIT-blue?style=flat-square) ![](https://img.shields.io/badge/status-early%20alpha-orange?style=flat-square)

[npm]: https://img.shields.io/npm/v/vaeon-code.svg?style=flat-square

Vaeon Code is an agentic coding tool that lives in your terminal, understands your codebase, and helps you code faster by executing routine tasks, explaining complex code, and handling git workflows -- all through natural language commands. Use it in your terminal, in Termux on your phone, inside your IDE, or plug it into other agents over MCP.

**Vaeon ultra** mode adds deep reasoning on top: it plans first, verifies every change with your own tests, and has a fresh-context reviewer check the result before it tells you it's done.

**Learn more in the [documentation](https://github.com/vaeonai/vaeon-code/tree/main/docs)**.

<p align="center">
  <img src="./demo.svg" alt="Vaeon Code demo" width="860" />
</p>

## Get started
> [!NOTE]
> Vaeon Code is in early alpha. The commands below go live once the repo, installer and packages are published under [github.com/vaeonai](https://github.com/vaeonai).

1. Install Vaeon Code:

    **MacOS/Linux (Recommended):**
    ```bash
    curl -fsSL https://raw.githubusercontent.com/vaeonai/vaeon-code/main/install.sh | bash
    ```

    **Homebrew (MacOS/Linux):**
    ```bash
    brew install vaeonai/tap/vaeon-code
    ```

    **Windows (Recommended):**
    ```powershell
    irm https://raw.githubusercontent.com/vaeonai/vaeon-code/main/install.ps1 | iex
    ```

    **WinGet (Windows):**
    ```powershell
    winget install vaeonai.VaeonCode
    ```

    **Termux (Android):**
    ```bash
    pkg update && pkg install nodejs git
    npm install -g vaeon-code
    ```

    **NPM (any platform with Node.js 18+):**
    ```bash
    npm install -g vaeon-code
    ```

2. Set your model provider key:

    ```bash
    export ANTHROPIC_API_KEY=your_key   # or OPENAI_API_KEY, or point VAEON_BASE_URL at a local model
    ```

3. Navigate to your project directory and run `vaeon`.

## Why Vaeon

| | What you get |
| --- | --- |
| **Ultra reasoning** | Plan mode, extended thinking on hard steps, and best-of-N attempts where your tests pick the winner. |
| **Verifier loop** | After every edit Vaeon runs your tests, linter and type-checker, and keeps fixing until they pass. |
| **Fresh-context review** | A separate reviewer agent audits the diff without the author's blind spots. |
| **Subagents** | Search, implement and review in parallel, each with its own context window. |
| **Runs anywhere** | One codebase for macOS, Linux, Windows (PowerShell) and Termux. |
| **Model-agnostic** | Bring Anthropic, OpenAI or a local model. Swap providers without changing your workflow. |
| **Safe by default** | Allow / ask / deny permission rules and a git checkpoint before every change, so everything is undoable. |
| **Memory** | `VAEON.md` project memory loaded automatically every session. |

## How it works

```mermaid
flowchart LR
    A[Your prompt] --> B[Plan]
    B --> C[Implement]
    C --> D[Verify: tests, lint, types]
    D -- fails --> C
    D -- passes --> E[Fresh-context review]
    E --> F[Remember]
```

Under the hood this is an agent loop: model call → tool call → result back to the model, repeated until the task is done. Built-in tools: `Read`, `Edit`, `Write`, `Bash`, `Glob`, `Grep`, `WebFetch`.

## Project memory: `VAEON.md`

Write it once, Vaeon loads it every session. Files are layered:

| Location | Scope |
| --- | --- |
| `~/.vaeon/VAEON.md` | Your personal preferences, every project |
| `./VAEON.md` | This repository (commit it to git) |
| `./backend/VAEON.md` | Only when working inside `backend/` |

Run `/init` and Vaeon scans your repo and drafts a first `VAEON.md` for you.

## Commands

| Command | What it does |
| --- | --- |
| `/init` | Generate a `VAEON.md` for this repo |
| `/plan` | Plan first, execute only after you approve |
| `/ultra` | Turn on ultra reasoning for the current task |
| `/review` | Fresh-context code review of your changes |
| `/undo` | Roll back to the last git checkpoint |
| `/bug` | Report an issue from inside Vaeon |

## Skills, hooks and plugins

- **Skills:** reusable workflows in `.vaeon/skills/` (TDD, security review, release notes, ...), loaded only when the task needs them.
- **Hooks:** scripts that run on tool events, outside the model's context, for deterministic checks.
- **MCP:** connect external tools with `vaeon mcp add`. Vaeon can also run as an MCP server so other agents can use it.

See the [plugins directory](./plugins/README.md) for more.

## Reporting Bugs

We welcome your feedback. Use the `/bug` command to report issues directly within Vaeon Code, or file a [GitHub issue](https://github.com/vaeonai/vaeon-code/issues).

## Connect on Discord

Join the Vaeon community on Discord to get help, share feedback, and discuss your projects. *(Add your invite link here.)*

## Roadmap

- [ ] Core agent loop with `Read`, `Edit`, `Bash`, `Grep`
- [ ] Permissions and git checkpoints
- [ ] `VAEON.md` layered memory and `/init`
- [ ] Verifier loop and plan mode
- [ ] Subagents and fresh-context review
- [ ] Best-of-N with test-based selection
- [ ] Multi-provider layer (Anthropic, OpenAI, local)
- [ ] MCP client and server
- [ ] Skills and hooks
- [ ] Installers for Homebrew, WinGet and Termux

## Data collection, usage, and retention

Vaeon Code is designed to be local-first:

- Your code and conversations are sent only to the model provider you configure, nothing else.
- Vaeon does not collect telemetry unless you explicitly opt in.
- Session history and memory are stored as plain files on your machine, under `~/.vaeon/` and `./.vaeon/`.

Your chosen provider's own terms and privacy policy apply to the data you send them. Please review them before use.

## Contributing

Issues and pull requests are welcome. Start with a small change, run the test suite, and open a PR.

## License

MIT
