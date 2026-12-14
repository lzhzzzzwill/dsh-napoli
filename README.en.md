# dsh-napoli · 事务所

[中文](./README.md) | English

[![Version](https://img.shields.io/github/package-json/v/lzhzzzzwill/dsh-napoli?label=version&color=blue)](./package.json) [![DSH](https://img.shields.io/badge/dsh-%3E%3D0.2.2--rc.5-orange)](./package.json) [![GitHub stars](https://img.shields.io/github/stars/lzhzzzzwill/dsh-napoli?style=flat&label=stars&color=blue)](https://github.com/lzhzzzzwill/dsh-napoli/stargazers) [![License: MIT](https://img.shields.io/badge/license-MIT-brightgreen)](./LICENSE)

A DeepSeek Harness (DSH) plugin that puts live agents in a pixel-art office overlooking the Bay of Naples. Eight desks, each with a resident. The panel shows who is working on what, who is waiting for your reply, and where a ticket went after a handoff — and the same screen dispatches new work, messages a colleague, interrupts a task, or moves a ticket to someone else.

![The pixel office with eight desks, the skill library, and a per-agent expense ledger](docs/preview.png)

## What you get

| | |
| --- | --- |
| **Live floor** | Real DSH sessions, drawn at their desks. Working agents type, read, run commands or wait for a reply; idle agents drift to the pantry and meeting room on their own. Workspace selector follows the active project, locks one project, or shows everything. |
| **Residents, not session names** | Each desk shows a fixed person (阿米娜 at S0, 朱莉娅 at S5). A new task opens a new session under the same person, and that person's recent tickets and outcomes are carried into the new prompt. |
| **Dispatch** | One field plus an optional role: starts a real subagent, opens a ticket, and puts the person to work. |
| **Talk** | Message a running agent, interrupt it, or hand its ticket to someone else. A handoff keeps the original session on the ticket. |
| **Skills** | The skill cabinet shows the DSH catalog for the selected workspace — source, description, invocation permissions, and the last completed load observed at runtime. Product operations (S6) doubles as the librarian. |
| **Money** | A ledger totals the selected scope, then breaks the same numbers down per agent: amount, priced calls, and context occupancy on one line each. |
| **Context** | Every live session expands to parent agent, window occupancy, composition estimate, cumulative tokens, and the last eight recorded prompt sizes. |

![A detail card: session, current tool, tickets, role memory, with the per-agent ledger beside it](docs/detail.png)

## Run the local preview

With Node.js and npm installed:

```sh
git clone https://github.com/lzhzzzzwill/dsh-napoli.git
cd dsh-napoli
npm run preview -- 4599 --with-agents
```

Open the [local office](http://127.0.0.1:4599). Omit `--with-agents` to start with an empty office, or add `?open=1` to open the first detail card for screenshots.

## Connect to DeepSeek Harness

Tested with DSH `0.3.0-rc.1`. Launch the desktop app once to initialize its profile, then quit it completely. Run the command from this checkout and reopen DSH.

```sh
dsh plugin --profile desktop add "dsh-napoli@link:$PWD"
```

On macOS, if `dsh` is missing from your PATH, replace it with `"/Applications/DeepSeek Harness.app/Contents/Resources/runtime/cli/bin/dsh"`. Keep the linked checkout in place or reinstall after moving it.

The package is on npm (latest 0.3.3), so `dsh plugin add dsh-napoli` installs the released version instead. In either case, enable or reload the plugin in that profile, refresh the panel, and open **事务所** in the sidebar. You can also ask your agent to “show me the office.” Dispatching work requires the host’s subagent service and a session that can initiate a task.

## How it maps to DSH

| In the office | In DSH |
| --- | --- |
| A person at a desk | One agent session, with its `station` and role |
| Role | `lead` / `product` / `design` / `frontend` / `backend` / `qa` / `growth` / `finance`, defined in `src/core/team.js` |
| Ticket | One subagent run: prompt, status, tool activity, delivery, timeline |
| Role memory | The last three tickets of that role plus their closing message, injected into the next dispatch |
| Skill cabinet | `sessionSkillCatalog` for the selected workspace, plus `tool/call` events where the `skill` tool loaded something |
| Ledger | Per-session token usage priced with the published CNY rate table |

## Desk map

| Desk | Role | Resident | Role ID |
| --- | --- | --- | --- |
| S0 | Project lead | 阿米娜 | `lead` |
| S1 | Product manager | 林澄 | `product` |
| S2 | UX designer | 露兹 | `design` |
| S3 | Frontend engineer | 恩佐 | `frontend` |
| S4 | Backend engineer | 阿琼 | `backend` |
| S5 | QA engineer | 朱莉娅 | `qa` |
| S6 | Product operations（also skill librarian） | 阿德约拉 | `growth` |
| S7 | Finance specialist | 美咲 | `finance` |

Product and design sit in the design studio, frontend, backend and QA in the engineering room, operations and finance in the operations room, and the project lead beside the meeting room. Agents beyond capacity stand in the aisle rather than disappearing. Initiating sessions with an assigned specialty use that desk; project leads and unspecified sessions prefer S0. Within a role, working agents and those waiting for input get seating priority.

## Limits

- **A resident is a role, not a conversation.** DSH one-shot subagent sessions cannot be prompted again after they finish, so the office cannot literally “keep talking to the same agent.” What carries over is the role's memory: recent tickets and their closing message go into the next dispatch's prompt.
- **One world per profile.** The workspace selector filters what you see; it does not run separate offices.
- **The panel does not invent data.** Missing context reads show as “暂无读数”, unpriced calls are listed separately instead of priced at ¥0, and a ticket left by a restart is marked unknown rather than done.
- **Costs are estimates.** Supported DeepSeek models use the November 30, 2026 CNY price table with off-peak/peak bands; third-party routes are priced only when `financeRates` configures them. The account statement is the source of truth.

## Setting third-party rates

Each entry in the plugin’s `financeRates` array takes `provider`, `model`, `input`, `cacheRead`, `output`, and an optional `cacheWrite`. Rates are in CNY per million tokens.

## Documentation

- [Operator handbook](./docs/OPERATIONS.md) — what each control does, what failures look like, and why role memory exists.
- [Design notes](./docs/DETAIL.md) — data flow between the host bridge, the client panel, and the draw scripts.
- [Changelog](./CHANGELOG.md) — 0.3.2, 0.3.1 and earlier.

## Development

| Tool | Purpose |
| --- | --- |
| `office_status` | Read the roster, tickets, and cost estimate |
| `office_dispatch` | Dispatch a task with an optional role |
| `office_talk` | Message an agent, interrupt a task, or hand off a ticket |

```sh
npm test          # 77 tests, no network, no host required
```

| Path | What lives there |
| --- | --- |
| `src/index.js` | Host entry: tools, routes, persistence |
| `src/host/` | `bridge` (events), `dispatch`, `talk`, `work` (tickets/seats/memory), `roster` (snapshot), `skills`, `finance`, `naming`, `verbs` |
| `src/core/` | `team.js` (roles), `world.js` (state), `personas.js` |
| `client.js` | The panel: isometric floor, figures, ledger, skill cabinet |
| `scripts/` | `draw-office.py`, `draw-napoli.py` — the pixel art is generated, not hand-drawn |
| `bin/preview.js` | Local preview server (real host + real client, sample data) |

Tickets, role memory, and seats are stored locally in `data/live.json` by default. `test/art.test.js` decodes the sprite atlas and fails if the working poses go back to identical frames.

## License

MIT — see [LICENSE](./LICENSE).
