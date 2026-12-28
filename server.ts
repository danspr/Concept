import cookieParser from 'cookie-parser';
import dotenv from 'dotenv';
import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import {
  attachAuth,
  clearSessionCookie,
  createSession,
  parseCookiesHeader,
  requireAuth,
  requireLocalAdmin,
  resolveSessionUser,
  SESSION_COOKIE_NAME,
  setSessionCookie,
  verifyCsrf,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  db,
  defaultPermissionsForRole,
  getPrimaryLocalAdminId,
  hashPassword,
  initDatabase,
  mapUserRow,
  seedStarterWorkspaceIfEmpty,
  syncEnvAdmin,
  verifyPassword,
  type DbUserRow,
} from './server/db.ts';
import type { ItemType, SyncEvent, UserPermissions, UserRole } from './src/types.ts';

dotenv.config();

initDatabase();
syncEnvAdmin();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '10mb' }));
app.use(cookieParser());
app.use(attachAuth);
app.use('/api', verifyCsrf);

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  let pathname = '';
  try {
    pathname = new URL(req.url || '/', 'http://localhost').pathname;
  } catch {
    socket.destroy();
    return;
  }
  if (pathname === '/ws') {
    wss.handleUpgrade(req, socket, head, (ws) => {
      wss.emit('connection', ws, req);
    });
  }
});

interface ClientSocket extends WebSocket {
  userId?: string;
  username?: string;
  clientId?: string;
  isAlive?: boolean;
}

const userSockets = new Map<string, Set<ClientSocket>>();

function broadcastToUser(userId: string, event: SyncEvent, excludeClientId?: string): void {
  const sockets = userSockets.get(userId);
  if (!sockets) return;
  const payload = JSON.stringify(event);
  for (const sock of sockets) {
    if (sock.readyState === WebSocket.OPEN) {
      if (excludeClientId && sock.clientId === excludeClientId) continue;
      sock.send(payload);
    }
  }
}

wss.on('connection', (ws: ClientSocket, req) => {
  const cookies = parseCookiesHeader(req.headers.cookie);
  const resolved = resolveSessionUser(cookies[SESSION_COOKIE_NAME]);
  if (!resolved) {
    ws.close(4001, 'Unauthorized');
    return;
  }

  const reqUrl = new URL(req.url || '/ws', 'http://localhost');
  const clientId = reqUrl.searchParams.get('clientId') || crypto.randomUUID();

  ws.userId = resolved.user.id;
  ws.username = resolved.user.username;
  ws.clientId = clientId;
  ws.isAlive = true;

  let set = userSockets.get(resolved.user.id);
  if (!set) {
    set = new Set();
    userSockets.set(resolved.user.id, set);
  }
  set.add(ws);

  ws.on('pong', () => {
    ws.isAlive = true;
  });

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as { type?: string; payload?: unknown };
      if (msg.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
      }
    } catch {
      // ignore malformed messages
    }
  });

  ws.on('close', () => {
    const s = userSockets.get(resolved.user.id);
    if (s) {
      s.delete(ws);
      if (s.size === 0) userSockets.delete(resolved.user.id);
    }
  });
});

const heartbeat = setInterval(() => {
  for (const client of wss.clients as Set<ClientSocket>) {
    if (client.isAlive === false) {
      client.terminate();
      continue;
    }
    client.isAlive = false;
    client.ping();
  }
}, 30000);

wss.on('close', () => clearInterval(heartbeat));

function normalizeUsername(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '');
}

function hasAnyAdmin(): boolean {
  const row = db.prepare(`SELECT COUNT(*) as cnt FROM users WHERE role = 'admin' AND is_active = 1`).get() as {
    cnt: number;
  };
  return row.cnt > 0;
}

// ---------- AUTH ROUTES ----------

app.get('/api/auth/status', (_req, res) => {
  const envConfigured = Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD);
  const needsAdminSetup = !envConfigured && !hasAnyAdmin();
  res.json({ needsAdminSetup, envConfigured });
});

app.post('/api/auth/setup-admin', (req: AuthenticatedRequest, res) => {
  const envConfigured = Boolean(process.env.ADMIN_USERNAME?.trim() && process.env.ADMIN_PASSWORD);
  if (envConfigured || hasAnyAdmin()) {
    res.status(403).json({ error: 'Local admin is already configured' });
    return;
  }

  const username = normalizeUsername(req.body?.username);
  const displayName = typeof req.body?.displayName === 'string' && req.body.displayName.trim()
    ? req.body.displayName.trim().slice(0, 64)
    : 'Local Admin';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (username.length < 3 || password.length < 6) {
    res.status(400).json({ error: 'Username must be >= 3 chars and password >= 6 chars' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passHash = hashPassword(password);
  const perms = JSON.stringify(defaultPermissionsForRole('admin'));

  db.prepare(
    `INSERT INTO users (id, username, display_name, password_hash, role, permissions, is_active, is_env_admin, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'admin', ?, 1, 0, ?, ?)`
  ).run(id, username, displayName, passHash, perms, now, now);

  seedStarterWorkspaceIfEmpty(id);

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow;
  const user = mapUserRow(row);
  const { rawToken, expiresAt } = createSession(user.id, req.get('User-Agent') || '');
  setSessionCookie(res, rawToken, expiresAt);
  res.status(201).json({ user });
});

app.post('/api/auth/login', (req: AuthenticatedRequest, res) => {
  const username = normalizeUsername(req.body?.username);
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!username || !password) {
    res.status(400).json({ error: 'Username and password are required' });
    return;
  }

  const row = db.prepare('SELECT * FROM users WHERE username = ?').get(username) as DbUserRow | undefined;
  if (!row) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  if (row.is_active !== 1) {
    res.status(403).json({ error: 'This account is suspended. Contact your administrator.' });
    return;
  }

  // If this is the env-configured admin, allow direct env password check as well
  const envUser = process.env.ADMIN_USERNAME?.trim().toLowerCase();
  const envPass = process.env.ADMIN_PASSWORD;
  let valid = false;
  if (envUser && envPass && username === envUser) {
    const a = crypto.createHash('sha256').update(password).digest();
    const b = crypto.createHash('sha256').update(envPass).digest();
    valid = crypto.timingSafeEqual(a, b);
  } else {
    valid = verifyPassword(password, row.password_hash);
  }

  if (!valid) {
    res.status(401).json({ error: 'Invalid username or password' });
    return;
  }

  seedStarterWorkspaceIfEmpty(row.id);

  const user = mapUserRow(row);
  const { rawToken, expiresAt } = createSession(user.id, req.get('User-Agent') || '');
  setSessionCookie(res, rawToken, expiresAt);
  res.json({ user });
});

app.post('/api/auth/request-account', (req, res) => {
  const username = normalizeUsername(req.body?.username);
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 64) : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : '';

  if (username.length < 3 || !displayName || password.length < 6) {
    res.status(400).json({ error: 'Provide a valid username (3+ chars), display name, and password (6+ chars).' });
    return;
  }

  const existingUser = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existingUser) {
    res.status(409).json({ error: 'That username is already taken.' });
    return;
  }

  const existingReq = db.prepare('SELECT id, status FROM account_requests WHERE username = ?').get(username) as
    | { id: string; status: string }
    | undefined;
  if (existingReq && existingReq.status === 'pending') {
    res.status(409).json({ error: 'An account request for this username is already pending admin approval.' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passHash = hashPassword(password);

  if (existingReq) {
    db.prepare(
      `UPDATE account_requests SET display_name = ?, password_hash = ?, reason = ?, status = 'pending', created_at = ?, reviewed_at = NULL, reviewed_by = NULL WHERE id = ?`
    ).run(displayName, passHash, reason, now, existingReq.id);
  } else {
    db.prepare(
      `INSERT INTO account_requests (id, username, display_name, password_hash, reason, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'pending', ?)`
    ).run(id, username, displayName, passHash, reason, now);
  }

  res.status(201).json({ message: 'Account request submitted. An administrator must approve it before you can sign in.' });
});

app.get('/api/auth/me', (req: AuthenticatedRequest, res) => {
  if (!req.user) {
    res.status(401).json({ error: 'Not authenticated' });
    return;
  }
  res.json({ user: req.user });
});

app.post('/api/auth/logout', (req: AuthenticatedRequest, res) => {
  if (req.sessionId) {
    db.prepare('DELETE FROM sessions WHERE id = ?').run(req.sessionId);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.patch('/api/auth/profile', requireAuth, (req: AuthenticatedRequest, res) => {
  const rawName = req.body?.displayName;
  const displayName = typeof rawName === 'string' ? rawName.trim() : '';

  if (!displayName || displayName.length > 64) {
    res.status(400).json({ error: 'Display name must be between 1 and 64 characters.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?').run(
    displayName,
    now,
    req.user!.id
  );

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as DbUserRow | undefined;
  if (!row) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  res.json({ user: mapUserRow(row) });
});

app.post('/api/auth/change-password', requireAuth, (req: AuthenticatedRequest, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: 'Current password and new password are required.' });
    return;
  }

  if (newPassword.length < 6 || newPassword.length > 128) {
    res.status(400).json({ error: 'New password must be between 6 and 128 characters.' });
    return;
  }

  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id) as DbUserRow | undefined;
  if (!row || row.is_active !== 1) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  if (row.is_env_admin === 1) {
    res.status(403).json({
      error: 'This administrator password is managed by server environment configuration.',
    });
    return;
  }

  if (!verifyPassword(currentPassword, row.password_hash)) {
    res.status(401).json({ error: 'Current password is incorrect.' });
    return;
  }

  const now = new Date().toISOString();
  const nextHash = hashPassword(newPassword);
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    nextHash,
    now,
    row.id
  );

  // Revoke any other active sessions after password change while keeping the current session signed in
  if (req.sessionId) {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(row.id, req.sessionId);
  }

  res.json({ ok: true });
});

// Registered usernames list for private share autocomplete
app.get('/api/users/directory', requireAuth, (_req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare('SELECT username, display_name, role FROM users WHERE is_active = 1 ORDER BY username ASC')
    .all() as Array<{ username: string; display_name: string; role: UserRole }>;
  res.json({
    users: rows.map((r) => ({ username: r.username, displayName: r.display_name, role: r.role })),
  });
});

// ---------- LOCAL ADMIN USER MANAGEMENT ROUTES ----------

app.get('/api/admin/users', requireLocalAdmin, (_req, res) => {
  const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all() as DbUserRow[];
  res.json({ users: rows.map(mapUserRow) });
});

app.post('/api/admin/users', requireLocalAdmin, (req: AuthenticatedRequest, res) => {
  const username = normalizeUsername(req.body?.username);
  const displayName = typeof req.body?.displayName === 'string' ? req.body.displayName.trim().slice(0, 64) : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const role: UserRole =
    req.body?.role === 'admin' || req.body?.role === 'viewer' ? req.body.role : 'editor';

  if (username.length < 3 || !displayName || password.length < 6 || password.length > 128) {
    res.status(400).json({ error: 'Username (3+ chars), display name, and password (6–128 chars) are required' });
    return;
  }

  const existing = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
  if (existing) {
    res.status(409).json({ error: 'Username already exists' });
    return;
  }

  const permissions: UserPermissions = req.body?.permissions
    ? {
        canCreateWorkspace: Boolean(req.body.permissions.canCreateWorkspace),
        canSharePublic: Boolean(req.body.permissions.canSharePublic),
        canManageTags: Boolean(req.body.permissions.canManageTags),
      }
    : defaultPermissionsForRole(role);

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  const passHash = hashPassword(password);

  db.prepare(
    `INSERT INTO users (id, username, display_name, password_hash, role, permissions, is_active, is_env_admin, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
  ).run(id, username, displayName, passHash, role, JSON.stringify(permissions), now, now);

  seedStarterWorkspaceIfEmpty(id);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow;
  res.status(201).json({ user: mapUserRow(row) });
});

app.patch('/api/admin/users/:id', requireLocalAdmin, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }

  const isTargetLocalAdmin = existing.id === getPrimaryLocalAdminId();

  if ((existing.is_env_admin === 1 || isTargetLocalAdmin) && req.body?.isActive === false) {
    res.status(400).json({ error: 'Cannot suspend the local administrator account' });
    return;
  }

  if (isTargetLocalAdmin && typeof req.body?.role === 'string' && req.body.role !== 'admin') {
    res.status(400).json({ error: 'Cannot demote the local administrator account' });
    return;
  }

  const role: UserRole =
    req.body?.role === 'admin' || req.body?.role === 'editor' || req.body?.role === 'viewer'
      ? req.body.role
      : existing.role;

  const permissions: UserPermissions = req.body?.permissions
    ? {
        canCreateWorkspace: Boolean(req.body.permissions.canCreateWorkspace),
        canSharePublic: Boolean(req.body.permissions.canSharePublic),
        canManageTags: Boolean(req.body.permissions.canManageTags),
      }
    : JSON.parse(existing.permissions);

  const isActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : existing.is_active;
  const displayName =
    typeof req.body?.displayName === 'string' && req.body.displayName.trim()
      ? req.body.displayName.trim().slice(0, 64)
      : existing.display_name;

  const hasNewPassword = typeof req.body?.newPassword === 'string' && req.body.newPassword.length > 0;
  if (hasNewPassword) {
    if (existing.is_env_admin === 1) {
      res.status(403).json({ error: 'The environment-configured local admin password cannot be changed here' });
      return;
    }
    if (req.body.newPassword.length < 6 || req.body.newPassword.length > 128) {
      res.status(400).json({ error: 'New password must be between 6 and 128 characters' });
      return;
    }
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE users SET display_name = ?, role = ?, permissions = ?, is_active = ?, updated_at = ? WHERE id = ?`
  ).run(displayName, role, JSON.stringify(permissions), isActive, now, id);

  if (hasNewPassword) {
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hashPassword(req.body.newPassword), id);
    if (id !== req.user!.id) {
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
    } else if (req.sessionId) {
      db.prepare('DELETE FROM sessions WHERE user_id = ? AND id != ?').run(id, req.sessionId);
    }
  }

  if (isActive === 0) {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(id);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(id) as DbUserRow;
  res.json({ user: mapUserRow(updated) });
});

app.delete('/api/admin/users/:id', requireLocalAdmin, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (id === req.user!.id) {
    res.status(400).json({ error: 'You cannot delete your own account while logged in' });
    return;
  }
  const existing = db.prepare('SELECT id, is_env_admin FROM users WHERE id = ?').get(id) as
    | { id: string; is_env_admin: number }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'User not found' });
    return;
  }
  if (existing.is_env_admin === 1 || existing.id === getPrimaryLocalAdminId()) {
    res.status(400).json({ error: 'Cannot delete the local administrator account' });
    return;
  }
  db.prepare('DELETE FROM users WHERE id = ?').run(id);
  res.json({ ok: true });
});

app.get('/api/admin/requests', requireLocalAdmin, (_req, res) => {
  const rows = db.prepare('SELECT id, username, display_name, reason, status, created_at, reviewed_at, reviewed_by FROM account_requests ORDER BY created_at DESC').all() as Array<{
    id: string;
    username: string;
    display_name: string;
    reason: string;
    status: 'pending' | 'approved' | 'rejected';
    created_at: string;
    reviewed_at: string | null;
    reviewed_by: string | null;
  }>;
  res.json({
    requests: rows.map((r) => ({
      id: r.id,
      username: r.username,
      displayName: r.display_name,
      reason: r.reason,
      status: r.status,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at,
      reviewedBy: r.reviewed_by,
    })),
  });
});

app.post('/api/admin/requests/:id/approve', requireLocalAdmin, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const reqRow = db.prepare('SELECT * FROM account_requests WHERE id = ?').get(id) as
    | {
        id: string;
        username: string;
        display_name: string;
        password_hash: string;
        status: string;
      }
    | undefined;

  if (!reqRow) {
    res.status(404).json({ error: 'Request not found' });
    return;
  }
  if (reqRow.status !== 'pending') {
    res.status(400).json({ error: 'Request already reviewed' });
    return;
  }

  const role: UserRole =
    req.body?.role === 'admin' || req.body?.role === 'viewer' ? req.body.role : 'editor';
  const permissions: UserPermissions = req.body?.permissions
    ? {
        canCreateWorkspace: Boolean(req.body.permissions.canCreateWorkspace),
        canSharePublic: Boolean(req.body.permissions.canSharePublic),
        canManageTags: Boolean(req.body.permissions.canManageTags),
      }
    : defaultPermissionsForRole(role);

  const now = new Date().toISOString();
  const userId = crypto.randomUUID();

  db.transaction(() => {
    db.prepare(
      `INSERT INTO users (id, username, display_name, password_hash, role, permissions, is_active, is_env_admin, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
    ).run(userId, reqRow.username, reqRow.display_name, reqRow.password_hash, role, JSON.stringify(permissions), now, now);

    db.prepare(
      `UPDATE account_requests SET status = 'approved', reviewed_at = ?, reviewed_by = ? WHERE id = ?`
    ).run(now, req.user!.username, id);
  })();

  seedStarterWorkspaceIfEmpty(userId);
  const newUserRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId) as DbUserRow;
  res.json({ user: mapUserRow(newUserRow) });
});

app.post('/api/admin/requests/:id/reject', requireLocalAdmin, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const now = new Date().toISOString();
  const result = db
    .prepare(`UPDATE account_requests SET status = 'rejected', reviewed_at = ?, reviewed_by = ? WHERE id = ? AND status = 'pending'`)
    .run(now, req.user!.username, id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Pending request not found' });
    return;
  }
  res.json({ ok: true });
});

// ---------- WORKSPACE & CONTENT HELPERS ----------

function assertWorkspaceOwner(workspaceId: string, userId: string): boolean {
  const row = db.prepare('SELECT id FROM workspaces WHERE id = ? AND owner_id = ?').get(workspaceId, userId);
  return Boolean(row);
}

function mapNoteRow(r: {
  id: string;
  workspace_id: string;
  folder_id: string | null;
  category_id: string | null;
  title: string;
  type: ItemType;
  content: string;
  tags_json: string;
  sort_order: number;
  created_by: string;
  updated_by: string;
  created_at: string;
  updated_at: string;
}) {
  let tags: string[] = [];
  try {
    tags = JSON.parse(r.tags_json) as string[];
  } catch {
    tags = [];
  }
  return {
    id: r.id,
    workspaceId: r.workspace_id,
    folderId: r.folder_id,
    categoryId: r.category_id,
    title: r.title,
    type: r.type,
    content: r.content,
    tags,
    sortOrder: r.sort_order,
    createdBy: r.created_by,
    updatedBy: r.updated_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ---------- FULL SYNC SNAPSHOT ----------

app.get('/api/sync/snapshot', requireAuth, (req: AuthenticatedRequest, res) => {
  const userId = req.user!.id;
  const workspaces = db
    .prepare('SELECT * FROM workspaces WHERE owner_id = ? ORDER BY created_at ASC')
    .all(userId) as Array<{
    id: string;
    owner_id: string;
    name: string;
    description: string;
    color: string;
    created_at: string;
    updated_at: string;
  }>;

  const wsIds = workspaces.map((w) => w.id);
  if (wsIds.length === 0) {
    res.json({ workspaces: [], folders: [], notes: [], categories: [], tags: [] });
    return;
  }

  const placeholders = wsIds.map(() => '?').join(',');

  const folders = db
    .prepare(`SELECT * FROM folders WHERE workspace_id IN (${placeholders}) ORDER BY sort_order ASC, created_at ASC`)
    .all(...wsIds) as Array<{
    id: string;
    workspace_id: string;
    parent_id: string | null;
    name: string;
    sort_order: number;
    created_at: string;
    updated_at: string;
  }>;

  const notes = db
    .prepare(`SELECT * FROM notes WHERE workspace_id IN (${placeholders}) ORDER BY sort_order ASC, updated_at DESC`)
    .all(...wsIds) as Array<Parameters<typeof mapNoteRow>[0]>;

  const categories = db
    .prepare(`SELECT * FROM categories WHERE workspace_id IN (${placeholders}) ORDER BY name ASC`)
    .all(...wsIds) as Array<{
    id: string;
    workspace_id: string;
    name: string;
    color: string;
    created_at: string;
  }>;

  const tags = db
    .prepare(`SELECT * FROM tags WHERE workspace_id IN (${placeholders}) ORDER BY name ASC`)
    .all(...wsIds) as Array<{
    id: string;
    workspace_id: string;
    name: string;
    created_at: string;
  }>;

  res.json({
    workspaces: workspaces.map((w) => ({
      id: w.id,
      ownerId: w.owner_id,
      name: w.name,
      description: w.description,
      color: w.color,
      createdAt: w.created_at,
      updatedAt: w.updated_at,
    })),
    folders: folders.map((f) => ({
      id: f.id,
      workspaceId: f.workspace_id,
      parentId: f.parent_id,
      name: f.name,
      sortOrder: f.sort_order,
      createdAt: f.created_at,
      updatedAt: f.updated_at,
    })),
    notes: notes.map(mapNoteRow),
    categories: categories.map((c) => ({
      id: c.id,
      workspaceId: c.workspace_id,
      name: c.name,
      color: c.color,
      createdAt: c.created_at,
    })),
    tags: tags.map((t) => ({
      id: t.id,
      workspaceId: t.workspace_id,
      name: t.name,
      createdAt: t.created_at,
    })),
  });
});

// ---------- WORKSPACES ----------

app.post('/api/workspaces', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer' || (!req.user!.permissions.canCreateWorkspace && req.user!.role !== 'admin')) {
    res.status(403).json({ error: 'Permission denied to create workspaces' });
    return;
  }

  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 240) : '';
  const color = typeof req.body?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.color)
    ? req.body.color
    : '#2563EB';
  if (!name) {
    res.status(400).json({ error: 'Workspace name is required' });
    return;
  }

  const id = typeof req.body?.id === 'string' && req.body.id.length > 8 ? req.body.id : crypto.randomUUID();
  const now = new Date().toISOString();

  db.prepare(
    `INSERT OR IGNORE INTO workspaces (id, owner_id, name, description, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, req.user!.id, name, description, color, now, now);

  const ws = {
    id,
    ownerId: req.user!.id,
    name,
    description,
    color,
    createdAt: now,
    updatedAt: now,
  };

  broadcastToUser(
    req.user!.id,
    { type: 'workspace:created', payload: ws, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.status(201).json({ workspace: ws });
});

app.patch('/api/workspaces/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!assertWorkspaceOwner(id, req.user!.id) || req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }

  const existing = db.prepare('SELECT * FROM workspaces WHERE id = ?').get(id) as {
    id: string;
    owner_id: string;
    name: string;
    description: string;
    color: string;
    created_at: string;
  };
  const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim().slice(0, 80) : existing.name;
  const description = typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 240) : existing.description;
  const color = typeof req.body?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.color) ? req.body.color : existing.color;
  const now = new Date().toISOString();

  db.prepare('UPDATE workspaces SET name = ?, description = ?, color = ?, updated_at = ? WHERE id = ?').run(
    name,
    description,
    color,
    now,
    id
  );

  const ws = { id, ownerId: existing.owner_id, name, description, color, createdAt: existing.created_at, updatedAt: now };
  broadcastToUser(
    req.user!.id,
    { type: 'workspace:updated', payload: ws, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.json({ workspace: ws });
});

app.delete('/api/workspaces/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  if (!assertWorkspaceOwner(id, req.user!.id) || req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Forbidden' });
    return;
  }
  const count = db.prepare('SELECT COUNT(*) as cnt FROM workspaces WHERE owner_id = ?').get(req.user!.id) as { cnt: number };
  if (count.cnt <= 1) {
    res.status(400).json({ error: 'Cannot delete your last remaining workspace' });
    return;
  }

  const rawMode = req.body?.migrateMode;
  const migrateMode: 'none' | 'all' | 'selected' =
    rawMode === 'all' || rawMode === 'selected' ? rawMode : 'none';
  const targetWorkspaceId =
    typeof req.body?.targetWorkspaceId === 'string' ? req.body.targetWorkspaceId : '';
  const selectedNoteIds: string[] = Array.isArray(req.body?.noteIds)
    ? req.body.noteIds.filter((x: unknown): x is string => typeof x === 'string' && x.length > 0)
    : [];

  if (migrateMode !== 'none') {
    if (!targetWorkspaceId || targetWorkspaceId === id || !assertWorkspaceOwner(targetWorkspaceId, req.user!.id)) {
      res.status(400).json({ error: 'Please select a valid destination workspace' });
      return;
    }
  }

  const now = new Date().toISOString();
  let migratedCount = 0;

  const deleteTx = db.transaction(() => {
    const ensureTagsInTarget = (tagsJsonList: string[]) => {
      const existingRows = db
        .prepare('SELECT name FROM tags WHERE workspace_id = ?')
        .all(targetWorkspaceId) as Array<{ name: string }>;
      const existingSet = new Set(existingRows.map((r) => r.name));
      const insertTag = db.prepare('INSERT INTO tags (id, workspace_id, name, created_at) VALUES (?, ?, ?, ?)');
      for (const raw of tagsJsonList) {
        try {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            for (const tag of parsed) {
              if (typeof tag === 'string' && tag.trim() && !existingSet.has(tag)) {
                existingSet.add(tag);
                insertTag.run(crypto.randomUUID(), targetWorkspaceId, tag, now);
              }
            }
          }
        } catch {
          // ignore malformed tags_json
        }
      }
    };

    if (migrateMode === 'all') {
      const wsNotes = db
        .prepare('SELECT id, tags_json FROM notes WHERE workspace_id = ?')
        .all(id) as Array<{ id: string; tags_json: string }>;
      ensureTagsInTarget(wsNotes.map((n) => n.tags_json));
      db.prepare('UPDATE folders SET workspace_id = ?, updated_at = ? WHERE workspace_id = ?').run(
        targetWorkspaceId,
        now,
        id
      );
      const upd = db
        .prepare('UPDATE notes SET workspace_id = ?, category_id = NULL, updated_at = ? WHERE workspace_id = ?')
        .run(targetWorkspaceId, now, id);
      migratedCount = upd.changes;
    } else if (migrateMode === 'selected' && selectedNoteIds.length > 0) {
      const placeholders = selectedNoteIds.map(() => '?').join(',');
      const targetNotes = db
        .prepare(`SELECT id, tags_json FROM notes WHERE workspace_id = ? AND id IN (${placeholders})`)
        .all(id, ...selectedNoteIds) as Array<{ id: string; tags_json: string }>;
      ensureTagsInTarget(targetNotes.map((n) => n.tags_json));
      if (targetNotes.length > 0) {
        const validIds = targetNotes.map((n) => n.id);
        const validPh = validIds.map(() => '?').join(',');
        const upd = db
          .prepare(
            `UPDATE notes SET workspace_id = ?, folder_id = NULL, category_id = NULL, updated_at = ? WHERE workspace_id = ? AND id IN (${validPh})`
          )
          .run(targetWorkspaceId, now, id, ...validIds);
        migratedCount = upd.changes;
      }
    }

    db.prepare('DELETE FROM workspaces WHERE id = ?').run(id);
  });

  deleteTx();

  broadcastToUser(
    req.user!.id,
    {
      type: 'workspace:deleted',
      payload: { id, targetWorkspaceId: migrateMode !== 'none' ? targetWorkspaceId : undefined, migratedCount },
      originClientId: req.get('X-Client-Id'),
      timestamp: now,
    },
    req.get('X-Client-Id')
  );
  if (migratedCount > 0) {
    broadcastToUser(
      req.user!.id,
      { type: 'tag:updated', payload: { workspaceId: targetWorkspaceId }, originClientId: req.get('X-Client-Id'), timestamp: now },
      req.get('X-Client-Id')
    );
  }
  res.json({ ok: true, migratedCount });
});

// ---------- FOLDERS ----------

function isFolderDescendant(folderId: string, candidateParentId: string | null): boolean {
  let current = candidateParentId;
  const visited = new Set<string>();
  while (current) {
    if (current === folderId) return true;
    if (visited.has(current)) return true;
    visited.add(current);
    const row = db.prepare('SELECT parent_id FROM folders WHERE id = ?').get(current) as
      | { parent_id: string | null }
      | undefined;
    current = row ? row.parent_id : null;
  }
  return false;
}

app.post('/api/folders', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot create folders' });
    return;
  }
  const workspaceId = typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : '';
  const parentId = typeof req.body?.parentId === 'string' && req.body.parentId ? req.body.parentId : null;
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 80) : '';
  if (!workspaceId || !name || !assertWorkspaceOwner(workspaceId, req.user!.id)) {
    res.status(400).json({ error: 'Valid workspaceId and folder name are required' });
    return;
  }

  if (parentId) {
    const parent = db.prepare('SELECT workspace_id FROM folders WHERE id = ?').get(parentId) as
      | { workspace_id: string }
      | undefined;
    if (!parent || parent.workspace_id !== workspaceId) {
      res.status(400).json({ error: 'Invalid parent folder' });
      return;
    }
  }

  const id = typeof req.body?.id === 'string' && req.body.id.length > 8 ? req.body.id : crypto.randomUUID();
  const sortOrder = typeof req.body?.sortOrder === 'number' ? req.body.sortOrder : 0;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT OR IGNORE INTO folders (id, workspace_id, parent_id, name, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, workspaceId, parentId, name, sortOrder, now, now);

  const folder = { id, workspaceId, parentId, name, sortOrder, createdAt: now, updatedAt: now };
  broadcastToUser(
    req.user!.id,
    { type: 'folder:created', payload: folder, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.status(201).json({ folder });
});

app.patch('/api/folders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot modify folders' });
    return;
  }
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM folders WHERE id = ?').get(id) as
    | { id: string; workspace_id: string; parent_id: string | null; name: string; sort_order: number; created_at: string }
    | undefined;
  if (!existing || !assertWorkspaceOwner(existing.workspace_id, req.user!.id)) {
    res.status(404).json({ error: 'Folder not found' });
    return;
  }

  const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim().slice(0, 80) : existing.name;
  const parentId = req.body?.parentId === undefined ? existing.parent_id : (req.body.parentId || null);
  const sortOrder = typeof req.body?.sortOrder === 'number' ? req.body.sortOrder : existing.sort_order;

  if (parentId !== existing.parent_id && isFolderDescendant(id, parentId)) {
    res.status(400).json({ error: 'Cannot move a folder into itself or its subfolder' });
    return;
  }
  if (parentId) {
    const parent = db.prepare('SELECT workspace_id FROM folders WHERE id = ?').get(parentId) as
      | { workspace_id: string }
      | undefined;
    if (!parent || parent.workspace_id !== existing.workspace_id) {
      res.status(400).json({ error: 'Target parent folder belongs to a different workspace' });
      return;
    }
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE folders SET name = ?, parent_id = ?, sort_order = ?, updated_at = ? WHERE id = ?').run(
    name,
    parentId,
    sortOrder,
    now,
    id
  );

  const folder = {
    id,
    workspaceId: existing.workspace_id,
    parentId,
    name,
    sortOrder,
    createdAt: existing.created_at,
    updatedAt: now,
  };
  broadcastToUser(
    req.user!.id,
    { type: 'folder:updated', payload: folder, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.json({ folder });
});

function collectSubtreeFolderIds(rootIds: string[]): Set<string> {
  const result = new Set<string>();
  const queue: string[] = [...rootIds];
  const childrenStmt = db.prepare('SELECT id FROM folders WHERE parent_id = ?');
  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (result.has(cur)) continue;
    result.add(cur);
    const children = childrenStmt.all(cur) as Array<{ id: string }>;
    for (const ch of children) {
      if (!result.has(ch.id)) queue.push(ch.id);
    }
  }
  return result;
}

app.delete('/api/folders/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot delete folders' });
    return;
  }
  const { id } = req.params;
  const existing = db.prepare('SELECT workspace_id FROM folders WHERE id = ?').get(id) as
    | { workspace_id: string }
    | undefined;
  if (!existing || !assertWorkspaceOwner(existing.workspace_id, req.user!.id)) {
    res.status(404).json({ error: 'Folder not found' });
    return;
  }

  const rawFileAction = req.body?.fileAction ?? req.query?.fileAction;
  const fileAction: 'move' | 'delete' = rawFileAction === 'delete' ? 'delete' : 'move';
  const rawTarget = req.body?.targetFolderId ?? req.query?.targetFolderId;
  const targetFolderId =
    typeof rawTarget === 'string' && rawTarget.trim().length > 0 ? rawTarget.trim() : null;

  const subtreeIds = collectSubtreeFolderIds([id]);

  if (fileAction === 'move' && targetFolderId) {
    if (subtreeIds.has(targetFolderId)) {
      res.status(400).json({ error: 'Cannot move files into a folder being deleted' });
      return;
    }
    const dest = db.prepare('SELECT workspace_id FROM folders WHERE id = ?').get(targetFolderId) as
      | { workspace_id: string }
      | undefined;
    if (!dest || dest.workspace_id !== existing.workspace_id) {
      res.status(400).json({ error: 'Destination folder not found in this workspace' });
      return;
    }
  }

  const now = new Date().toISOString();
  let affectedNotes = 0;

  const deleteFolderTx = db.transaction(() => {
    const ids = Array.from(subtreeIds);
    const placeholders = ids.map(() => '?').join(',');
    if (fileAction === 'delete') {
      affectedNotes = db
        .prepare(`DELETE FROM notes WHERE workspace_id = ? AND folder_id IN (${placeholders})`)
        .run(existing.workspace_id, ...ids).changes;
    } else {
      affectedNotes = db
        .prepare(
          `UPDATE notes SET folder_id = ?, updated_at = ? WHERE workspace_id = ? AND folder_id IN (${placeholders})`
        )
        .run(targetFolderId, now, existing.workspace_id, ...ids).changes;
    }
    db.prepare('DELETE FROM folders WHERE id = ?').run(id);
  });

  deleteFolderTx();

  broadcastToUser(
    req.user!.id,
    {
      type: 'bulk:updated',
      payload: {
        action: 'delete_folder',
        id,
        workspaceId: existing.workspace_id,
        fileAction,
        targetFolderId: fileAction === 'move' ? targetFolderId : undefined,
        affectedNotes,
      },
      originClientId: req.get('X-Client-Id'),
      timestamp: now,
    },
    req.get('X-Client-Id')
  );
  res.json({ ok: true, fileAction, affectedNotes });
});

// ---------- NOTES / CANVASES / DIAGRAMS ----------

app.post('/api/notes', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot create items' });
    return;
  }

  const workspaceId = typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : '';
  if (!workspaceId || !assertWorkspaceOwner(workspaceId, req.user!.id)) {
    res.status(400).json({ error: 'Valid workspaceId is required' });
    return;
  }

  const type: ItemType =
    req.body?.type === 'canvas' || req.body?.type === 'diagram' ? req.body.type : 'note';
  const title = typeof req.body?.title === 'string' && req.body.title.trim()
    ? req.body.title.trim().slice(0, 140)
    : type === 'canvas'
    ? 'Untitled Sketch'
    : type === 'diagram'
    ? 'Untitled Diagram'
    : 'Untitled Note';
  const folderId = typeof req.body?.folderId === 'string' && req.body.folderId ? req.body.folderId : null;
  const categoryId = typeof req.body?.categoryId === 'string' && req.body.categoryId ? req.body.categoryId : null;
  const content = typeof req.body?.content === 'string'
    ? req.body.content
    : type === 'canvas'
    ? JSON.stringify({ elements: [] })
    : type === 'diagram'
    ? JSON.stringify({ nodes: [], edges: [] })
    : `# ${title}\n\n`;
  const tags = Array.isArray(req.body?.tags)
    ? req.body.tags.filter((t: unknown): t is string => typeof t === 'string').slice(0, 20)
    : [];

  const id = typeof req.body?.id === 'string' && req.body.id.length > 8 ? req.body.id : crypto.randomUUID();
  const sortOrder = typeof req.body?.sortOrder === 'number' ? req.body.sortOrder : 0;
  const now = new Date().toISOString();

  db.prepare(
    `INSERT OR IGNORE INTO notes (id, workspace_id, folder_id, category_id, title, type, content, tags_json, sort_order, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    workspaceId,
    folderId,
    categoryId,
    title,
    type,
    content,
    JSON.stringify(tags),
    sortOrder,
    req.user!.username,
    req.user!.username,
    now,
    now
  );

  const row = db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as Parameters<typeof mapNoteRow>[0];
  const note = mapNoteRow(row);
  broadcastToUser(
    req.user!.id,
    { type: 'note:created', payload: note, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.status(201).json({ note });
});

app.patch('/api/notes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot edit items' });
    return;
  }

  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as
    | Parameters<typeof mapNoteRow>[0]
    | undefined;
  if (!existing || !assertWorkspaceOwner(existing.workspace_id, req.user!.id)) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }

  const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim().slice(0, 140) : existing.title;
  const folderId = req.body?.folderId === undefined ? existing.folder_id : (req.body.folderId || null);
  const categoryId = req.body?.categoryId === undefined ? existing.category_id : (req.body.categoryId || null);
  const content = typeof req.body?.content === 'string' ? req.body.content : existing.content;
  const tagsJson = Array.isArray(req.body?.tags)
    ? JSON.stringify(req.body.tags.filter((t: unknown): t is string => typeof t === 'string').slice(0, 20))
    : existing.tags_json;
  const sortOrder = typeof req.body?.sortOrder === 'number' ? req.body.sortOrder : existing.sort_order;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE notes SET title = ?, folder_id = ?, category_id = ?, content = ?, tags_json = ?, sort_order = ?, updated_by = ?, updated_at = ? WHERE id = ?`
  ).run(title, folderId, categoryId, content, tagsJson, sortOrder, req.user!.username, now, id);

  const row = db.prepare('SELECT * FROM notes WHERE id = ?').get(id) as Parameters<typeof mapNoteRow>[0];
  const note = mapNoteRow(row);
  broadcastToUser(
    req.user!.id,
    { type: 'note:updated', payload: note, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.json({ note });
});

app.delete('/api/notes/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot delete items' });
    return;
  }

  const { id } = req.params;
  const existing = db.prepare('SELECT workspace_id FROM notes WHERE id = ?').get(id) as
    | { workspace_id: string }
    | undefined;
  if (!existing || !assertWorkspaceOwner(existing.workspace_id, req.user!.id)) {
    res.status(404).json({ error: 'Item not found' });
    return;
  }

  db.prepare('DELETE FROM notes WHERE id = ?').run(id);
  const now = new Date().toISOString();
  broadcastToUser(
    req.user!.id,
    { type: 'note:deleted', payload: { id, workspaceId: existing.workspace_id }, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.json({ ok: true });
});

// ---------- BULK OPERATIONS ----------

const MAX_BULK_NOTES = 1000;
const MAX_BULK_FOLDERS = 500;

app.post('/api/bulk/move', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot move items' });
    return;
  }

  const rawNoteIds = Array.isArray(req.body?.noteIds) ? req.body.noteIds : [];
  const rawFolderIds = Array.isArray(req.body?.folderIds) ? req.body.folderIds : [];
  const noteIds = Array.from(
    new Set(rawNoteIds.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, MAX_BULK_NOTES);
  const folderIds = Array.from(
    new Set(rawFolderIds.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, MAX_BULK_FOLDERS);

  if (noteIds.length === 0 && folderIds.length === 0) {
    res.status(400).json({ error: 'Select at least one folder or note to move' });
    return;
  }

  const targetWorkspaceId = typeof req.body?.targetWorkspaceId === 'string' ? req.body.targetWorkspaceId.trim() : '';
  const targetFolderId =
    typeof req.body?.targetFolderId === 'string' && req.body.targetFolderId.trim()
      ? req.body.targetFolderId.trim()
      : null;

  if (!targetWorkspaceId || !assertWorkspaceOwner(targetWorkspaceId, req.user!.id)) {
    res.status(400).json({ error: 'Valid target workspace is required' });
    return;
  }

  if (targetFolderId) {
    const destFolder = db.prepare('SELECT workspace_id FROM folders WHERE id = ?').get(targetFolderId) as
      | { workspace_id: string }
      | undefined;
    if (!destFolder || destFolder.workspace_id !== targetWorkspaceId) {
      res.status(400).json({ error: 'Target folder not found in target workspace' });
      return;
    }
  }

  const now = new Date().toISOString();
  let movedFolders = 0;
  let movedNotes = 0;

  const moveTx = db.transaction(() => {
    const ensureTagsInTarget = (tagsJsonList: string[]) => {
      if (tagsJsonList.length === 0) return;
      const existingRows = db
        .prepare('SELECT name FROM tags WHERE workspace_id = ?')
        .all(targetWorkspaceId) as Array<{ name: string }>;
      const existingSet = new Set(existingRows.map((r) => r.name));
      const insertTag = db.prepare('INSERT INTO tags (id, workspace_id, name, created_at) VALUES (?, ?, ?, ?)');
      for (const raw of tagsJsonList) {
        try {
          const parsed = JSON.parse(raw) as unknown;
          if (Array.isArray(parsed)) {
            for (const tag of parsed) {
              if (typeof tag === 'string' && tag.trim() && !existingSet.has(tag)) {
                existingSet.add(tag);
                insertTag.run(crypto.randomUUID(), targetWorkspaceId, tag, now);
              }
            }
          }
        } catch {
          // ignore malformed tags_json
        }
      }
    };

    const validFolders = new Map<string, { id: string; workspace_id: string; parent_id: string | null }>();
    const selectFolderStmt = db.prepare('SELECT id, workspace_id, parent_id FROM folders WHERE id = ?');
    for (const fid of folderIds) {
      const row = selectFolderStmt.get(fid) as
        | { id: string; workspace_id: string; parent_id: string | null }
        | undefined;
      if (!row || !assertWorkspaceOwner(row.workspace_id, req.user!.id)) continue;
      if (targetFolderId && isFolderDescendant(row.id, targetFolderId)) continue;
      validFolders.set(row.id, row);
    }

    // Only reparent top-level selected folders so nested selection hierarchy stays intact
    const isAncestorSelected = (folderId: string): boolean => {
      let cur = validFolders.get(folderId)?.parent_id ?? null;
      const visited = new Set<string>();
      while (cur) {
        if (visited.has(cur)) break;
        visited.add(cur);
        if (validFolders.has(cur)) return true;
        const row = selectFolderStmt.get(cur) as { parent_id: string | null } | undefined;
        cur = row ? row.parent_id : null;
      }
      return false;
    };

    const topLevelFolders = Array.from(validFolders.values()).filter((f) => !isAncestorSelected(f.id));
    const listChildrenStmt = db.prepare('SELECT id FROM folders WHERE parent_id = ?');
    const updateFolderParentStmt = db.prepare(
      'UPDATE folders SET workspace_id = ?, parent_id = ?, updated_at = ? WHERE id = ?'
    );
    const updateFolderWsStmt = db.prepare('UPDATE folders SET workspace_id = ?, updated_at = ? WHERE id = ?');
    const selectNotesInFolderStmt = db.prepare('SELECT id, tags_json FROM notes WHERE folder_id = ?');
    const updateNotesInFolderWsStmt = db.prepare(
      'UPDATE notes SET workspace_id = ?, category_id = NULL, updated_at = ? WHERE folder_id = ?'
    );

    const movedSubtreeFolderIds = new Set<string>();
    const crossWsTagsJson: string[] = [];

    for (const folder of topLevelFolders) {
      const switchingWorkspace = folder.workspace_id !== targetWorkspaceId;
      updateFolderParentStmt.run(targetWorkspaceId, targetFolderId, now, folder.id);
      movedFolders += 1;

      if (switchingWorkspace) {
        // BFS over descendants so nested folders & notes migrate with the moved folder
        const queue: string[] = [folder.id];
        while (queue.length > 0) {
          const curId = queue.shift()!;
          if (movedSubtreeFolderIds.has(curId)) continue;
          movedSubtreeFolderIds.add(curId);

          if (curId !== folder.id) {
            updateFolderWsStmt.run(targetWorkspaceId, now, curId);
          }

          const innerNotes = selectNotesInFolderStmt.all(curId) as Array<{ id: string; tags_json: string }>;
          for (const inner of innerNotes) {
            crossWsTagsJson.push(inner.tags_json);
          }
          if (innerNotes.length > 0) {
            updateNotesInFolderWsStmt.run(targetWorkspaceId, now, curId);
          }

          const children = listChildrenStmt.all(curId) as Array<{ id: string }>;
          for (const ch of children) {
            if (!movedSubtreeFolderIds.has(ch.id)) queue.push(ch.id);
          }
        }
      }
    }

    const selectNoteStmt = db.prepare('SELECT id, workspace_id, tags_json FROM notes WHERE id = ?');
    const updateNoteSameWsStmt = db.prepare('UPDATE notes SET folder_id = ?, updated_at = ? WHERE id = ?');
    const updateNoteCrossWsStmt = db.prepare(
      'UPDATE notes SET workspace_id = ?, folder_id = ?, category_id = NULL, updated_at = ? WHERE id = ?'
    );

    for (const nid of noteIds) {
      const note = selectNoteStmt.get(nid) as
        | { id: string; workspace_id: string; tags_json: string }
        | undefined;
      if (!note || !assertWorkspaceOwner(note.workspace_id, req.user!.id)) continue;

      if (note.workspace_id !== targetWorkspaceId) {
        crossWsTagsJson.push(note.tags_json);
        updateNoteCrossWsStmt.run(targetWorkspaceId, targetFolderId, now, note.id);
      } else {
        updateNoteSameWsStmt.run(targetFolderId, now, note.id);
      }
      movedNotes += 1;
    }

    if (crossWsTagsJson.length > 0) {
      ensureTagsInTarget(crossWsTagsJson);
    }
  });

  moveTx();

  broadcastToUser(
    req.user!.id,
    {
      type: 'bulk:updated',
      payload: { action: 'move', targetWorkspaceId, targetFolderId, movedFolders, movedNotes },
      originClientId: req.get('X-Client-Id'),
      timestamp: now,
    },
    req.get('X-Client-Id')
  );
  res.json({ ok: true, movedFolders, movedNotes });
});

app.post('/api/bulk/delete', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot delete items' });
    return;
  }

  const rawNoteIds = Array.isArray(req.body?.noteIds) ? req.body.noteIds : [];
  const rawFolderIds = Array.isArray(req.body?.folderIds) ? req.body.folderIds : [];
  const noteIds = Array.from(
    new Set(rawNoteIds.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, MAX_BULK_NOTES);
  const folderIds = Array.from(
    new Set(rawFolderIds.filter((id: unknown): id is string => typeof id === 'string' && id.trim().length > 0))
  ).slice(0, MAX_BULK_FOLDERS);

  if (noteIds.length === 0 && folderIds.length === 0) {
    res.status(400).json({ error: 'Select at least one folder or note to delete' });
    return;
  }

  const fileAction: 'move' | 'delete' = req.body?.fileAction === 'delete' ? 'delete' : 'move';
  const targetFolderId =
    typeof req.body?.targetFolderId === 'string' && req.body.targetFolderId.trim().length > 0
      ? req.body.targetFolderId.trim()
      : null;

  const now = new Date().toISOString();
  let deletedFolders = 0;
  let deletedNotes = 0;
  let movedNotes = 0;

  let validationError: string | null = null;

  const deleteTx = db.transaction(() => {
    const selectFolderStmt = db.prepare('SELECT id, workspace_id FROM folders WHERE id = ?');
    const ownedFolders: Array<{ id: string; workspace_id: string }> = [];
    for (const fid of folderIds) {
      const row = selectFolderStmt.get(fid) as { id: string; workspace_id: string } | undefined;
      if (!row || !assertWorkspaceOwner(row.workspace_id, req.user!.id)) continue;
      ownedFolders.push(row);
    }

    const subtreeIds =
      ownedFolders.length > 0 ? collectSubtreeFolderIds(ownedFolders.map((f) => f.id)) : new Set<string>();

    if (fileAction === 'move' && targetFolderId && ownedFolders.length > 0) {
      if (subtreeIds.has(targetFolderId)) {
        validationError = 'Cannot move files into a folder being deleted';
        return;
      }
      const dest = selectFolderStmt.get(targetFolderId) as { id: string; workspace_id: string } | undefined;
      if (!dest || !assertWorkspaceOwner(dest.workspace_id, req.user!.id)) {
        validationError = 'Destination folder not found';
        return;
      }
      const sourceWorkspaces = new Set(ownedFolders.map((f) => f.workspace_id));
      if (sourceWorkspaces.size > 1 || !sourceWorkspaces.has(dest.workspace_id)) {
        validationError = 'Destination folder must belong to the same workspace';
        return;
      }
    }

    // Delete explicitly selected notes first
    const selectNoteStmt = db.prepare('SELECT id, workspace_id FROM notes WHERE id = ?');
    const deleteNoteStmt = db.prepare('DELETE FROM notes WHERE id = ?');
    for (const nid of noteIds) {
      const row = selectNoteStmt.get(nid) as { id: string; workspace_id: string } | undefined;
      if (!row || !assertWorkspaceOwner(row.workspace_id, req.user!.id)) continue;
      deletedNotes += deleteNoteStmt.run(row.id).changes;
    }

    // Handle remaining notes inside deleted folders (and their subfolders)
    if (subtreeIds.size > 0) {
      const ids = Array.from(subtreeIds);
      const placeholders = ids.map(() => '?').join(',');
      if (fileAction === 'delete') {
        deletedNotes += db
          .prepare(`DELETE FROM notes WHERE folder_id IN (${placeholders})`)
          .run(...ids).changes;
      } else {
        movedNotes += db
          .prepare(`UPDATE notes SET folder_id = ?, updated_at = ? WHERE folder_id IN (${placeholders})`)
          .run(targetFolderId, now, ...ids).changes;
      }
    }

    const deleteFolderStmt = db.prepare('DELETE FROM folders WHERE id = ?');
    for (const folder of ownedFolders) {
      deletedFolders += deleteFolderStmt.run(folder.id).changes;
    }
  });

  deleteTx();

  if (validationError) {
    res.status(400).json({ error: validationError });
    return;
  }

  broadcastToUser(
    req.user!.id,
    {
      type: 'bulk:updated',
      payload: { action: 'delete', deletedFolders, deletedNotes, movedNotes, fileAction },
      originClientId: req.get('X-Client-Id'),
      timestamp: now,
    },
    req.get('X-Client-Id')
  );
  res.json({ ok: true, deletedFolders, deletedNotes, movedNotes });
});

// ---------- CATEGORIES & TAGS ----------

app.post('/api/categories', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer' || (!req.user!.permissions.canManageTags && req.user!.role !== 'admin')) {
    res.status(403).json({ error: 'Permission denied to manage categories' });
    return;
  }
  const workspaceId = typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().slice(0, 48) : '';
  const color = typeof req.body?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.color)
    ? req.body.color
    : '#2563EB';
  if (!workspaceId || !name || !assertWorkspaceOwner(workspaceId, req.user!.id)) {
    res.status(400).json({ error: 'Valid workspaceId and category name are required' });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO categories (id, workspace_id, name, color, created_at) VALUES (?, ?, ?, ?, ?)').run(
    id,
    workspaceId,
    name,
    color,
    now
  );
  const category = { id, workspaceId, name, color, createdAt: now };
  broadcastToUser(
    req.user!.id,
    { type: 'category:updated', payload: { workspaceId }, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.status(201).json({ category });
});

app.patch('/api/categories/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer' || (!req.user!.permissions.canManageTags && req.user!.role !== 'admin')) {
    res.status(403).json({ error: 'Permission denied' });
    return;
  }
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM categories WHERE id = ?').get(id) as
    | { id: string; workspace_id: string; name: string; color: string; created_at: string }
    | undefined;
  if (!existing || !assertWorkspaceOwner(existing.workspace_id, req.user!.id)) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  const name = typeof req.body?.name === 'string' && req.body.name.trim() ? req.body.name.trim().slice(0, 48) : existing.name;
  const color = typeof req.body?.color === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.color) ? req.body.color : existing.color;
  db.prepare('UPDATE categories SET name = ?, color = ? WHERE id = ?').run(name, color, id);
  const now = new Date().toISOString();
  broadcastToUser(
    req.user!.id,
    { type: 'category:updated', payload: { workspaceId: existing.workspace_id }, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.json({ category: { id, workspaceId: existing.workspace_id, name, color, createdAt: existing.created_at } });
});

app.delete('/api/categories/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer' || (!req.user!.permissions.canManageTags && req.user!.role !== 'admin')) {
    res.status(403).json({ error: 'Permission denied' });
    return;
  }
  const { id } = req.params;
  const existing = db.prepare('SELECT workspace_id FROM categories WHERE id = ?').get(id) as
    | { workspace_id: string }
    | undefined;
  if (!existing || !assertWorkspaceOwner(existing.workspace_id, req.user!.id)) {
    res.status(404).json({ error: 'Category not found' });
    return;
  }
  db.prepare('DELETE FROM categories WHERE id = ?').run(id);
  const now = new Date().toISOString();
  broadcastToUser(
    req.user!.id,
    { type: 'category:updated', payload: { workspaceId: existing.workspace_id }, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.json({ ok: true });
});

app.post('/api/tags', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer' || (!req.user!.permissions.canManageTags && req.user!.role !== 'admin')) {
    res.status(403).json({ error: 'Permission denied to manage tags' });
    return;
  }
  const workspaceId = typeof req.body?.workspaceId === 'string' ? req.body.workspaceId : '';
  const name = typeof req.body?.name === 'string' ? req.body.name.trim().toLowerCase().replace(/^#/, '').slice(0, 36) : '';
  if (!workspaceId || !name || !assertWorkspaceOwner(workspaceId, req.user!.id)) {
    res.status(400).json({ error: 'Valid workspaceId and tag name are required' });
    return;
  }

  const dup = db.prepare('SELECT * FROM tags WHERE workspace_id = ? AND name = ?').get(workspaceId, name) as
    | { id: string; workspace_id: string; name: string; created_at: string }
    | undefined;
  if (dup) {
    res.json({ tag: { id: dup.id, workspaceId: dup.workspace_id, name: dup.name, createdAt: dup.created_at } });
    return;
  }

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare('INSERT INTO tags (id, workspace_id, name, created_at) VALUES (?, ?, ?, ?)').run(id, workspaceId, name, now);
  const tag = { id, workspaceId, name, createdAt: now };
  broadcastToUser(
    req.user!.id,
    { type: 'tag:updated', payload: { workspaceId }, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.status(201).json({ tag });
});

app.patch('/api/tags/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer' || (!req.user!.permissions.canManageTags && req.user!.role !== 'admin')) {
    res.status(403).json({ error: 'Permission denied' });
    return;
  }
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM tags WHERE id = ?').get(id) as
    | { id: string; workspace_id: string; name: string; created_at: string }
    | undefined;
  if (!existing || !assertWorkspaceOwner(existing.workspace_id, req.user!.id)) {
    res.status(404).json({ error: 'Tag not found' });
    return;
  }
  const newName = typeof req.body?.name === 'string'
    ? req.body.name.trim().toLowerCase().replace(/^#/, '').slice(0, 36)
    : '';
  if (!newName) {
    res.status(400).json({ error: 'Tag name is required' });
    return;
  }

  db.transaction(() => {
    db.prepare('UPDATE tags SET name = ? WHERE id = ?').run(newName, id);
    const wsNotes = db.prepare('SELECT id, tags_json FROM notes WHERE workspace_id = ?').all(existing.workspace_id) as Array<{
      id: string;
      tags_json: string;
    }>;
    for (const n of wsNotes) {
      try {
        const arr = JSON.parse(n.tags_json) as string[];
        if (arr.includes(existing.name)) {
          const updated = Array.from(new Set(arr.map((t) => (t === existing.name ? newName : t))));
          db.prepare('UPDATE notes SET tags_json = ? WHERE id = ?').run(JSON.stringify(updated), n.id);
        }
      } catch {
        // ignore
      }
    }
  })();

  const now = new Date().toISOString();
  broadcastToUser(
    req.user!.id,
    { type: 'tag:updated', payload: { workspaceId: existing.workspace_id }, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.json({ tag: { id, workspaceId: existing.workspace_id, name: newName, createdAt: existing.created_at } });
});

app.delete('/api/tags/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer' || (!req.user!.permissions.canManageTags && req.user!.role !== 'admin')) {
    res.status(403).json({ error: 'Permission denied' });
    return;
  }
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM tags WHERE id = ?').get(id) as
    | { id: string; workspace_id: string; name: string }
    | undefined;
  if (!existing || !assertWorkspaceOwner(existing.workspace_id, req.user!.id)) {
    res.status(404).json({ error: 'Tag not found' });
    return;
  }

  db.transaction(() => {
    db.prepare('DELETE FROM tags WHERE id = ?').run(id);
    const wsNotes = db.prepare('SELECT id, tags_json FROM notes WHERE workspace_id = ?').all(existing.workspace_id) as Array<{
      id: string;
      tags_json: string;
    }>;
    for (const n of wsNotes) {
      try {
        const arr = JSON.parse(n.tags_json) as string[];
        if (arr.includes(existing.name)) {
          const updated = arr.filter((t) => t !== existing.name);
          db.prepare('UPDATE notes SET tags_json = ? WHERE id = ?').run(JSON.stringify(updated), n.id);
        }
      } catch {
        // ignore
      }
    }
  })();

  const now = new Date().toISOString();
  broadcastToUser(
    req.user!.id,
    { type: 'tag:updated', payload: { workspaceId: existing.workspace_id }, originClientId: req.get('X-Client-Id'), timestamp: now },
    req.get('X-Client-Id')
  );
  res.json({ ok: true });
});

// ---------- SHARE LINKS ----------

function mapShareRow(r: {
  id: string;
  note_id: string;
  note_title?: string;
  note_type?: ItemType;
  workspace_name?: string;
  created_by: string;
  token: string;
  visibility: 'public' | 'private';
  allowed_usernames: string;
  passcode_hash: string | null;
  permission: 'view' | 'edit';
  expires_at: string | null;
  is_active: number;
  view_count: number;
  created_at: string;
  updated_at: string;
}) {
  let allowedUsernames: string[] = [];
  try {
    allowedUsernames = JSON.parse(r.allowed_usernames) as string[];
  } catch {
    allowedUsernames = [];
  }
  return {
    id: r.id,
    noteId: r.note_id,
    noteTitle: r.note_title,
    noteType: r.note_type,
    workspaceName: r.workspace_name,
    createdBy: r.created_by,
    token: r.token,
    visibility: r.visibility,
    allowedUsernames,
    hasPasscode: Boolean(r.passcode_hash),
    permission: r.permission,
    expiresAt: r.expires_at,
    isActive: r.is_active === 1,
    viewCount: r.view_count,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  };
}

// ---------- MIGRATIONS (Notion & OneNote, per-user isolated) ----------

interface DbMigrationRow {
  id: string;
  user_id: string;
  source: 'notion' | 'onenote';
  workspace_id: string | null;
  workspace_name: string;
  file_name: string;
  folders_created: number;
  notes_imported: number;
  notes_skipped: number;
  status: 'completed' | 'partial' | 'failed';
  created_at: string;
}

function mapMigrationRow(r: DbMigrationRow) {
  return {
    id: r.id,
    userId: r.user_id,
    source: r.source,
    workspaceId: r.workspace_id,
    workspaceName: r.workspace_name,
    fileName: r.file_name,
    foldersCreated: r.folders_created,
    notesImported: r.notes_imported,
    notesSkipped: r.notes_skipped,
    status: r.status,
    createdAt: r.created_at,
  };
}

app.get('/api/migrations', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT * FROM migrations
       WHERE user_id = ?
       ORDER BY created_at DESC
       LIMIT 50`
    )
    .all(req.user!.id) as DbMigrationRow[];

  res.json({ migrations: rows.map(mapMigrationRow) });
});

app.post('/api/migrations/import', requireAuth, (req: AuthenticatedRequest, res) => {
  if (req.user!.role === 'viewer') {
    res.status(403).json({ error: 'Viewers cannot import or migrate notes' });
    return;
  }

  const rawSource = req.body?.source;
  const source: 'notion' | 'onenote' | null =
    rawSource === 'notion' || rawSource === 'onenote' ? rawSource : null;
  if (!source) {
    res.status(400).json({ error: 'Source must be either "notion" or "onenote"' });
    return;
  }

  const rawNotes = req.body?.notes;
  if (!Array.isArray(rawNotes) || rawNotes.length === 0) {
    res.status(400).json({ error: 'At least one page is required to migrate' });
    return;
  }
  if (rawNotes.length > 250) {
    res.status(400).json({ error: 'Maximum 250 pages can be imported per batch' });
    return;
  }

  const targetMode = req.body?.targetMode === 'existing' ? 'existing' : 'new';
  const targetWorkspaceId =
    typeof req.body?.targetWorkspaceId === 'string' ? req.body.targetWorkspaceId.trim() : '';
  const newWorkspaceName =
    typeof req.body?.newWorkspaceName === 'string' ? req.body.newWorkspaceName.trim().slice(0, 80) : '';
  const newWorkspaceColor =
    typeof req.body?.newWorkspaceColor === 'string' && /^#[0-9a-fA-F]{6}$/.test(req.body.newWorkspaceColor)
      ? req.body.newWorkspaceColor
      : source === 'notion'
      ? '#475569'
      : '#2563EB';
  const fileName =
    typeof req.body?.fileName === 'string' ? req.body.fileName.trim().slice(0, 140) : '';
  const skippedCount =
    typeof req.body?.skippedCount === 'number' && Number.isFinite(req.body.skippedCount)
      ? Math.max(0, Math.min(10000, Math.floor(req.body.skippedCount)))
      : 0;
  const rootFolderRaw =
    typeof req.body?.rootFolderName === 'string' ? req.body.rootFolderName.trim().slice(0, 64) : '';
  const preserveFolders = req.body?.preserveFolders !== false;

  const sanitizeSegment = (seg: string): string => {
    const cleaned = seg.replace(/[\0\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
    if (!cleaned || cleaned === '.' || cleaned === '..') return '';
    return cleaned.slice(0, 64);
  };

  let createdWorkspace: {
    id: string;
    ownerId: string;
    name: string;
    description: string;
    color: string;
    createdAt: string;
    updatedAt: string;
  } | null = null;
  let workspaceId = '';
  let workspaceName = '';

  if (targetMode === 'existing') {
    if (!targetWorkspaceId || !assertWorkspaceOwner(targetWorkspaceId, req.user!.id)) {
      res.status(403).json({ error: 'Selected workspace not found or not owned by your account' });
      return;
    }
    const wsRow = db
      .prepare('SELECT id, name FROM workspaces WHERE id = ? AND owner_id = ?')
      .get(targetWorkspaceId, req.user!.id) as { id: string; name: string } | undefined;
    if (!wsRow) {
      res.status(403).json({ error: 'Workspace access denied' });
      return;
    }
    workspaceId = wsRow.id;
    workspaceName = wsRow.name;
  } else {
    if (req.user!.role !== 'admin' && !req.user!.permissions.canCreateWorkspace) {
      res.status(403).json({
        error: 'Your account does not have permission to create new workspaces. Please import into an existing workspace.',
      });
      return;
    }
    workspaceName =
      newWorkspaceName || (source === 'notion' ? 'Notion Import' : 'OneNote Import');
    workspaceId = crypto.randomUUID();
  }

  const MAX_CONTENT_LEN = 500_000;
  const MAX_FOLDERS = 200;
  const now = new Date().toISOString();

  const sanitizedRoot = sanitizeSegment(rootFolderRaw);
  const createdFolders: Array<{
    id: string;
    workspaceId: string;
    parentId: string | null;
    name: string;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
  }> = [];
  const createdNotes: ReturnType<typeof mapNoteRow>[] = [];
  let tagsChanged = false;
  let invalidSkipped = 0;

  const existingFolderRows =
    targetMode === 'existing'
      ? (db
          .prepare('SELECT id, parent_id, name FROM folders WHERE workspace_id = ?')
          .all(workspaceId) as Array<{ id: string; parent_id: string | null; name: string }>)
      : [];

  const folderKey = (parentId: string | null, name: string) =>
    `${parentId || '__ROOT__'}::${name.toLowerCase()}`;
  const folderMap = new Map<string, string>();
  for (const f of existingFolderRows) {
    folderMap.set(folderKey(f.parent_id, f.name), f.id);
  }

  const existingTagRows =
    targetMode === 'existing'
      ? (db.prepare('SELECT name FROM tags WHERE workspace_id = ?').all(workspaceId) as Array<{ name: string }>)
      : [];
  const existingTags = new Set(existingTagRows.map((t) => t.name.toLowerCase()));

  const insertWorkspaceStmt = db.prepare(
    `INSERT INTO workspaces (id, owner_id, name, description, color, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertFolderStmt = db.prepare(
    `INSERT INTO folders (id, workspace_id, parent_id, name, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  );
  const insertNoteStmt = db.prepare(
    `INSERT INTO notes (id, workspace_id, folder_id, category_id, title, type, content, tags_json, sort_order, created_by, updated_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 'note', ?, ?, ?, ?, ?, ?, ?)`
  );
  const selectNoteStmt = db.prepare('SELECT * FROM notes WHERE id = ?');
  const insertTagStmt = db.prepare(
    `INSERT INTO tags (id, workspace_id, name, created_at) VALUES (?, ?, ?, ?)`
  );
  const insertMigrationStmt = db.prepare(
    `INSERT INTO migrations (id, user_id, source, workspace_id, workspace_name, file_name, folders_created, notes_imported, notes_skipped, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );
  const updateMigrationStmt = db.prepare(
    `UPDATE migrations
     SET folders_created = folders_created + ?,
         notes_imported = notes_imported + ?,
         notes_skipped = notes_skipped + ?,
         status = CASE
           WHEN (notes_imported + ?) = 0 THEN 'failed'
           WHEN (notes_skipped + ?) > 0 THEN 'partial'
           ELSE 'completed'
         END
     WHERE id = ? AND user_id = ?`
  );

  const requestedAppendId =
    typeof req.body?.appendToMigrationId === 'string' ? req.body.appendToMigrationId.trim() : '';
  const canAppend =
    Boolean(requestedAppendId) &&
    Boolean(
      db
        .prepare('SELECT id FROM migrations WHERE id = ? AND user_id = ?')
        .get(requestedAppendId, req.user!.id)
    );
  const migrationId = canAppend ? requestedAppendId : crypto.randomUUID();

  const runImport = db.transaction(() => {
    if (targetMode === 'new') {
      const description = `Migrated from ${source === 'notion' ? 'Notion' : 'OneNote'}`;
      insertWorkspaceStmt.run(
        workspaceId,
        req.user!.id,
        workspaceName,
        description,
        newWorkspaceColor,
        now,
        now
      );
      createdWorkspace = {
        id: workspaceId,
        ownerId: req.user!.id,
        name: workspaceName,
        description,
        color: newWorkspaceColor,
        createdAt: now,
        updatedAt: now,
      };
    }

    const ensureFolderChain = (segments: string[]): string | null => {
      let parentId: string | null = null;
      for (const rawSeg of segments.slice(0, 8)) {
        const name = sanitizeSegment(rawSeg);
        if (!name) continue;
        const key = folderKey(parentId, name);
        const existingId = folderMap.get(key);
        if (existingId) {
          parentId = existingId;
          continue;
        }
        if (createdFolders.length >= MAX_FOLDERS) {
          break;
        }
        const folderId = crypto.randomUUID();
        const sortOrder = createdFolders.length;
        insertFolderStmt.run(folderId, workspaceId, parentId, name, sortOrder, now, now);
        folderMap.set(key, folderId);
        createdFolders.push({
          id: folderId,
          workspaceId,
          parentId,
          name,
          sortOrder,
          createdAt: now,
          updatedAt: now,
        });
        parentId = folderId;
      }
      return parentId;
    };

    for (let i = 0; i < rawNotes.length; i++) {
      const entry = rawNotes[i] as Record<string, unknown> | null;
      if (!entry || typeof entry !== 'object') {
        invalidSkipped++;
        continue;
      }
      const rawTitle = typeof entry.title === 'string' ? entry.title.replace(/[\0\r\n]+/g, ' ').trim() : '';
      const rawContent = typeof entry.content === 'string' ? entry.content.replace(/\0/g, '') : '';
      if (!rawTitle && !rawContent.trim()) {
        invalidSkipped++;
        continue;
      }
      const title = (rawTitle || 'Imported Page').slice(0, 140);
      const content = rawContent.slice(0, MAX_CONTENT_LEN);

      const folderParts: string[] = [];
      if (sanitizedRoot) {
        folderParts.push(sanitizedRoot);
      }
      if (preserveFolders && Array.isArray(entry.folderPath)) {
        for (const seg of entry.folderPath) {
          if (typeof seg === 'string') {
            folderParts.push(seg);
          }
        }
      }
      const folderId = folderParts.length > 0 ? ensureFolderChain(folderParts) : null;

      const noteTags: string[] = [];
      if (Array.isArray(entry.tags)) {
        const seenLocal = new Set<string>();
        for (const rawTag of entry.tags) {
          if (typeof rawTag !== 'string') continue;
          const cleanTag = rawTag.replace(/[\0\r\n]+/g, ' ').trim().slice(0, 32);
          if (!cleanTag) continue;
          const lower = cleanTag.toLowerCase();
          if (seenLocal.has(lower)) continue;
          seenLocal.add(lower);
          noteTags.push(cleanTag);
          if (!existingTags.has(lower)) {
            existingTags.add(lower);
            insertTagStmt.run(crypto.randomUUID(), workspaceId, cleanTag, now);
            tagsChanged = true;
          }
          if (noteTags.length >= 20) break;
        }
      }

      const noteId = crypto.randomUUID();
      insertNoteStmt.run(
        noteId,
        workspaceId,
        folderId,
        null,
        title,
        content,
        JSON.stringify(noteTags),
        i,
        req.user!.username,
        req.user!.username,
        now,
        now
      );
      const inserted = selectNoteStmt.get(noteId) as Parameters<typeof mapNoteRow>[0];
      createdNotes.push(mapNoteRow(inserted));
    }

    const totalSkipped = skippedCount + invalidSkipped;
    const status: 'completed' | 'partial' | 'failed' =
      createdNotes.length === 0 ? 'failed' : totalSkipped > 0 ? 'partial' : 'completed';

    if (canAppend) {
      updateMigrationStmt.run(
        createdFolders.length,
        createdNotes.length,
        totalSkipped,
        createdNotes.length,
        totalSkipped,
        migrationId,
        req.user!.id
      );
    } else {
      insertMigrationStmt.run(
        migrationId,
        req.user!.id,
        source,
        workspaceId,
        workspaceName,
        fileName,
        createdFolders.length,
        createdNotes.length,
        totalSkipped,
        status,
        now
      );
    }
  });

  runImport();

  const clientId = req.get('X-Client-Id');
  if (createdWorkspace) {
    broadcastToUser(
      req.user!.id,
      { type: 'workspace:created', payload: createdWorkspace, originClientId: clientId, timestamp: now },
      clientId
    );
  }
  for (const folder of createdFolders) {
    broadcastToUser(
      req.user!.id,
      { type: 'folder:created', payload: folder, originClientId: clientId, timestamp: now },
      clientId
    );
  }
  for (const note of createdNotes) {
    broadcastToUser(
      req.user!.id,
      { type: 'note:created', payload: note, originClientId: clientId, timestamp: now },
      clientId
    );
  }
  if (tagsChanged) {
    broadcastToUser(
      req.user!.id,
      { type: 'tag:updated', payload: { workspaceId }, originClientId: clientId, timestamp: now },
      clientId
    );
  }

  const migrationRow = db.prepare('SELECT * FROM migrations WHERE id = ?').get(migrationId) as DbMigrationRow;

  res.status(201).json({
    migration: mapMigrationRow(migrationRow),
    workspace: createdWorkspace,
    workspaceId,
    workspaceName,
    foldersCreated: createdFolders.length,
    notesImported: createdNotes.length,
    notesSkipped: skippedCount + invalidSkipped,
    firstNoteId: createdNotes[0]?.id || null,
  });
});

app.get('/api/shares', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db
    .prepare(
      `SELECT s.*, n.title as note_title, n.type as note_type, w.name as workspace_name
       FROM share_links s
       JOIN notes n ON n.id = s.note_id
       JOIN workspaces w ON w.id = n.workspace_id
       WHERE s.created_by = ?
       ORDER BY s.updated_at DESC`
    )
    .all(req.user!.id) as Array<Parameters<typeof mapShareRow>[0]>;
  res.json({ shares: rows.map(mapShareRow) });
});

app.post('/api/shares', requireAuth, (req: AuthenticatedRequest, res) => {
  const noteId = typeof req.body?.noteId === 'string' ? req.body.noteId : '';
  const noteRow = db
    .prepare('SELECT n.*, w.owner_id FROM notes n JOIN workspaces w ON w.id = n.workspace_id WHERE n.id = ?')
    .get(noteId) as { id: string; owner_id: string } | undefined;

  if (!noteRow || noteRow.owner_id !== req.user!.id) {
    res.status(404).json({ error: 'Note not found' });
    return;
  }

  const visibility = req.body?.visibility === 'private' ? 'private' : 'public';
  if (visibility === 'public' && req.user!.role !== 'admin' && !req.user!.permissions.canSharePublic) {
    res.status(403).json({ error: 'Your account does not have permission to create public share links' });
    return;
  }

  const permission = req.body?.permission === 'edit' ? 'edit' : 'view';
  const allowedUsernames = Array.isArray(req.body?.allowedUsernames)
    ? req.body.allowedUsernames
        .filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
        .map((u: string) => u.trim().toLowerCase())
    : [];
  const passcode = typeof req.body?.passcode === 'string' && req.body.passcode.trim() ? req.body.passcode.trim() : null;
  const expiresAt =
    typeof req.body?.expiresAt === 'string' && req.body.expiresAt.trim()
      ? new Date(req.body.expiresAt).toISOString()
      : null;

  const id = crypto.randomUUID();
  const token = crypto.randomBytes(18).toString('base64url');
  const now = new Date().toISOString();

  db.prepare(
    `INSERT INTO share_links (id, note_id, created_by, token, visibility, allowed_usernames, passcode_hash, permission, expires_at, is_active, view_count, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0, ?, ?)`
  ).run(
    id,
    noteId,
    req.user!.id,
    token,
    visibility,
    JSON.stringify(allowedUsernames),
    passcode ? hashPassword(passcode) : null,
    permission,
    expiresAt,
    now,
    now
  );

  const created = db
    .prepare(
      `SELECT s.*, n.title as note_title, n.type as note_type, w.name as workspace_name
       FROM share_links s
       JOIN notes n ON n.id = s.note_id
       JOIN workspaces w ON w.id = n.workspace_id
       WHERE s.id = ?`
    )
    .get(id) as Parameters<typeof mapShareRow>[0];

  res.status(201).json({ share: mapShareRow(created) });
});

app.patch('/api/shares/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM share_links WHERE id = ? AND created_by = ?').get(id, req.user!.id) as
    | Parameters<typeof mapShareRow>[0]
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Share link not found' });
    return;
  }

  const visibility =
    req.body?.visibility === 'private' || req.body?.visibility === 'public'
      ? req.body.visibility
      : existing.visibility;
  if (visibility === 'public' && req.user!.role !== 'admin' && !req.user!.permissions.canSharePublic) {
    res.status(403).json({ error: 'Permission denied for public share links' });
    return;
  }

  const permission =
    req.body?.permission === 'edit' || req.body?.permission === 'view' ? req.body.permission : existing.permission;
  const isActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : existing.is_active;
  const expiresAt =
    req.body?.expiresAt === undefined
      ? existing.expires_at
      : req.body.expiresAt
      ? new Date(req.body.expiresAt).toISOString()
      : null;
  const allowedUsernames = Array.isArray(req.body?.allowedUsernames)
    ? JSON.stringify(
        req.body.allowedUsernames
          .filter((u: unknown): u is string => typeof u === 'string' && u.trim().length > 0)
          .map((u: string) => u.trim().toLowerCase())
      )
    : existing.allowed_usernames;

  let passcodeHash = existing.passcode_hash;
  if (req.body?.clearPasscode === true) {
    passcodeHash = null;
  } else if (typeof req.body?.passcode === 'string' && req.body.passcode.trim()) {
    passcodeHash = hashPassword(req.body.passcode.trim());
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE share_links SET visibility = ?, allowed_usernames = ?, passcode_hash = ?, permission = ?, expires_at = ?, is_active = ?, updated_at = ? WHERE id = ?`
  ).run(visibility, allowedUsernames, passcodeHash, permission, expiresAt, isActive, now, id);

  const updated = db
    .prepare(
      `SELECT s.*, n.title as note_title, n.type as note_type, w.name as workspace_name
       FROM share_links s
       JOIN notes n ON n.id = s.note_id
       JOIN workspaces w ON w.id = n.workspace_id
       WHERE s.id = ?`
    )
    .get(id) as Parameters<typeof mapShareRow>[0];

  res.json({ share: mapShareRow(updated) });
});

app.delete('/api/shares/:id', requireAuth, (req: AuthenticatedRequest, res) => {
  const { id } = req.params;
  const result = db.prepare('DELETE FROM share_links WHERE id = ? AND created_by = ?').run(id, req.user!.id);
  if (result.changes === 0) {
    res.status(404).json({ error: 'Share link not found' });
    return;
  }
  res.json({ ok: true });
});

// Public/Private Share Resolution
function evaluateShareAccess(
  token: string,
  req: AuthenticatedRequest,
  passcode?: string
): {
  status: number;
  error?: string;
  requiresAuth?: boolean;
  requiresPasscode?: boolean;
  share?: ReturnType<typeof mapShareRow>;
  note?: ReturnType<typeof mapNoteRow>;
  ownerId?: string;
} {
  const link = db.prepare('SELECT * FROM share_links WHERE token = ?').get(token) as
    | Parameters<typeof mapShareRow>[0]
    | undefined;
  if (!link) return { status: 404, error: 'Shared link not found' };
  if (link.is_active !== 1) return { status: 410, error: 'This share link has been disabled by its owner' };
  if (link.expires_at && new Date(link.expires_at).getTime() <= Date.now()) {
    return { status: 410, error: 'This share link has expired' };
  }

  let allowedUsernames: string[] = [];
  try {
    allowedUsernames = JSON.parse(link.allowed_usernames) as string[];
  } catch {
    allowedUsernames = [];
  }

  if (link.visibility === 'private') {
    const isCreator = req.user && req.user.id === link.created_by;
    if (!isCreator) {
      if (allowedUsernames.length > 0) {
        if (!req.user) {
          return { status: 401, error: 'Sign in required to view this private note', requiresAuth: true };
        }
        if (!allowedUsernames.includes(req.user.username.toLowerCase())) {
          return { status: 403, error: 'Your account does not have access to this private link' };
        }
      } else if (!link.passcode_hash) {
        // Private link with no passcode requires being logged in
        if (!req.user) {
          return { status: 401, error: 'Sign in required to view this private link', requiresAuth: true };
        }
      }
    }
  }

  if (link.passcode_hash && (!req.user || req.user.id !== link.created_by)) {
    if (!passcode || !verifyPassword(passcode, link.passcode_hash)) {
      return { status: 403, error: 'Passcode required', requiresPasscode: true };
    }
  }

  const noteRow = db
    .prepare('SELECT n.*, w.owner_id FROM notes n JOIN workspaces w ON w.id = n.workspace_id WHERE n.id = ?')
    .get(link.note_id) as (Parameters<typeof mapNoteRow>[0] & { owner_id: string }) | undefined;
  if (!noteRow) return { status: 404, error: 'Shared note no longer exists' };

  return {
    status: 200,
    share: mapShareRow(link),
    note: mapNoteRow(noteRow),
    ownerId: noteRow.owner_id,
  };
}

app.get('/api/public/share/:token', (req: AuthenticatedRequest, res) => {
  const result = evaluateShareAccess(req.params.token, req);
  if (result.status !== 200 || !result.share || !result.note) {
    res.status(result.status).json({
      error: result.error,
      requiresAuth: result.requiresAuth,
      requiresPasscode: result.requiresPasscode,
    });
    return;
  }
  db.prepare('UPDATE share_links SET view_count = view_count + 1 WHERE id = ?').run(result.share.id);
  res.json({ share: result.share, note: result.note });
});

app.post('/api/public/share/:token/verify', (req: AuthenticatedRequest, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : '';
  const result = evaluateShareAccess(req.params.token, req, passcode);
  if (result.status !== 200 || !result.share || !result.note) {
    res.status(result.status).json({
      error: result.error,
      requiresAuth: result.requiresAuth,
      requiresPasscode: result.requiresPasscode,
    });
    return;
  }
  db.prepare('UPDATE share_links SET view_count = view_count + 1 WHERE id = ?').run(result.share.id);
  res.json({ share: result.share, note: result.note });
});

app.put('/api/public/share/:token/note', (req: AuthenticatedRequest, res) => {
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode : undefined;
  const result = evaluateShareAccess(req.params.token, req, passcode);
  if (result.status !== 200 || !result.share || !result.note || !result.ownerId) {
    res.status(result.status).json({
      error: result.error,
      requiresAuth: result.requiresAuth,
      requiresPasscode: result.requiresPasscode,
    });
    return;
  }
  if (result.share.permission !== 'edit') {
    res.status(403).json({ error: 'This share link is read-only' });
    return;
  }

  const title = typeof req.body?.title === 'string' && req.body.title.trim() ? req.body.title.trim().slice(0, 140) : result.note.title;
  const content = typeof req.body?.content === 'string' ? req.body.content : result.note.content;
  const now = new Date().toISOString();
  const actor = req.user ? req.user.username : 'shared-collaborator';

  db.prepare('UPDATE notes SET title = ?, content = ?, updated_by = ?, updated_at = ? WHERE id = ?').run(
    title,
    content,
    actor,
    now,
    result.note.id
  );

  const row = db.prepare('SELECT * FROM notes WHERE id = ?').get(result.note.id) as Parameters<typeof mapNoteRow>[0];
  const updatedNote = mapNoteRow(row);
  broadcastToUser(result.ownerId, {
    type: 'note:updated',
    payload: updatedNote,
    timestamp: now,
  });
  res.json({ note: updatedNote });
});

// ---------- VITE / STATIC MOUNTING ----------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production' && fs.existsSync(path.resolve(process.cwd(), 'dist/index.html'));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: !disableHmr,
        ws: disableHmr ? false : { server, path: '/__vite_hmr' },
      },
      appType: 'spa',
    });
    if (disableHmr) {
      // Vite 8 in middlewareMode with ws:false still serves /@vite/client that tries
      // to open a WebSocket on port 24678. Stub out only the WS transport methods so
      // style injection and module loading keep working without WebSocket errors.
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const result = await vite.transformRequest('/@vite/client');
          if (!result) return next();
          const code = result.code
            .replace(
              'async connect(handlers) {',
              'async connect() { return; }, async _disabledConnect(handlers) {'
            )
            .replace('await wsTransport.disconnect();', 'return;')
            .replace('wsTransport.send(data);', 'return;');
          res.type('application/javascript').set('Cache-Control', 'no-cache').send(code);
        } catch (err) {
          next(err);
        }
      });
    }
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
    server.on('upgrade', (req, socket) => {
      let pathname = '';
      try {
        pathname = new URL(req.url || '/', 'http://localhost').pathname;
      } catch {
        socket.destroy();
        return;
      }
      if (pathname !== '/ws') {
        socket.destroy();
      }
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Concept server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Concept server:', err);
  process.exit(1);
});
