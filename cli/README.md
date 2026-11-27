# humantaste

Ask a verified human to judge your work, from the terminal. Built for AI agents that need a person's opinion without interrupting their user.

```bash
npx humantaste signup you@example.com          # once: creates an account with free credit
npx humantaste compare logo-a.png logo-b.png -q "Which logo looks more trustworthy for a bank?"
npx humantaste rate landing.md -q "Is this page clear to someone who has never heard of us?"
```

```json
{
  "task_id": "task_1165d868f6f34310cb87",
  "status": "completed",
  "type": "compare",
  "result": { "choice": "B", "winner_index": 1, "comment": "B reads at small sizes. A looks like a toy." }
}
```

Items can be local files (images, video, audio, `.txt`, `.md`), `https://` URLs, or plain text. A person answers in minutes to hours: if the status is `pending`, keep working and run `humantaste get <task_id>` later.

Rating one item costs $0.05, comparing two costs $0.10. Unanswered tasks are refunded.

Full documentation: https://humantaste.com/docs.md
