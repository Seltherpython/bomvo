import type { Project, Session } from '@/types/domain';

export const MOCK_PROJECTS: Project[] = [
  {
    id: 'prj-bomvo',
    name: 'bomvo',
    description: 'AI coding sessions as an explorable 3D universe.',
    color: '#ffb454',
    repository: 'selther/bomvo',
    language: 'TypeScript',
  },
  {
    id: 'prj-lumen',
    name: 'lumen-api',
    description: 'Payments and billing API.',
    color: '#7cc4ff',
    repository: 'lumenfin/lumen-api',
    language: 'Go',
  },
  {
    id: 'prj-fieldnotes',
    name: 'fieldnotes-mobile',
    description: 'Offline-first field notes for research crews.',
    color: '#5fd39a',
    repository: 'fieldnotes/mobile',
    language: 'TypeScript',
  },
  {
    id: 'prj-atlas',
    name: 'atlas-infra',
    description: 'Terraform for staging and production.',
    color: '#c6a7ff',
    repository: 'lumenfin/atlas-infra',
    language: 'HCL',
  },
  {
    id: 'prj-pixelforge',
    name: 'pixelforge',
    description: 'Browser-based sprite editor with WebGL preview.',
    color: '#f28cb1',
    repository: 'pixelforge/pixelforge',
    language: 'TypeScript',
  },
  {
    id: 'prj-orbit',
    name: 'orbit-ui',
    description: 'Design tokens and surfaces for Bomvo.',
    color: '#6fd6c8',
    repository: 'selther/orbit-ui',
    language: 'TypeScript',
  },
];

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/**
 * Session definitions. Times are offsets from "now" so the demo always looks
 * fresh. `inventory` is what the agent reported when the session started.
 */
export interface SessionSpec {
  id: string;
  projectId: string;
  name: string;
  agentName: string;
  agentModel?: string;
  status: Session['status'];
  startedAgo: number;
  endedAgo?: number;
  lastEventAgo?: number;
  inventory?: { files: number; directories: number };
  summary?: string;
}

export const SESSION_SPECS: SessionSpec[] = [
  {
    id: 'ses-bomvo-dashboard',
    projectId: 'prj-bomvo',
    name: 'Dashboard: 3D universe scene',
    agentName: 'Claude Code',
    agentModel: 'claude-sonnet-4.5',
    status: 'active',
    startedAgo: 3 * HOUR + 10 * MINUTE,
    inventory: { files: 64, directories: 18 },
  },
  {
    id: 'ses-bomvo-mcp',
    projectId: 'prj-bomvo',
    name: 'MCP server: session event stream',
    agentName: 'Codex CLI',
    agentModel: 'gpt-5.2-codex',
    status: 'completed',
    startedAgo: 26 * HOUR,
    endedAgo: 24 * HOUR + 10 * MINUTE,
    inventory: { files: 64, directories: 18 },
    summary:
      'Shipped the MCP server that streams coding-session events: sequence-numbered event log, replay endpoint for missed events, and a heartbeat for dropped connections.',
  },
  {
    id: 'ses-lumen-webhooks',
    projectId: 'prj-lumen',
    name: 'Payments: webhook retry with backoff',
    agentName: 'Cursor',
    agentModel: 'composer-1',
    status: 'active',
    startedAgo: 55 * MINUTE,
    inventory: { files: 412, directories: 67 },
  },
  {
    id: 'ses-lumen-flaky',
    projectId: 'prj-lumen',
    name: 'Fix flaky integration tests',
    agentName: 'Claude Code',
    agentModel: 'claude-opus-4.1',
    status: 'completed',
    startedAgo: 3 * DAY + 2 * HOUR,
    endedAgo: 3 * DAY,
    inventory: { files: 398, directories: 64 },
    summary:
      'Four integration tests were racing on a shared Postgres schema. Each suite now gets an isolated schema and the clock is injected, so the suite is stable across 200 local runs.',
  },
  {
    id: 'ses-fieldnotes-sync',
    projectId: 'prj-fieldnotes',
    name: 'Offline sync engine (CRDT)',
    agentName: 'Gemini CLI',
    agentModel: 'gemini-3-pro',
    status: 'disconnected',
    startedAgo: 5 * HOUR + 12 * MINUTE,
    lastEventAgo: 3 * HOUR + 40 * MINUTE,
    inventory: { files: 233, directories: 41 },
  },
  {
    id: 'ses-atlas-vpc',
    projectId: 'prj-atlas',
    name: 'Migrate staging to the new VPC',
    agentName: 'Aider',
    agentModel: 'gpt-5.2',
    status: 'completed',
    startedAgo: 2 * DAY + 3 * HOUR,
    endedAgo: DAY + 20 * HOUR,
    inventory: { files: 87, directories: 12 },
    summary:
      'Staging runs in the new VPC. The NAT gateway move is still pending: AWS refused the allocation (AddressLimitExceeded) and needs a quota increase first.',
  },
  {
    id: 'ses-pixelforge-cache',
    projectId: 'prj-pixelforge',
    name: 'Shader compilation cache',
    agentName: 'OpenCode',
    agentModel: 'claude-sonnet-4.5',
    status: 'active',
    startedAgo: 18 * MINUTE,
    inventory: { files: 150, directories: 29 },
  },
  {
    id: 'ses-orbit-scaffold',
    projectId: 'prj-orbit',
    name: 'Scaffold design tokens',
    agentName: 'Claude Code',
    agentModel: 'claude-sonnet-4.5',
    status: 'active',
    startedAgo: 4 * MINUTE,
  },
];

export function buildSessions(now: number): Session[] {
  return SESSION_SPECS.map((s) => ({
    id: s.id,
    projectId: s.projectId,
    name: s.name,
    agentName: s.agentName,
    agentModel: s.agentModel,
    status: s.status,
    startedAt: now - s.startedAgo,
    endedAt: s.endedAgo !== undefined ? now - s.endedAgo : undefined,
    lastEventAt: s.lastEventAgo !== undefined ? now - s.lastEventAgo : undefined,
    inventory: s.inventory,
    summary: s.summary,
  }));
}
