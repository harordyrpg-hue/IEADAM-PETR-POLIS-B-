import { TeamNote, User } from '../types.js';

/**
 * Checks if a note should be visible to a given authenticated user:
 * - General notes (isPrivate !== true): visible to everyone.
 * - Private notes (isPrivate === true): visible ONLY to the author and tagged users.
 */
export function isNoteVisibleToUser(note: TeamNote, user?: User | null): boolean {
  if (!note.isPrivate) return true;
  if (!user) return false;

  const userIds = new Set<string>(
    [user.uid, user.id].filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
  );
  if (note.authorUid && userIds.has(note.authorUid)) return true;

  if (Array.isArray(note.targetUids) && note.targetUids.some((id) => userIds.has(id))) {
    return true;
  }

  const userNameLower = user.name?.trim().toLowerCase();
  if (
    userNameLower &&
    Array.isArray(note.targetNames) &&
    note.targetNames.some((n) => n?.trim().toLowerCase() === userNameLower)
  ) {
    return true;
  }

  return false;
}

export function sortNotesPinnedFirst(notes: TeamNote[]): TeamNote[] {
  return [...notes].sort((a, b) => {
    const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    if (pinDiff !== 0) return pinDiff;
    return String(b.updatedAt || b.createdAt || '').localeCompare(
      String(a.updatedAt || a.createdAt || '')
    );
  });
}

export function formatShortNoteDate(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}
