import { describe, expect, it } from 'vitest';
import {
  ContractError,
  EVENT_TYPES,
  parseEvent,
  parseReplay,
  parseSession,
  parseSnapshot,
  parseSocketMessage,
  parseTask,
} from '../contracts';
import { buildMockUniverse } from '@/data/mock/build';

const NOW = 1_760_000_000_000;

const event = (seq: number, extra: Record<string, unknown> = {}) => ({
  id: `evt-${seq}`,
  seq,
  at: NOW + seq,
  type: 'progress',
  sessionId: 'ses-1',
  taskId: 'tsk-1',
  message: `event ${seq}`,
  meta: { progress: 0.5, nested: { ignored: true }, path: 'a.ts' },
  ...extra,
});

describe('contract parsers', () => {
  it('round-trips the mock universe through the live contract', () => {
    const u = buildMockUniverse(NOW);
    const raw = {
      generatedAt: NOW,
      lastSeq: u.lastSeq,
      projects: u.projects,
      sessions: u.sessions,
      tasks: u.tasks,
      fileChanges: u.fileChanges,
      toolActivity: u.toolActivity,
      events: u.events,
    };
    const parsed = parseSnapshot(raw);
    expect(parsed.mode).toBe('live');
    expect(parsed.projects).toEqual(u.projects);
    expect(parsed.sessions).toEqual(u.sessions);
    expect(parsed.tasks).toEqual(u.tasks);
    expect(parsed.events).toEqual(u.events);
  });

  it('applies safe defaults and drops unknown meta values', () => {
    const s = parseSession({ id: 's', projectId: 'p', name: 'n', startedAt: 1, status: 'bogus', inventory: { files: 12 } });
    expect(s.status).toBe('idle');
    expect(s.agentName).toBe('Unknown agent');
    expect(s.inventory).toEqual({ files: 12, directories: 0 });

    const t = parseTask({ id: 't', sessionId: 's', projectId: 'p', title: 'T', errors: [{ at: 5, message: 'boom' }] });
    expect(t.status).toBe('planned');
    expect(t.size).toBe('small');
    expect(t.errors[0]!.id).toContain('err');

    const e = parseEvent(event(7));
    expect(e.meta).toEqual({ progress: 0.5, path: 'a.ts' });
    expect(e.id).toBe('evt-7');
    expect(parseEvent(event(8, { id: undefined })).id).toBe('evt-8');
    expect(parseEvent(event(9, { message: undefined })).message).toBe('');
  });

  it('rejects malformed payloads with a precise path', () => {
    expect(() => parseSnapshot(null)).toThrow(ContractError);
    expect(() => parseSnapshot({ sessions: {} })).toThrow(/sessions: expected an array/);
    expect(() => parseSnapshot({ sessions: [{ id: 'x' }] })).toThrow(/sessions\[0\]: expected projectId/);
    expect(() => parseEvent(event(1, { type: 'exploded' }))).toThrow(/expected type/);
    expect(() => parseEvent(event(1, { seq: '1' }))).toThrow(/expected seq/);
    expect(() => parseTask({ id: 't', sessionId: 's', projectId: 'p', title: 'T', errors: [{ at: 'x', message: 'm' }] })).toThrow(/errors\[0\]: expected at/);
    for (const type of EVENT_TYPES) expect(() => parseEvent(event(1, { type }))).not.toThrow();
  });

  it('accepts single events, arrays, envelopes and entity upserts', () => {
    const single = parseSocketMessage(event(1));
    expect(single.kind).toBe('events');
    expect(single.kind === 'events' && single.events).toHaveLength(1);

    const many = parseSocketMessage([event(1), event(2)]);
    expect(many.kind === 'events' && many.events.map((e) => e.seq)).toEqual([1, 2]);

    const envelope = parseSocketMessage({ events: [event(3)] });
    expect(envelope.kind === 'events' && envelope.events[0]!.seq).toBe(3);

    const entities = parseSocketMessage({ entities: { sessions: [{ id: 's', projectId: 'p', name: 'n', startedAt: 1 }] } });
    expect(entities.kind).toBe('entities');
    expect(entities.kind === 'entities' && entities.entities.sessions?.[0]!.id).toBe('s');

    expect(() => parseSocketMessage({ hello: 'world' })).toThrow(ContractError);
    expect(() => parseSocketMessage(42)).toThrow(ContractError);
    expect(() => parseSocketMessage({ entities: 'nope' })).toThrow(ContractError);
  });

  it('parses replay responses', () => {
    expect(parseReplay([event(1)])).toHaveLength(1);
    expect(parseReplay({ events: [event(1), event(2)] })).toHaveLength(2);
    expect(() => parseReplay({ nope: true })).toThrow(ContractError);
  });
});
