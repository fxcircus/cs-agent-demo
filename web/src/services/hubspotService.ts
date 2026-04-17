/**
 * Mock HubSpot service — localStorage-only.
 *
 * Production version: OAuth 2.0 against HubSpot, tokens refreshed every 20 min,
 * calls /notes and /tasks endpoints on a Node/Express backend that forwards to
 * the real HubSpot CRM. See /backend/apprunner/server.js in the source project.
 *
 * Demo version: the same public API, backed entirely by localStorage. All
 * methods are async to match the production signature, but none of them hit
 * the network. Seeded with a handful of example notes/tasks on first load so
 * the Notes tab isn't empty.
 */

interface Note {
  id: string;
  content: string;
  category: string;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
}

interface NotesMap {
  [companyId: string]: Note[];
}

const NOTES_KEY = 'demo-hubspot-notes';
const SEEDED_FLAG = 'demo-hubspot-notes-seeded';

const nowIso = () => new Date().toISOString();
const uid = () => `demo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

const seedNotes = (): NotesMap => ({
  // These keys match HubSpotID values assigned in fictional_companies.json.
  'demo-hs-001': [
    {
      id: uid(),
      content: '<h1>QBR Summary — Acme Cloud</h1><p>Discussed <strong>MAU overage</strong> (450k vs 300k contracted). Customer acknowledges growth outpaced forecast. <strong>Next step:</strong> quote true-up for Q2.</p>',
      category: 'ebr',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      createdBy: 'Ellen Ripley',
    },
    {
      id: uid(),
      content: '<p>[task] <strong>Send revised MSA draft</strong> — Priority: High. Due: EOW.</p>',
      category: 'task',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      createdBy: 'Ellen Ripley',
    },
  ],
  'demo-hs-006': [
    {
      id: uid(),
      content: '<h2>Churn risk — Globex</h2><p>MAU trending down 12% MoM for the past 3 months. Engagement score dropping. Schedule exec alignment call.</p>',
      category: 'general',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      createdBy: 'Don Draper',
    },
    {
      id: uid(),
      content: '<p>[task] <strong>Exec alignment call</strong> — Priority: Urgent. Block 30 min with their VP Eng.</p>',
      category: 'task',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      createdBy: 'Don Draper',
    },
  ],
  'demo-hs-003': [
    {
      id: uid(),
      content: '<h2>Renewal prep — Initech</h2><p>Clean account. All metrics in range. Begin renewal conversation 60 days out.</p>',
      category: 'general',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      createdBy: 'Roy Daniel',
    },
  ],
});

const readNotes = (): NotesMap => {
  const raw = localStorage.getItem(NOTES_KEY);
  if (raw) {
    try { return JSON.parse(raw); } catch { /* fall through */ }
  }
  if (!localStorage.getItem(SEEDED_FLAG)) {
    const seeded = seedNotes();
    localStorage.setItem(NOTES_KEY, JSON.stringify(seeded));
    localStorage.setItem(SEEDED_FLAG, '1');
    return seeded;
  }
  return {};
};

const writeNotes = (map: NotesMap) => {
  localStorage.setItem(NOTES_KEY, JSON.stringify(map));
};

class MockHubSpotService {
  async getConnectionStatus() {
    return {
      connected: true,
      accountInfo: {
        accountName: 'Demo Workspace (localStorage)',
        portalId: 'demo-portal',
        connectedAt: nowIso(),
      },
    };
  }

  async initiateConnection() {
    return { url: '/settings', authUrl: '/settings' };
  }

  async handleOAuthCallback(_queryParams: URLSearchParams) {
    return { success: true, accountInfo: { accountName: 'Demo Workspace' } };
  }

  async disconnect() {
    return { success: true };
  }

  async getAllNotes() {
    const map = readNotes();
    const out: { [companyId: string]: { notes: Note[] } } = {};
    for (const [cid, notes] of Object.entries(map)) {
      out[cid] = { notes };
    }
    return out;
  }

  async getNotesForCompany(companyId: string): Promise<{ notes: Note[]; [companyId: string]: any }> {
    const map = readNotes();
    return { notes: map[companyId] ?? [] };
  }

  async createNote(companyId: string, content: string, category: string) {
    const map = readNotes();
    const note: Note = {
      id: uid(),
      content,
      category,
      createdAt: nowIso(),
      updatedAt: nowIso(),
      createdBy: 'Roy Daniel',
    };
    if (!map[companyId]) map[companyId] = [];
    map[companyId].unshift(note);
    writeNotes(map);
    return note;
  }

  async updateNote(noteId: string, content: string, category: string, companyId?: string) {
    const map = readNotes();
    for (const [cid, notes] of Object.entries(map)) {
      if (companyId && cid !== companyId) continue;
      const idx = notes.findIndex(n => n.id === noteId);
      if (idx >= 0) {
        notes[idx] = { ...notes[idx], content, category, updatedAt: nowIso() };
        writeNotes(map);
        return notes[idx];
      }
    }
    throw new Error(`Note ${noteId} not found`);
  }

  async deleteNote(noteId: string, companyId?: string) {
    const map = readNotes();
    for (const [cid, notes] of Object.entries(map)) {
      if (companyId && cid !== companyId) continue;
      const idx = notes.findIndex(n => n.id === noteId);
      if (idx >= 0) {
        notes.splice(idx, 1);
        writeNotes(map);
        return { success: true };
      }
    }
    return { success: false };
  }

  async getTasksForAllCompanies(_csm?: string, companyIds?: string[], _forceRefresh = false) {
    const map = readNotes();
    const out: { [companyId: string]: Note[] } = {};
    const filter = companyIds && companyIds.length > 0 ? new Set(companyIds) : null;
    for (const [cid, notes] of Object.entries(map)) {
      if (filter && !filter.has(cid)) continue;
      const tasks = notes.filter(n => n.category === 'task');
      if (tasks.length > 0) out[cid] = tasks;
    }
    return out;
  }

  clearTasksCache() { /* no-op */ }

  updateTaskInCache(_companyId: string, _taskId: string, _updatedTask?: any) { /* no-op */ }

  async refreshTasksCacheIfNeeded(_csm?: string, _companyIds?: string[]) {
    return false;
  }

  async updateBreachStatus(_companyId: string, _ignoreBreach: boolean) {
    return { success: true };
  }

  isConnected(): boolean { return true; }

  async forceTokenRefresh(): Promise<boolean> { return true; }

  getTokenExpirationInfo(): { expiresAt: Date | null; minutesRemaining: number | null } {
    return { expiresAt: null, minutesRemaining: null };
  }
}

export const hubspotService = new MockHubSpotService();
