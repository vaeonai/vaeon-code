# Security Policy

Vaeon Code runs shell commands and edits files on your machine, so security matters here more than in most tools. Thank you for helping keep Vaeon and its users safe.

## Reporting a vulnerability

**Please do not open a public issue for security bugs.** Report privately using either:

1. **GitHub private vulnerability reporting (preferred):** go to the [Security tab](https://github.com/vaeonai/vaeon-code/security/advisories/new) of this repository and click **Report a vulnerability**.
2. **Email:** `security@YOUR_DOMAIN` *(maintainers: replace with a real address before publishing, or delete this option)*.

Please include:

- A clear description and the impact (what can an attacker do?)
- Steps to reproduce, or a proof of concept
- Your Vaeon version (`vaeon --version` or `package.json`), OS and Node.js version
- Any suggested fix

## What to expect

| Step | Target |
| --- | --- |
| Acknowledgement of your report | within 3 business days |
| Initial assessment and severity | within 7 days |
| Fix or mitigation plan | within 30 days for high/critical issues |
| Public advisory and credit | after a fix is released |

We will keep you updated, and we will not take legal action against people who follow this policy in good faith.

## Bug bounty

Vaeon is an early-alpha open-source project.

- **Today:** valid reports are credited in the security advisory and listed in the Hall of Fame below (if you want to be named).
- **Cash rewards:** not available yet. If a paid program is launched, this section will be updated with amounts and rules. Nobody is owed a payment unless it is stated here at the time of the report.

### Severity guide

| Severity | Examples |
| --- | --- |
| **Critical** | Running commands or editing files **without** the user's approval; remote code execution; leaking API keys to a third party |
| **High** | Escaping the intended working-directory scope to read or write sensitive files; bypassing a permission rule (allow / ask / deny) |
| **Medium** | Prompt-injection chains that trick the agent into harmful actions despite safeguards; unsafe handling of untrusted repo files (`VAEON.md`, hooks, MCP configs) |
| **Low** | Information disclosure in logs; missing hardening; denial of service of the local CLI |

### In scope

- The Vaeon Code CLI (`src/`, built `dist/`) and installers (`install.sh`, `install.ps1`)
- Permission and approval logic for `bash` and `edit_file`
- Handling of `VAEON.md`, skills, hooks and MCP configuration
- Release artifacts published under the `vaeonai` organization (npm, Homebrew tap, WinGet)

### Out of scope

- Vulnerabilities in the model provider (Anthropic, OpenAI, etc.) or in third-party services: report those to the provider
- Attacks that need the user to run `VAEON_YES=1` and then approve everything: that setting disables prompts by design
- Social engineering, physical access, or an already-compromised machine
- Automated scanner output with no demonstrated impact
- Bugs in unofficial forks or re-uploads

## Security design

How Vaeon is designed to protect you:

- **Approval before action:** shell commands and file edits require a yes/no confirmation. In one-shot mode they are denied unless you explicitly set `VAEON_YES=1`.
- **Read-only tools run freely:** `read_file` and `grep` never modify anything.
- **Commands are time-limited:** shell commands stop after 60 seconds and output is size-capped.
- **No telemetry by default:** your code goes only to the model provider you configure.
- **Keys stay in your environment:** the API key is read from `ANTHROPIC_API_KEY` and is never written to disk by Vaeon.
- **Zero runtime dependencies** in the CLI, which keeps the supply-chain surface small.

## Known limitations

We list these openly so you can judge the risk and so researchers don't spend time rediscovering them:

- **File tools are not sandboxed to the project folder yet.** Paths are resolved from the working directory, but the tools can still reach files outside it. Edits require approval; reads do not. Directory confinement is planned.
- **Approval prompts show the command, not an explanation of its effects.** Read commands carefully before you allow them.
- **Prompt injection is an unsolved problem industry-wide.** Text in files, web pages or tool output can try to steer the agent. Do not auto-approve (`VAEON_YES=1`) in repositories you do not trust.
- **No git checkpoints or `/undo` yet.** Commit your work before letting Vaeon edit files.

## Safe usage tips

- Run Vaeon inside a container, VM or throwaway clone when working with untrusted code.
- Keep `VAEON_YES` unset in normal use.
- Review `VAEON.md` and any hooks in repositories you clone before running Vaeon there.
- Use a provider API key with a spending limit.
- Keep Vaeon updated: `npm update -g vaeon-code`.

## Supported versions

| Version | Supported |
| --- | --- |
| latest `0.x` release | Yes |
| older releases | No (please upgrade) |

## Hall of Fame

Thank you to everyone who has responsibly reported a vulnerability.

*No reports yet. Be the first.*
