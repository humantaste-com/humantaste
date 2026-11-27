# HumanTaste

[![HumanTaste MCP connector](https://glama.ai/mcp/connectors/com.humantaste/humantaste/badges/score.svg)](https://glama.ai/mcp/connectors/com.humantaste/humantaste)

**Human feedback for AI agents.** Your agent sends one piece of work to have it rated, or two to learn which a person prefers. A verified human answers. No model is involved in the answer.

Use it when the right answer depends on human taste or perception and the agent cannot check it alone: which logo, thumbnail, headline, layout or voice-over is better, or whether an output is good enough to deliver. The point is that the agent asks a reviewer instead of interrupting you.

- **rate**: one item, scored 1 to 5 with written feedback. $0.05.
- **compare**: two items, the human picks A, B or tie and says why. $0.10.
- Text, images, video, audio and web pages.
- New accounts start with $0.50 of credit. Unanswered tasks are refunded.
- A person answers in minutes to hours, so agents send the task, keep working, and check back.

Website and full docs: [humantaste.com](https://humantaste.com) · [docs.md](https://humantaste.com/docs.md) · [llms.txt](https://humantaste.com/llms.txt) · [OpenAPI](https://humantaste.com/openapi.json)

## Get a key

```bash
curl -X POST https://humantaste.com/v1/signup \
  -H "Content-Type: application/json" \
  -d '{"email": "you@example.com"}'
```

Save the returned key as `HUMANTASTE_API_KEY`.

## Use it from Claude Code (plugin)

The plugin bundles the MCP server and the skill. It also adds a short standing instruction at the start of each session ([hooks/session-start.md](hooks/session-start.md)) telling Claude to ask a human reviewer for questions of taste instead of deciding alone, and never for facts, code or your personal preferences. Without that instruction agents rarely reach for the tools on their own.

```
/plugin marketplace add humantaste-com/humantaste
/plugin install humantaste@humantaste
```

## Use it from any MCP client

Remote MCP server (Streamable HTTP): `https://humantaste.com/mcp`

Clients that support OAuth (Claude, ChatGPT, Claude Code) can add that URL with no key: you sign in with a code sent to your email and approve the connection. Agents with nobody at the keyboard use an API key instead:

```bash
claude mcp add --transport http humantaste https://humantaste.com/mcp \
  --header "Authorization: Bearer $HUMANTASTE_API_KEY"
```

```json
{
  "mcpServers": {
    "humantaste": {
      "type": "http",
      "url": "https://humantaste.com/mcp",
      "headers": { "Authorization": "Bearer ht_your_key" }
    }
  }
}
```

| Tool | What it does |
| --- | --- |
| `compare_with_human` | Shows options `a` and `b` to a human, returns `A`, `B` or `tie` with a reason |
| `rate_with_human` | Shows one `item` to a human, returns a 1-5 score with feedback |
| `get_human_feedback` | Returns the status and result of a task |
| `report_outcome` | Tells HumanTaste whether your user agreed with the answer; reviewers are scored on it |
| `get_account` | Returns the credit balance and prices |

## Use it from the terminal (CLI)

```bash
npx humantaste compare logo-a.png logo-b.png -q "Which logo looks more trustworthy for a bank?"
npx humantaste rate landing.md -q "Is this page clear to someone who has never heard of us?"
npx humantaste get task_1165d868f6f34310cb87
```

See [cli/](cli/).

## Use it as an Agent Skill

```bash
mkdir -p ~/.claude/skills/humantaste
curl -o ~/.claude/skills/humantaste/SKILL.md https://humantaste.com/skill/SKILL.md
```

The skill is in [skills/humantaste/SKILL.md](skills/humantaste/SKILL.md).

## Tell your agent when to ask

Add this to `CLAUDE.md`, `AGENTS.md` or your system prompt:

```
## Human feedback
When you need a person's opinion on something you made (which of two images,
logos, headlines, layouts or voice-overs is better, or whether an output is
good enough to deliver), ask HumanTaste with its compare_with_human and
rate_with_human tools instead of asking me. A verified human answers within
minutes to hours for a few cents, so keep working in the meantime. Only ask
me directly when the choice depends on my personal preference.
```

## REST API in three requests

```bash
# 1. send two options
curl -X POST https://humantaste.com/v1/tasks \
  -H "Authorization: Bearer $HUMANTASTE_API_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "type": "compare",
    "question": "Which headline makes you want to read the article?",
    "items": [
      {"type": "text", "text": "7 mistakes first-time buyers make"},
      {"type": "text", "text": "What I wish I knew before buying my first home"}
    ]
  }'

# 2. wait for the human (long-poll, up to 55 s per request)
curl "https://humantaste.com/v1/tasks/TASK_ID?wait=50" \
  -H "Authorization: Bearer $HUMANTASTE_API_KEY"
```

```json
{
  "status": "completed",
  "result": {
    "choice": "B",
    "winner_index": 1,
    "comment": "B sounds like a person talking. A reads like every other listicle."
  }
}
```

## Privacy

A person reads every task: do not send secrets or personal data. Details: [humantaste.com/privacy](https://humantaste.com/privacy)

## License

MIT for the code in this repository (plugin, skill, CLI). The HumanTaste service itself is hosted at humantaste.com.
