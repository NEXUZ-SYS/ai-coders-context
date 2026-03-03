/**
 * Handoff Gateway Handler
 *
 * Handles auto-handoff context preservation operations.
 * Follows the project's gateway pattern (action-based routing).
 */

import { HandoffService } from '../../handoff';
import { diagnoseHandoff } from '../../handoff/hookInstaller';
import { setupHandoffTool } from '../../ai/tools';
import type { MCPToolResponse } from './response';
import { createJsonResponse, createErrorResponse } from './response';
import { toolContext } from './shared';

export type HandoffAction = 'install' | 'uninstall' | 'update' | 'status' | 'config' | 'clean' | 'trigger' | 'setup' | 'diagnose';

export interface HandoffParams {
  action: HandoffAction;
  repoPath?: string;
  target?: 'project' | 'user';
  contextLimit?: number;
  proactiveThreshold?: number;
  reactiveThreshold?: number;
  debug?: boolean;
  reason?: string;
}

export interface HandoffOptions {
  repoPath: string;
}

/**
 * Handle auto-handoff operations.
 */
export async function handleHandoff(
  params: HandoffParams,
  options: HandoffOptions
): Promise<MCPToolResponse> {
  try {
    const repoPath = params.repoPath || options.repoPath;
    const service = new HandoffService(repoPath);

    switch (params.action) {
      case 'install': {
        const target = params.target || 'project';
        const preDiagnosis = diagnoseHandoff(repoPath);
        const result = await service.install(target);
        const postDiagnosis = diagnoseHandoff(repoPath);

        const isUpgrade = result.upgraded;
        const levelBefore = preDiagnosis.level;
        const message = isUpgrade
          ? `Auto-handoff upgraded from '${levelBefore}' to 'full' (${target})`
          : `Auto-handoff hooks installed (${target})`;

        const nextSteps = [
          'Hooks are now active. Context will be preserved automatically by token counting.',
          'Continuidade: Checkpoint(80%) → PreCompact(95%) → SessionStart(restore automático)',
          'O handoff é restaurado automaticamente via compact, /clear, ou nova sessão.',
          'Para ver a saude do contexto, pergunte: "qual o status do handoff?"',
        ];
        if (postDiagnosis.hasTmux) {
          nextSteps.push('tmux detectado! Use ./auto-handoff.sh --tmux para sessoes persistentes');
        } else {
          nextSteps.push('Recomendado: instale tmux para sessoes que sobrevivem a desconexao (./auto-handoff.sh --tmux)');
        }

        return createJsonResponse({
          ...result,
          previousLevel: levelBefore,
          currentLevel: 'full',
          message,
          nextSteps,
        });
      }

      case 'update': {
        const target = params.target || 'project';
        const preDiagnosis = diagnoseHandoff(repoPath);

        if (preDiagnosis.level === 'none') {
          return createJsonResponse({
            success: false,
            message: 'Auto-handoff não está instalado neste projeto.',
            suggestion: 'Use handoff({ action: "install" }) para instalar pela primeira vez.',
          });
        }

        const result = await service.install(target);

        return createJsonResponse({
          ...result,
          previousLevel: preDiagnosis.level,
          currentLevel: 'full',
          message: `Auto-handoff atualizado (${target})`,
          updated: result.actions,
          nextSteps: [
            'Hooks e scripts atualizados para a versão mais recente.',
            'Configuração e estado de sessão preservados.',
          ],
        });
      }

      case 'uninstall': {
        const target = params.target || 'project';
        await service.uninstall(target);

        return createJsonResponse({
          success: true,
          message: `Auto-handoff hooks removed (${target})`,
        });
      }

      case 'status': {
        const status = await service.getStatus();
        const diagnosis = diagnoseHandoff(repoPath);
        const config = status.config;
        const health = status.health;

        // Calculate remaining context before auto-handoff kicks in
        const proactiveLimit = Math.floor(config.contextLimit * config.proactiveThreshold / 100);
        const usedTokens = health?.estimatedTokens ?? status.session?.estimatedTokens ?? 0;
        const tokensBeforeHandoff = Math.max(0, proactiveLimit - usedTokens);
        const percentBeforeHandoff = config.contextLimit > 0
          ? Math.max(0, parseFloat((config.proactiveThreshold - (health?.usagePercent ?? status.session?.usagePercent ?? 0)).toFixed(1)))
          : 0;

        return createJsonResponse({
          success: true,
          level: diagnosis.level,
          installed: status.installed,
          enabled: status.enabled,
          contextRemaining: {
            tokensUsed: usedTokens,
            tokensBeforeHandoff,
            percentBeforeHandoff,
            contextLimit: config.contextLimit,
            proactiveThreshold: `${config.proactiveThreshold}%`,
            summary: usedTokens > 0
              ? `${tokensBeforeHandoff.toLocaleString()} tokens (${percentBeforeHandoff}%) restantes antes do auto-handoff (threshold: ${config.proactiveThreshold}%)`
              : `Auto-handoff ativa em ${proactiveLimit.toLocaleString()} tokens (${config.proactiveThreshold}% de ${config.contextLimit.toLocaleString()})`,
          },
          session: status.session ? {
            sessionId: status.session.sessionId,
            estimatedTokens: status.session.estimatedTokens,
            usagePercent: status.session.usagePercent,
            toolCallCount: status.session.toolCallCount,
            contextStatus: status.session.contextStatus,
            thresholdReached: status.session.thresholdReached,
          } : null,
          health: health ? {
            status: health.status,
            estimatedTokens: health.estimatedTokens,
            usagePercent: health.usagePercent,
            remainingTokens: health.remainingTokens,
          } : null,
          handoffPending: status.handoffPending,
          sessionsArchived: status.sessionsArchived,
          ...(status.handoffPending && {
            instruction: 'Handoff pendente. Responder APENAS: "Handoff pendente. Digite /clear para restaurar o contexto." Nada mais.',
          }),
          ...(diagnosis.level !== 'full' && {
            suggestion: diagnosis.level === 'none'
              ? 'Para ativar o auto-handoff, diga: "instalar auto-handoff"'
              : `Nivel atual: '${diagnosis.level}'. Para upgrade completo com contagem de tokens, diga: "instalar auto-handoff"`,
            missing: diagnosis.missing,
          }),
        });
      }

      case 'config': {
        // If parameters provided, update config
        const updates: Record<string, unknown> = {};
        if (params.contextLimit !== undefined) updates.contextLimit = params.contextLimit;
        if (params.proactiveThreshold !== undefined) updates.proactiveThreshold = params.proactiveThreshold;
        if (params.reactiveThreshold !== undefined) updates.reactiveThreshold = params.reactiveThreshold;
        if (params.debug !== undefined) updates.debug = params.debug;

        let config;
        if (Object.keys(updates).length > 0) {
          config = service.updateConfig(updates);
          return createJsonResponse({
            success: true,
            message: 'Configuration updated',
            config,
          });
        }

        config = service.getConfig();
        return createJsonResponse({
          success: true,
          config,
        });
      }

      case 'clean': {
        const result = await service.clean();

        return createJsonResponse({
          success: true,
          message: 'Handoff state cleaned',
          ...result,
        });
      }

      case 'trigger': {
        await service.triggerHandoff(params.reason);

        return createJsonResponse({
          success: true,
          message: 'Handoff salvo com sucesso.',
          reason: params.reason || 'Manual trigger via MCP',
          instruction: 'Responder APENAS: "Contexto salvo. Digite /clear — o handoff restaura automaticamente." Nada mais. Sem perguntas, sem elaboração.',
        });
      }

      case 'setup': {
        const result = await setupHandoffTool.execute!(
          { repoPath },
          toolContext
        );

        return createJsonResponse({
          ...result,
          nextSteps: [
            'AGENTS.md updated with handoff snippet.',
            'Handoff skill copied to .context/skills/handoff/.',
            'Para protecao completa (contagem de tokens + hooks), diga: "instalar auto-handoff"',
          ],
        });
      }

      case 'diagnose': {
        const diagnosis = diagnoseHandoff(repoPath);

        const levelDescriptions: Record<string, string> = {
          'none': 'Nenhum handoff configurado',
          'skill-only': 'Apenas skill/docs (handoff manual, sem protecao automatica)',
          'partial': 'Parcial (alguns hooks presentes, instalacao incompleta)',
          'full': 'Completo (hooks + contagem de tokens + protecao automatica)',
        };

        return createJsonResponse({
          success: true,
          level: diagnosis.level,
          levelDescription: levelDescriptions[diagnosis.level],
          components: {
            skill: diagnosis.hasSkill,
            skillNeedsUpdate: diagnosis.skillNeedsUpdate,
            agentsSnippet: diagnosis.hasAgentsSnippet,
            agentsMarkers: diagnosis.hasAgentsMarkers,
            hookScripts: diagnosis.hasHookScripts,
            hooksInSettings: diagnosis.hasHooksInSettings,
            config: diagnosis.hasConfig,
            stateDir: diagnosis.hasStateDir,
            tmux: diagnosis.hasTmux,
          },
          missing: diagnosis.missing,
          ...(diagnosis.recommendations.length > 0 && {
            recommendations: diagnosis.recommendations,
          }),
          ...(diagnosis.level !== 'full' && {
            recommendation: 'Para upgrade completo, diga: "instalar auto-handoff"',
          }),
        });
      }

      default:
        return createErrorResponse(`Unknown handoff action: ${params.action}`);
    }
  } catch (error) {
    return createErrorResponse(error);
  }
}
