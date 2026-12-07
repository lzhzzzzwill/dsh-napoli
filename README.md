# dsh-napoli

[<kbd>中文</kbd>](./README.zh-CN.md)

A DeepSeek Harness (DSH) plugin that puts live agents in a pixel-art office overlooking the Bay of Naples. Select a desk to see what someone is working on, who is waiting for your reply, and where a ticket went after a handoff.

![The Naples pixel office with eight desks and the finance ledger](docs/preview.png)

## Run the local preview

With Node.js and npm installed, run the commands below. The preview uses sample sessions, tickets, and expenses. Click a character to inspect their work, switch workspaces, or use the wheel and drag gestures to explore the floor.

```sh
git clone https://github.com/lzhzzzzwill/dsh-napoli.git
cd dsh-napoli
npm run preview -- 4599 --with-agents
```

Open the [local office](http://127.0.0.1:4599). Omit `--with-agents` to start with an empty office.

## Connect to DeepSeek Harness

The package declares a DSH compatibility range of `^0.2.3-alpha.2`. With the DSH CLI installed, run the following from the repository root to link the checkout to the desktop profile.

```sh
dsh plugin --profile desktop add "dsh-napoli@link:$PWD"
```

Enable or reload the plugin in that profile, refresh the panel, and open **事务所** in the sidebar. You can also ask your agent to “show me the office.” Dispatching work requires the host’s subagent service and a session that can initiate a task.

## Working in the office

- **Inspect work.** Select a character for their session, current tool, and tickets. Select a desk for its responsibilities and recent work. Agents who are working or waiting for a reply stay on the floor. Between tasks, agents can read or sip coffee at their desks, take a break in the pantry, or visit the project meeting room. The workspace selector can follow the active project, stay on one project, or show all projects. Each workspace gets a stable water tint; the all-projects view keeps the original blue.
- **Browse skills.** Select the librarian or the cabinet beside engineering to search the DSH catalog for the selected workspace. Each skill shows its source, description, and invocation permissions when available. The cabinet lights up when the plugin observes a completed skill load.
- **Delegate and hand off.** For example, select QA and ask, “Test retry after a failed login and report the reproduction steps and result.” Dispatch starts or reuses a real subagent session and opens a ticket. You can message a colleague, interrupt a task, or transfer a ticket to another active agent. The ticket retains its original session after a handoff.
- **Review deliveries.** The attention queue points to work waiting for a response, review, help, or reassignment. A ticket shows its delivery summary, reported artifacts, session, and timeline. Approve it or return it with feedback; if no current owner can receive the rework, it waits for reassignment.
- **Read session context by role.** Expand the finance ledger to inspect live sessions, their parent agents, window occupancy, estimated composition, cumulative tokens and the last eight recorded prompt sizes. The ticket tray follows the selected workspace and folds completed work.
- **Review model costs.** Open **S7 Finance** in the operations and finance room. The ledger aggregates usage from loaded sessions and readable session history within the selected scope. It excludes records inherited by child sessions. Supported DeepSeek models are estimated using the November 30, 2026 CNY price table. The ledger shows a range when timing is uncertain, lists unpriced calls separately, and links to the account statement for actual charges.
- **Set third-party rates.** Each entry in the plugin’s `financeRates` array takes `provider`, `model`, `input`, `cacheRead`, `output`, and an optional `cacheWrite`. Rates are in CNY per million tokens.

## Desk map

| Desk | Role | Role ID |
| --- | --- | --- |
| S0 | Project lead | `lead` |
| S1 | Product manager | `product` |
| S2 | UX designer | `design` |
| S3 | Frontend engineer | `frontend` |
| S4 | Backend engineer | `backend` |
| S5 | QA engineer | `qa` |
| S6 | Product operations | `growth` |
| S7 | Finance specialist | `finance` |

Initiating sessions with an assigned specialty use that desk. Project leads and initiating sessions without a specialty take priority at S0. When several agents share a role, working agents and those waiting for input have seating priority.

## Development

| Tool | Purpose |
| --- | --- |
| `office_status` | Read the roster, tickets, and cost estimate |
| `office_dispatch` | Dispatch a task with an optional role |
| `office_talk` | Message an agent, interrupt a task, or hand off a ticket |

```sh
npm test
```

The host entry point is `src/index.js`, the panel is in `client.js`, and desk roles are defined in `src/core/team.js`. Tickets and role memory are stored locally in `data/live.json` by default. The original pixel art ships with the repository. To redraw it, run `scripts/draw-office.py` and `scripts/draw-napoli.py` with Python and Pillow.

## License

This project is licensed under the [MIT License](./LICENSE).
