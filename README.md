# dsh-napoli · 事务所

[<kbd>中文</kbd>](./README.zh-CN.md)

A DeepSeek Harness (DSH) plugin that puts live agents in a pixel-art office overlooking the Bay of Naples. Eight desks, each with a resident: the desk shows who is working on what, who is waiting for your reply, and where a ticket went after a handoff.

Version 0.3.0 · MIT · requires DSH `^0.2.3-alpha.2` · 71 tests

![The pixel office with eight desks, the skill library, and a per-agent expense ledger](docs/preview.png)

## Run the local preview

With Node.js and npm installed, run the commands below. The preview uses sample sessions, tickets, and expenses. Click a character to inspect their work, switch workspaces, or use the wheel and drag gestures to explore the floor.

```sh
git clone https://github.com/lzhzzzzwill/dsh-napoli.git
cd dsh-napoli
npm run preview -- 4599 --with-agents
```

Open the [local office](http://127.0.0.1:4599). Omit `--with-agents` to start with an empty office, or add `?open=1` to open the first detail card for screenshots.

## Connect to DeepSeek Harness

The package declares `dsh.bundle`, so it installs like any other DSH plugin. From this checkout:

```sh
dsh plugin --profile desktop add "dsh-napoli@link:$PWD"
```

Once the package is on npm, `dsh plugin add dsh-napoli` installs the released version instead. In either case, enable or reload the plugin in that profile, refresh the panel, and open **事务所** in the sidebar. You can also ask your agent to “show me the office.” Dispatching work requires the host’s subagent service and a session that can initiate a task.

## Working in the office

- **Inspect work.** Select a character for their session, current tool, tickets, and role memory. Close the card with its **×**, `Esc`, or a click anywhere outside it. Agents who are working or waiting for a reply stay on the floor; between tasks they read or sip coffee at their desks, take a break in the pantry, or visit the meeting room. Agents with no work at all walk between those rooms on their own.
- **Residents, not session names.** A desk shows a fixed person — 阿米娜 at S0, 朱莉娅 at S5 — while the real subagent session name sits in the detail card. Dispatching the same role again gives work to a new session but keeps the person, and carries their recent tickets and outcomes into the new prompt.
- **Browse skills.** Select the librarian or the cabinet beside engineering to see the DSH skill catalog for the selected workspace: source, description, invocation permissions, and the last completed load observed at runtime. The cabinet lights up when a skill load completes. Skills have no desk of their own — product operations (S6) doubles as the librarian, so “audit the skill library” routes there.
- **Delegate and hand off.** For example, select QA and ask, “Test retry after a failed login and report the reproduction steps and result.” Dispatch starts or reuses a real subagent session and opens a ticket. You can message a colleague, interrupt a task, or transfer a ticket to another active agent; the ticket keeps its original session after a handoff.
- **Read session context by role.** The finance ledger expands to every live session with its parent agent, window occupancy, composition estimate, cumulative tokens, and the last eight recorded prompt sizes.
- **Review model costs per agent.** The ledger totals the selected scope, then breaks the same numbers down by agent: amount, priced calls, and context occupancy on one line each, most expensive first. Small amounts keep four decimals so they do not all read ¥0.00. Unpriced third-party routes are counted separately rather than shown as ¥0.
- **Set third-party rates.** Each entry in the plugin’s `financeRates` array takes `provider`, `model`, `input`, `cacheRead`, `output`, and an optional `cacheWrite`. Rates are in CNY per million tokens.

## Desk map

| Desk | Role | Resident | Role ID |
| --- | --- | --- | --- |
| S0 | Project lead | 阿米娜 | `lead` |
| S1 | Product manager | 林澄 | `product` |
| S2 | UX designer | 露兹 | `design` |
| S3 | Frontend engineer | 恩佐 | `frontend` |
| S4 | Backend engineer | 阿琼 | `backend` |
| S5 | QA engineer | 朱莉娅 | `qa` |
| S6 | Product operations | 阿德约拉 | `growth` |
| S7 | Finance specialist | 美咲 | `finance` |

Product and design sit in the design studio, frontend, backend and QA in the engineering room, operations and finance in the operations room, and the project lead beside the meeting room. Agents beyond capacity stand in the aisle rather than disappearing. Initiating sessions with an assigned specialty use that desk; project leads and unspecified sessions prefer S0. Within a role, working agents and those waiting for input get seating priority.

## Documentation

- [Operator handbook](./docs/OPERATIONS.md) — what each control does, what failures look like, and why role memory exists.
- [Design notes](./docs/DETAIL.md) — data flow between the host bridge, the client panel, and the draw scripts.
- [Changelog](./CHANGELOG.md) — 0.3.0, 0.2.0.

## Development

| Tool | Purpose |
| --- | --- |
| `office_status` | Read the roster, tickets, and cost estimate |
| `office_dispatch` | Dispatch a task with an optional role |
| `office_talk` | Message an agent, interrupt a task, or hand off a ticket |

```sh
npm test
```

The host entry point is `src/index.js`; host modules live in `src/host/` (bridge, dispatch, talk, work, roster, skills, finance). The panel is `client.js` and desk roles are `src/core/team.js`. Tickets, role memory, and seats are stored locally in `data/live.json` by default. The pixel art ships with the repository; redraw it with `scripts/draw-office.py` and `scripts/draw-napoli.py` (Python + Pillow). `test/art.test.js` decodes the atlas and fails if the working poses go back to identical frames.

## License

This project is licensed under the [MIT License](./LICENSE).
