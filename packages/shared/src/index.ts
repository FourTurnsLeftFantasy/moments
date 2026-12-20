// Shared types. The database schema and deck format land here in later milestones.

export type VideoStatus = 'queued' | 'playing' | 'done' | 'skipped' | 'error';

/**
 * Hosts the app may contact. Rule 5: local only, except the embedded player.
 * Phase 0 test 2 records the hosts the player itself loads and extends this list.
 */
export const LOCAL_HOSTS = ['localhost', '127.0.0.1'] as const;

export * from './deck';
export * from './feedback';
