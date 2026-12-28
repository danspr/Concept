import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { User, UserPermissions, UserRole } from '../src/types.ts';

const dbPath = path.resolve(process.cwd(), process.env.DATABASE_PATH || './data/kerno.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

export const db = new Database(dbPath);
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'editor', 'viewer')),
      permissions TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      is_env_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT UNIQUE NOT NULL,
      user_agent TEXT NOT NULL DEFAULT '',
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS account_requests (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      display_name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      reason TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved', 'rejected')),
      created_at TEXT NOT NULL,
      reviewed_at TEXT,
      reviewed_by TEXT
    );

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      color TEXT NOT NULL DEFAULT '#2563EB',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      parent_id TEXT REFERENCES folders(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#2563EB',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS notes (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
      category_id TEXT REFERENCES categories(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('note', 'canvas', 'diagram')),
      content TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_by TEXT NOT NULL,
      updated_by TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS share_links (
      id TEXT PRIMARY KEY,
      note_id TEXT NOT NULL REFERENCES notes(id) ON DELETE CASCADE,
      created_by TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT UNIQUE NOT NULL,
      visibility TEXT NOT NULL CHECK(visibility IN ('public', 'private')),
      allowed_usernames TEXT NOT NULL DEFAULT '[]',
      passcode_hash TEXT,
      permission TEXT NOT NULL CHECK(permission IN ('view', 'edit')),
      expires_at TEXT,
      is_active INTEGER NOT NULL DEFAULT 1,
      view_count INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS migrations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source TEXT NOT NULL CHECK(source IN ('notion', 'onenote')),
      workspace_id TEXT REFERENCES workspaces(id) ON DELETE SET NULL,
      workspace_name TEXT NOT NULL,
      file_name TEXT NOT NULL DEFAULT '',
      folders_created INTEGER NOT NULL DEFAULT 0,
      notes_imported INTEGER NOT NULL DEFAULT 0,
      notes_skipped INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('completed', 'partial', 'failed')),
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions(token_hash);
    CREATE INDEX IF NOT EXISTS idx_folders_ws ON folders(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_notes_ws ON notes(workspace_id);
    CREATE INDEX IF NOT EXISTS idx_share_token ON share_links(token);
    CREATE INDEX IF NOT EXISTS idx_migrations_user ON migrations(user_id, created_at DESC);
  `);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  if (!salt || !hex) return false;
  const expected = Buffer.from(hex, 'hex');
  const actual = crypto.scryptSync(password, salt, 64);
  if (expected.length !== actual.length) return false;
  return crypto.timingSafeEqual(expected, actual);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function defaultPermissionsForRole(role: UserRole): UserPermissions {
  if (role === 'admin') {
    return { canCreateWorkspace: true, canSharePublic: true, canManageTags: true };
  }
  if (role === 'editor') {
    return { canCreateWorkspace: true, canSharePublic: true, canManageTags: true };
  }
  return { canCreateWorkspace: false, canSharePublic: false, canManageTags: false };
}

export interface DbUserRow {
  id: string;
  username: string;
  display_name: string;
  password_hash: string;
  role: UserRole;
  permissions: string;
  is_active: number;
  is_env_admin: number;
  created_at: string;
  updated_at: string;
}

export function isEnvAdminConfigured(): boolean {
  return Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD);
}

export function getPrimaryLocalAdminId(): string | null {
  if (isEnvAdminConfigured()) {
    const envUser = process.env.ADMIN_USERNAME!.trim().toLowerCase();
    const row = db
      .prepare('SELECT id FROM users WHERE username = ? AND is_env_admin = 1 AND is_active = 1 LIMIT 1')
      .get(envUser) as { id: string } | undefined;
    return row?.id ?? null;
  }
  const envRow = db
    .prepare('SELECT id FROM users WHERE is_env_admin = 1 AND is_active = 1 ORDER BY created_at ASC, rowid ASC LIMIT 1')
    .get() as { id: string } | undefined;
  if (envRow) return envRow.id;
  const firstAdmin = db
    .prepare(`SELECT id FROM users WHERE role = 'admin' AND is_active = 1 ORDER BY created_at ASC, rowid ASC LIMIT 1`)
    .get() as { id: string } | undefined;
  return firstAdmin?.id ?? null;
}

export function mapUserRow(row: DbUserRow): User {
  let perms: UserPermissions;
  try {
    perms = JSON.parse(row.permissions) as UserPermissions;
  } catch {
    perms = defaultPermissionsForRole(row.role);
  }
  const primaryLocalAdminId = getPrimaryLocalAdminId();
  return {
    id: row.id,
    username: row.username,
    displayName: row.display_name,
    role: row.role,
    permissions: perms,
    isActive: row.is_active === 1,
    isEnvAdmin: row.is_env_admin === 1,
    isLocalAdmin: Boolean(primaryLocalAdminId && row.id === primaryLocalAdminId),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function syncEnvAdmin(): void {
  const envUser = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const envPass = process.env.ADMIN_PASSWORD;
  if (!envUser || !envPass) {
    return;
  }

  // Ensure only the currently configured env username holds is_env_admin
  db.prepare('UPDATE users SET is_env_admin = 0 WHERE username != ? AND is_env_admin = 1').run(envUser);

  const now = new Date().toISOString();
  const existing = db.prepare('SELECT * FROM users WHERE username = ?').get(envUser) as DbUserRow | undefined;
  const passHash = hashPassword(envPass);
  const perms = JSON.stringify(defaultPermissionsForRole('admin'));

  if (existing) {
    db.prepare(
      `UPDATE users SET password_hash = ?, role = 'admin', permissions = ?, is_active = 1, is_env_admin = 1, updated_at = ? WHERE id = ?`
    ).run(passHash, perms, now, existing.id);
  } else {
    const id = crypto.randomUUID();
    db.prepare(
      `INSERT INTO users (id, username, display_name, password_hash, role, permissions, is_active, is_env_admin, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'admin', ?, 1, 1, ?, ?)`
    ).run(id, envUser, 'Local Admin', passHash, perms, now, now);
  }
}

export function seedStarterWorkspaceIfEmpty(userId: string): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM workspaces WHERE owner_id = ?').get(userId) as { cnt: number };
  if (countRow.cnt > 0) return;

  const now = new Date().toISOString();
  const wsId = crypto.randomUUID();
  const folderId = crypto.randomUUID();
  const subFolderId = crypto.randomUUID();
  const catArchId = crypto.randomUUID();
  const catNotesId = crypto.randomUUID();

  db.prepare(
    `INSERT INTO workspaces (id, owner_id, name, description, color, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(wsId, userId, 'Personal Studio', 'Primary workspace for notes, sketches, and architecture diagrams.', '#2563EB', now, now);

  db.prepare(
    `INSERT INTO folders (id, workspace_id, parent_id, name, sort_order, created_at, updated_at) VALUES (?, ?, NULL, ?, 0, ?, ?)`
  ).run(folderId, wsId, 'Getting Started', now, now);

  db.prepare(
    `INSERT INTO folders (id, workspace_id, parent_id, name, sort_order, created_at, updated_at) VALUES (?, ?, ?, ?, 0, ?, ?)`
  ).run(subFolderId, wsId, folderId, 'Architecture & Flows', now, now);

  db.prepare(`INSERT INTO categories (id, workspace_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    catNotesId,
    wsId,
    'Knowledge Base',
    '#2563EB',
    now
  );
  db.prepare(`INSERT INTO categories (id, workspace_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)`).run(
    catArchId,
    wsId,
    'System Design',
    '#0D9488',
    now
  );

  for (const tagName of ['guide', 'architecture', 'offline-first']) {
    db.prepare(`INSERT INTO tags (id, workspace_id, name, created_at) VALUES (?, ?, ?, ?)`).run(
      crypto.randomUUID(),
      wsId,
      tagName,
      now
    );
  }

  const welcomeMarkdown = `# Welcome to Concept

Concept brings **Markdown Notes**, **Hand-Drawn Canvases**, and **Structured Diagrams** together into one offline-ready workspace.

## Core Capabilities

- **Preview First**: Documents open in clean reading mode by default. Click **Edit** whenever you want to make changes.
- **Backlinking**: Link any note, canvas, or diagram using double brackets like [[System Sketch]] or [[Sync Architecture]].
- **Drag & Drop Organization**: Reorder items or drag notes across folders and subfolders in the sidebar.
- **Real-Time & Offline Sync**: Changes auto-save to SQLite and synchronize live across connected devices.

## Quick Reference

| Mode | Purpose | Shortcut |
| --- | --- | --- |
| Markdown Note | Docs, wikis, meeting logs | \`[[Note Title]]\` |
| Sketch Canvas | Freehand wireframes & ideation | Hand-drawn vectors |
| Flow Diagram | Flowcharts & system maps | Orthogonal connectors |

> Try clicking [[System Sketch]] or [[Sync Architecture]] above to jump straight to linked visual items.
`;

  const sampleCanvas = JSON.stringify({
    elements: [
      {
        id: 'el-1',
        type: 'rect',
        x: 110,
        y: 90,
        width: 220,
        height: 110,
        strokeColor: '#0f172a',
        fillColor: '#dbeafe',
        strokeWidth: 2,
        roughness: 1.4,
        opacity: 1,
        text: 'Client PWA\n(Offline IndexedDB)',
        fontSize: 16,
        seed: 101,
      },
      {
        id: 'el-2',
        type: 'diamond',
        x: 410,
        y: 85,
        width: 170,
        height: 120,
        strokeColor: '#1d4ed8',
        fillColor: '#eff6ff',
        strokeWidth: 2,
        roughness: 1.4,
        opacity: 1,
        text: 'WS Sync\nBridge',
        fontSize: 15,
        seed: 202,
      },
      {
        id: 'el-3',
        type: 'ellipse',
        x: 660,
        y: 95,
        width: 190,
        height: 100,
        strokeColor: '#0f766e',
        fillColor: '#ccfbf1',
        strokeWidth: 2,
        roughness: 1.4,
        opacity: 1,
        text: 'SQLite Store',
        fontSize: 16,
        seed: 303,
      },
      {
        id: 'el-4',
        type: 'arrow',
        x: 335,
        y: 145,
        width: 70,
        height: 0,
        strokeColor: '#334155',
        fillColor: 'transparent',
        strokeWidth: 2,
        roughness: 1.2,
        opacity: 1,
        seed: 404,
      },
      {
        id: 'el-5',
        type: 'arrow',
        x: 585,
        y: 145,
        width: 70,
        height: 0,
        strokeColor: '#334155',
        fillColor: 'transparent',
        strokeWidth: 2,
        roughness: 1.2,
        opacity: 1,
        seed: 505,
      },
      {
        id: 'el-6',
        type: 'sticky',
        x: 240,
        y: 260,
        width: 240,
        height: 110,
        strokeColor: '#ca8a04',
        fillColor: '#fef9c3',
        strokeWidth: 1.5,
        roughness: 1.1,
        opacity: 1,
        text: 'Click "Edit" in the top bar to draw, add shapes, or sketch freely.',
        fontSize: 14,
        seed: 606,
      },
    ],
  });

  const sampleDiagram = JSON.stringify({
    nodes: [
      {
        id: 'n-1',
        shape: 'rounded',
        x: 80,
        y: 140,
        width: 170,
        height: 68,
        label: 'Browser / PWA',
        fillColor: '#eff6ff',
        strokeColor: '#2563eb',
        textColor: '#0f172a',
        fontSize: 14,
      },
      {
        id: 'n-2',
        shape: 'diamond',
        x: 330,
        y: 124,
        width: 160,
        height: 100,
        label: 'Online?',
        fillColor: '#fefce8',
        strokeColor: '#ca8a04',
        textColor: '#0f172a',
        fontSize: 14,
      },
      {
        id: 'n-3',
        shape: 'rect',
        x: 580,
        y: 64,
        width: 190,
        height: 70,
        label: 'WebSocket Broadcast',
        fillColor: '#f0fdf4',
        strokeColor: '#16a34a',
        textColor: '#0f172a',
        fontSize: 14,
      },
      {
        id: 'n-4',
        shape: 'cylinder',
        x: 580,
        y: 214,
        width: 190,
        height: 78,
        label: 'IndexedDB Queue',
        fillColor: '#f8fafc',
        strokeColor: '#475569',
        textColor: '#0f172a',
        fontSize: 14,
      },
    ],
    edges: [
      {
        id: 'e-1',
        sourceId: 'n-1',
        targetId: 'n-2',
        sourcePort: 'right',
        targetPort: 'left',
        label: 'Save',
        routing: 'orthogonal',
        strokeColor: '#334155',
        strokeWidth: 2,
        arrowEnd: true,
      },
      {
        id: 'e-2',
        sourceId: 'n-2',
        targetId: 'n-3',
        sourcePort: 'top',
        targetPort: 'left',
        label: 'Yes',
        routing: 'orthogonal',
        strokeColor: '#16a34a',
        strokeWidth: 2,
        arrowEnd: true,
      },
      {
        id: 'e-3',
        sourceId: 'n-2',
        targetId: 'n-4',
        sourcePort: 'bottom',
        targetPort: 'left',
        label: 'Offline',
        routing: 'orthogonal',
        strokeColor: '#d97706',
        strokeWidth: 2,
        dashed: true,
        arrowEnd: true,
      },
    ],
  });

  const insertNote = db.prepare(
    `INSERT INTO notes (id, workspace_id, folder_id, category_id, title, type, content, tags_json, sort_order, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  insertNote.run(
    crypto.randomUUID(),
    wsId,
    folderId,
    catNotesId,
    'Welcome to Concept',
    'note',
    welcomeMarkdown,
    JSON.stringify(['guide', 'offline-first']),
    0,
    userId,
    userId,
    now,
    now
  );

  insertNote.run(
    crypto.randomUUID(),
    wsId,
    subFolderId,
    catArchId,
    'System Sketch',
    'canvas',
    sampleCanvas,
    JSON.stringify(['architecture']),
    0,
    userId,
    userId,
    now,
    now
  );

  insertNote.run(
    crypto.randomUUID(),
    wsId,
    subFolderId,
    catArchId,
    'Sync Architecture',
    'diagram',
    sampleDiagram,
    JSON.stringify(['architecture', 'offline-first']),
    1,
    userId,
    userId,
    now,
    now
  );
}
