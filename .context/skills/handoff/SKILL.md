---
type: skill
name: handoff
description: Save and recover context between sessions. Detects pause intent, creates handoff.yaml, and integrates with the auto-handoff system for context preservation.
skillSlug: handoff
phases: [P, E]
mode: true
priority: high
autoActivate: true
---

# Handoff - Salvar e Retomar Contexto

**Skill para salvar e recuperar contexto entre sessoes de trabalho.**
Integra-se com o sistema auto-handoff (`src/services/handoff/`) para preservacao automatica de contexto.

## Comandos

| Comando | Descricao |
|---------|-----------|
| `/handoff` | Verificar e mostrar contexto de handoff |
| `/handoff status` | Status resumido |
| `/handoff update` | Atualizar hooks e scripts para versao mais recente |
| `/handoff clear` | Limpar handoff (trabalho concluido) |

## Linguagem Natural → MCP Tool

O usuario pode pedir em linguagem natural. O agente DEVE traduzir para a chamada MCP correspondente.

| O usuario diz (exemplos) | MCP tool call |
|--------------------------|---------------|
| "qual o status do handoff?", "quanto contexto eu tenho?", "quanto falta pra compactar?" | `handoff({ action: "status" })` |
| "o auto-handoff ta funcionando?", "qual o nivel de protecao?", "diagnosticar handoff" | `handoff({ action: "diagnose" })` |
| "instalar auto-handoff", "ativar protecao automatica", "quero handoff completo" | `handoff({ action: "install" })` |
| "atualizar auto-handoff", "update handoff", "fazer upgrade do handoff", "atualizar hooks" | `handoff({ action: "update" })` |
| "salvar contexto agora", "fazer handoff manual", "preciso pausar, salva tudo" | `handoff({ action: "trigger", reason: "..." })` |
| "configurar handoff basico", "setup leve do handoff" | `handoff({ action: "setup" })` |
| "ver config do handoff", "ajustar thresholds", "mudar limite de contexto" | `handoff({ action: "config" })` |
| "limpar estado do handoff", "resetar handoff", "handoff clear" | `handoff({ action: "clean" })` |
| "remover auto-handoff", "desinstalar hooks do handoff" | `handoff({ action: "uninstall" })` |

**IMPORTANTE:** SEMPRE chamar o MCP tool real. NAO simular a resposta lendo handoff.yaml manualmente.

## Gatilhos de Deteccao

### Gatilhos de Pausa
Quando o usuario disser algo como:
- "parar por hoje", "continuar amanha", "salvar trabalho", "pause"
- "vou parar", "ate amanha", "save progress"

**Acao**: Perguntar se quer salvar contexto para retomar depois.

### Gatilhos de Retomada
Quando o usuario disser algo como:
- "continuar de onde parei", "o que eu estava fazendo"
- "retomar", "continue", "where did I stop"

**Acao**: Verificar handoff.yaml e apresentar contexto.

## Fluxo de CRIACAO (Salvar Contexto)

Quando detectar intencao de pausa:

1. **Perguntar ao usuario**:
   ```json
   {
     "questions": [{
       "question": "Quer salvar contexto para retomar depois?",
       "header": "Handoff",
       "multiSelect": false,
       "options": [
         { "label": "Sim, salvar contexto (Recomendado)", "description": "Cria handoff.yaml com estado atual" },
         { "label": "Nao, apenas parar", "description": "Encerrar sem salvar contexto" }
       ]
     }]
   }
   ```

2. **Se sim, criar `.context/workflow/handoff.yaml`**:
   ```yaml
   # AI Handoff Context
   handoff:
     created_at: "<timestamp>"
     branch: "<branch-atual>"
     working_dir: "<diretorio-atual>"
     session_type: "<tipo>"

   context:
     current_task: "<descricao do trabalho atual>"
     progress: "<porcentagem e status>"
     completed_today:
       - "<item completado 1>"
       - "<item completado 2>"
     next_steps:
       - "<proximo passo 1>"
       - "<proximo passo 2>"

   decisions:
     <decisao-chave>: "<valor>"

   files_modified:
     - <arquivo1>
     - <arquivo2>

   notes: |
     <notas adicionais>
   ```

3. **Informar**: "Use `/handoff` para retomar na proxima sessao"

## Fluxo de LEITURA (Retomar Contexto)

Ao iniciar uma nova sessao:

1. **Verificar se existe handoff.yaml**:
   ```bash
   HANDOFF_FILE=".context/workflow/handoff.yaml"
   if [ -f "$HANDOFF_FILE" ]; then
       cat "$HANDOFF_FILE"
   fi
   ```

2. **Se existir, apresentar contexto e perguntar**:
   ```json
   {
     "questions": [{
       "question": "Encontrei contexto de sessao anterior. O que deseja fazer?",
       "header": "Handoff",
       "multiSelect": false,
       "options": [
         { "label": "Continuar trabalho (Recomendado)", "description": "Ver detalhes e continuar de onde parou" },
         { "label": "Ignorar handoff", "description": "Comecar do zero sem contexto anterior" },
         { "label": "Limpar handoff", "description": "Remover arquivo (trabalho concluido)" }
       ]
     }]
   }
   ```

3. **Acoes baseadas na escolha**:
   - **Continuar**: Mostrar detalhes completos, sugerir proximos passos
   - **Ignorar**: Prosseguir normalmente, manter arquivo
   - **Limpar**: Remover handoff.yaml

## Niveis de Protecao

| Nivel | Descricao | Componentes |
|-------|-----------|-------------|
| `none` | Nenhum handoff | Nada instalado |
| `skill-only` | Manual (skill + AGENTS.md) | Handoff por comando, sem contagem de tokens |
| `partial` | Incompleto | Alguns hooks presentes, instalacao incompleta |
| `full` | Automatico completo | Hooks + contagem de tokens + 3 camadas de protecao |

Para verificar o nivel atual, pergunte: "qual o nivel de protecao do handoff?"
Para fazer upgrade para `full`, diga: "instalar auto-handoff" ou "ativar protecao automatica"

## Auto-Handoff (Protecao Automatica — nivel `full`)

O sistema de auto-handoff oferece continuidade transparente entre sessoes, sem interrupcao manual:

### Fluxo Automatico (zero interrupcao)

```
Context enche → Stop hook salva checkpoint (silencioso)
→ Trabalho continua normalmente
→ Claude Code compacta automaticamente
→ PreCompact salva snapshot completo
→ SessionStart restaura handoff
→ Claude continua sem interrupcao
```

### Fluxo Manual (/clear)

```
Contexto alto → User digita /clear
→ SessionStart detecta handoff pendente
→ Restaura contexto automaticamente
→ Claude continua de onde parou
```

### Camadas de Protecao

| Camada | Hook | Descricao |
|--------|------|-----------|
| **Checkpoint** | Stop (80%) | Salva checkpoint silencioso (nao bloqueia) |
| **Snapshot** | PreCompact (95%) | Salva snapshot completo antes da compactacao |
| **Restauracao** | SessionStart | Injeta contexto salvo (compact, /clear, startup, resume) |
| **Monitor** | PostToolUse | Monitora tokens a cada chamada de ferramenta |

### Modos de Continuidade

| Modo | Gatilho | Interrupcao |
|------|---------|-------------|
| **Automatico** | Compact natural do Claude Code | Nenhuma — transicao transparente |
| **Manual** | User digita `/clear` | Minima — 1 comando |
| **Wrapper** | Script auto-handoff.sh | Nenhuma — loop autonomo |

Instalar/upgrade: diga "instalar auto-handoff" ou "ativar protecao automatica"

## Integracao com Workflow PREVC

O handoff trabalha em conjunto com o sistema de workflow:
1. **Handoff** fornece contexto de ONDE parou
2. **Workflow** fornece contexto de QUAL FASE esta

Ao retomar, verificar ambos:
```bash
cat .context/workflow/handoff.yaml 2>/dev/null
cat .context/workflow/status.yaml 2>/dev/null
```

## Ativacao Automatica

Esta skill e ativada automaticamente quando:
1. Nova sessao em um projeto com handoff.yaml existente
2. Usuario expressa intencao de pausa
3. Usuario pede para retomar trabalho anterior
4. Hooks de auto-handoff detectam threshold de contexto

## Referencias

- Servico de handoff: `src/services/handoff/`
- Workflow PREVC: `.context/workflow/status.yaml`
- Plans: `.context/plans/`
