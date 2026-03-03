# AGENTS.md

> Regras para agentes AI neste projeto.
> Compativel com: **Claude Code**, **Cursor**, **Codex**, **Gemini CLI** e outros.

---

## Handoff de Contexto

Ao iniciar sessao, usar o MCP tool para verificar contexto pendente:
`handoff({ action: "status" })`

Se `handoffPending: true`, responder APENAS: "Handoff pendente. Digite /clear para restaurar o contexto."
NAO elaborar. NAO ler handoff.yaml manualmente.

📖 Detalhes: `.context/skills/handoff/SKILL.md`

---

## AI Context References
- Documentation: `.context/docs/README.md`
- Agents: `.context/agents/README.md`
- Skills: `.context/skills/`
- Handoff service: `src/services/handoff/`
- Plans: `.context/plans/`
