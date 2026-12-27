import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronDown,
  KeyRound,
  Pencil,
  Search,
  Shield,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import type { AccountRequest, User, UserPermissions, UserRole } from '../types';

interface AdminDashboardProps {
  currentUser: User;
  onClose: () => void;
  embedded?: boolean;
}

export const AdminDashboard: React.FC<AdminDashboardProps> = ({ currentUser, onClose, embedded = false }) => {
  const [users, setUsers] = useState<User[]>([]);
  const [requests, setRequests] = useState<AccountRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tab, setTab] = useState<'requests' | 'users' | 'create'>('users');
  const [searchQuery, setSearchQuery] = useState('');

  // Create user form
  const [newUsername, setNewUsername] = useState('');
  const [newDisplayName, setNewDisplayName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('editor');
  const [newPerms, setNewPerms] = useState<UserPermissions>({
    canCreateWorkspace: true,
    canSharePublic: true,
    canManageTags: true,
  });

  // Inline user editing state
  const [approvalRoles, setApprovalRoles] = useState<Record<string, UserRole>>({});
  const [resetPwUserId, setResetPwUserId] = useState<string | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [editingNameUserId, setEditingNameUserId] = useState<string | null>(null);
  const [editingNameValue, setEditingNameValue] = useState('');
  const [confirmDeleteUserId, setConfirmDeleteUserId] = useState<string | null>(null);

  const showNotice = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((prev) => (prev === msg ? null : prev));
    }, 3000);
  };

  const loadAdminData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [uRes, rRes] = await Promise.all([
        apiFetch<{ users: User[] }>('/api/admin/users'),
        apiFetch<{ requests: AccountRequest[] }>('/api/admin/requests'),
      ]);
      setUsers(uRes.users);
      setRequests(rRes.requests);
      if (rRes.requests.some((r) => r.status === 'pending')) {
        setTab('requests');
      } else {
        setTab('users');
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to load user management console');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAdminData();
  }, []);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.role.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const handleApprove = async (reqId: string) => {
    const role = approvalRoles[reqId] || 'editor';
    setError(null);
    try {
      const res = await apiFetch<{ user: User }>(`/api/admin/requests/${reqId}/approve`, {
        method: 'POST',
        body: JSON.stringify({ role }),
      });
      setUsers((prev) => [res.user, ...prev]);
      setRequests((prev) =>
        prev.map((r) => (r.id === reqId ? { ...r, status: 'approved', reviewedAt: new Date().toISOString() } : r))
      );
      showNotice(`Approved @${res.user.username}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Approval failed');
    }
  };

  const handleReject = async (reqId: string) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/requests/${reqId}/reject`, { method: 'POST' });
      setRequests((prev) =>
        prev.map((r) => (r.id === reqId ? { ...r, status: 'rejected', reviewedAt: new Date().toISOString() } : r))
      );
      showNotice('Account request rejected');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Rejection failed');
    }
  };

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const res = await apiFetch<{ user: User }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username: newUsername,
          displayName: newDisplayName,
          password: newPassword,
          role: newRole,
          permissions: newPerms,
        }),
      });
      setUsers((prev) => [res.user, ...prev]);
      setNewUsername('');
      setNewDisplayName('');
      setNewPassword('');
      setNewRole('editor');
      setNewPerms({
        canCreateWorkspace: true,
        canSharePublic: true,
        canManageTags: true,
      });
      setTab('users');
      showNotice(`Created user @${res.user.username}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to create user');
    }
  };

  const handleUpdateUser = async (
    userId: string,
    patch: Record<string, unknown>,
    successMessage?: string
  ) => {
    setError(null);
    try {
      const res = await apiFetch<{ user: User }>(`/api/admin/users/${userId}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.user : u)));
      if (resetPwUserId === userId) {
        setResetPwUserId(null);
        setResetPwValue('');
      }
      if (editingNameUserId === userId) {
        setEditingNameUserId(null);
        setEditingNameValue('');
      }
      if (successMessage) {
        showNotice(successMessage);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Update failed');
    }
  };

  const handleDeleteUser = async (userId: string, username: string) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${userId}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u.id !== userId));
      setConfirmDeleteUserId(null);
      showNotice(`Deleted user @${username}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Delete failed');
    }
  };

  const pendingCount = requests.filter((r) => r.status === 'pending').length;
  const activeCount = users.filter((u) => u.isActive).length;

  const headerContent = (
    <div
      className={
        embedded
          ? 'px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-3 bg-white dark:bg-slate-950'
          : 'px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4'
      }
    >
      <div className="flex items-center gap-3 min-w-0 flex-1">
        {embedded ? (
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 w-10 h-10 text-slate-700 dark:text-slate-200 shrink-0"
            aria-label="Back to Profile"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
        ) : (
          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
        )}
        <div className="min-w-0">
          <h2
            className={`font-display font-bold text-slate-900 dark:text-white truncate ${
              embedded ? 'text-base' : 'text-lg'
            }`}
          >
            User Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
            Local administrator · {activeCount} active of {users.length} total
          </p>
        </div>
      </div>
      {!embedded && (
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
          aria-label="Close user management"
        >
          <X className="w-5 h-5" />
        </button>
      )}
    </div>
  );

  const tabsContent = (
    <div
      className={`${
        embedded ? 'px-4' : 'px-6'
      } pt-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 overflow-x-auto`}
    >
      <button
        type="button"
        onClick={() => setTab('users')}
        className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
          tab === 'users'
            ? 'border-blue-600 text-blue-600 dark:text-blue-400'
            : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        Users ({users.length})
      </button>
      <button
        type="button"
        onClick={() => setTab('requests')}
        className={`px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
          tab === 'requests'
            ? 'border-blue-600 text-blue-600 dark:text-blue-400'
            : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        Requests ({pendingCount})
      </button>
      <button
        type="button"
        onClick={() => setTab('create')}
        className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
          tab === 'create'
            ? 'border-blue-600 text-blue-600 dark:text-blue-400'
            : 'border-transparent text-slate-500 hover:text-slate-900 dark:hover:text-white'
        }`}
      >
        <UserPlus className="w-3.5 h-3.5" />
        <span>Add User</span>
      </button>
    </div>
  );

  const bodyInner = (
    <>
          {error && (
            <div className="mb-4 rounded-lg border border-red-200 dark:border-red-900/60 bg-red-50 dark:bg-red-950/40 px-3 py-2 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {notice && (
            <div className="mb-4 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          {loading ? (
            <div className="py-12 text-center text-sm text-slate-400">Loading directory…</div>
          ) : tab === 'requests' ? (
            <div className="space-y-3">
              {requests.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No account requests submitted yet.
                </p>
              ) : (
                requests.map((reqItem) => (
                  <div
                    key={reqItem.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                        <span>{reqItem.displayName}</span>
                        <span className="text-xs font-mono text-slate-500">@{reqItem.username}</span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-400">
                        {reqItem.reason || 'No note provided'} · Requested{' '}
                        {new Date(reqItem.createdAt).toLocaleString()}
                      </p>
                    </div>

                    {reqItem.status === 'pending' ? (
                      <div className="flex items-center gap-2 shrink-0">
                        <div className="relative">
                          <select
                            value={approvalRoles[reqItem.id] || 'editor'}
                            onChange={(e) =>
                              setApprovalRoles((prev) => ({
                                ...prev,
                                [reqItem.id]: e.target.value as UserRole,
                              }))
                            }
                            className="appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-2.5 pr-7 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                            <option value="admin">Admin</option>
                          </select>
                          <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                        </div>
                        <button
                          type="button"
                          onClick={() => handleApprove(reqItem.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-medium"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>Approve</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReject(reqItem.id)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 px-3 py-1.5 text-xs font-medium"
                        >
                          <X className="w-3.5 h-3.5" />
                          <span>Reject</span>
                        </button>
                      </div>
                    ) : (
                      <span
                        className={`text-xs font-medium capitalize ${
                          reqItem.status === 'approved' ? 'text-emerald-600' : 'text-slate-400'
                        }`}
                      >
                        {reqItem.status}
                      </span>
                    )}
                  </div>
                ))
              )}
            </div>
          ) : tab === 'users' ? (
            <div className="space-y-4">
              {/* Search Filter */}
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search users by name, username, or role…"
                  className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent pl-9 pr-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              {filteredUsers.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-500 border border-dashed border-slate-200 dark:border-slate-800 rounded-xl">
                  No matching user accounts found.
                </p>
              ) : (
                <div className="space-y-3">
                  {filteredUsers.map((u) => {
                    const isSelf = u.id === currentUser.id;
                    const isLocalAdminAccount = Boolean(u.isLocalAdmin || u.isEnvAdmin);
                    const isEditingName = editingNameUserId === u.id;
                    const isConfirmingDelete = confirmDeleteUserId === u.id;
                    return (
                      <div
                        key={u.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-slate-900 dark:text-white">
                              <span>{u.displayName}</span>
                              <span className="text-xs font-mono font-normal text-slate-500">@{u.username}</span>
                              {isLocalAdminAccount && (
                                <span className="text-[11px] font-medium text-blue-600 dark:text-blue-400">
                                  · {u.isEnvAdmin ? 'Local Admin (Env)' : 'Local Admin'}
                                </span>
                              )}
                              {!u.isActive && (
                                <span className="text-[11px] font-medium text-red-600">· Suspended</span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              Joined {new Date(u.createdAt).toLocaleDateString()}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <div className="relative">
                              <select
                                value={u.role}
                                disabled={isLocalAdminAccount}
                                onChange={(e) => {
                                  const role = e.target.value as UserRole;
                                  handleUpdateUser(u.id, { role }, `Updated role for @${u.username}`);
                                }}
                                aria-label={`Role for ${u.username}`}
                                className="appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-2.5 pr-7 py-1.5 text-xs disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
                              >
                                <option value="admin">Admin</option>
                                <option value="editor">Editor</option>
                                <option value="viewer">Viewer</option>
                              </select>
                              <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingName) {
                                  setEditingNameUserId(null);
                                  setEditingNameValue('');
                                } else {
                                  setResetPwUserId(null);
                                  setEditingNameUserId(u.id);
                                  setEditingNameValue(u.displayName);
                                }
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                              title="Edit display name"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit</span>
                            </button>

                            {!u.isEnvAdmin && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingNameUserId(null);
                                  setResetPwUserId(resetPwUserId === u.id ? null : u.id);
                                  setResetPwValue('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                              >
                                <KeyRound className="w-3.5 h-3.5" />
                                <span>Password</span>
                              </button>
                            )}

                            {!isSelf && !isLocalAdminAccount && (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleUpdateUser(
                                      u.id,
                                      { isActive: !u.isActive },
                                      u.isActive ? `Suspended @${u.username}` : `Activated @${u.username}`
                                    )
                                  }
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                                >
                                  {u.isActive ? (
                                    <>
                                      <UserX className="w-3.5 h-3.5 text-amber-600" />
                                      <span>Suspend</span>
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                                      <span>Activate</span>
                                    </>
                                  )}
                                </button>

                                {isConfirmingDelete ? (
                                  <div className="inline-flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteUser(u.id, u.username)}
                                      className="rounded-lg bg-red-600 hover:bg-red-700 text-white px-2.5 py-1.5 text-xs font-medium"
                                    >
                                      Confirm
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteUserId(null)}
                                      className="rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteUserId(u.id)}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                                    title="Delete user"
                                    aria-label={`Delete ${u.username}`}
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            )}
                          </div>
                        </div>

                        {/* Granular Permissions */}
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-300">
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={u.permissions.canCreateWorkspace}
                              disabled={u.role === 'admin'}
                              onChange={(e) =>
                                handleUpdateUser(u.id, {
                                  permissions: { ...u.permissions, canCreateWorkspace: e.target.checked },
                                })
                              }
                            />
                            <span>Create Workspaces</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={u.permissions.canSharePublic}
                              disabled={u.role === 'admin'}
                              onChange={(e) =>
                                handleUpdateUser(u.id, {
                                  permissions: { ...u.permissions, canSharePublic: e.target.checked },
                                })
                              }
                            />
                            <span>Create Public Links</span>
                          </label>
                          <label className="inline-flex items-center gap-1.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={u.permissions.canManageTags}
                              disabled={u.role === 'admin'}
                              onChange={(e) =>
                                handleUpdateUser(u.id, {
                                  permissions: { ...u.permissions, canManageTags: e.target.checked },
                                })
                              }
                            />
                            <span>Manage Tags &amp; Categories</span>
                          </label>
                        </div>

                        {isEditingName && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              const trimmed = editingNameValue.trim();
                              if (trimmed) {
                                handleUpdateUser(
                                  u.id,
                                  { displayName: trimmed },
                                  `Updated name for @${u.username}`
                                );
                              }
                            }}
                            className="flex items-center gap-2 pt-2"
                          >
                            <input
                              type="text"
                              required
                              maxLength={64}
                              value={editingNameValue}
                              onChange={(e) => setEditingNameValue(e.target.value)}
                              placeholder="Display name…"
                              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-medium"
                            >
                              Save Name
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setEditingNameUserId(null);
                                setEditingNameValue('');
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                            >
                              Cancel
                            </button>
                          </form>
                        )}

                        {resetPwUserId === u.id && (
                          <form
                            onSubmit={(e) => {
                              e.preventDefault();
                              if (resetPwValue.length >= 6) {
                                handleUpdateUser(
                                  u.id,
                                  { newPassword: resetPwValue },
                                  `Password reset for @${u.username}`
                                );
                              }
                            }}
                            className="flex items-center gap-2 pt-2"
                          >
                            <input
                              type="password"
                              required
                              minLength={6}
                              maxLength={128}
                              value={resetPwValue}
                              onChange={(e) => setResetPwValue(e.target.value)}
                              placeholder="New password (6+ chars)…"
                              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-blue-600"
                            />
                            <button
                              type="submit"
                              className="rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-medium"
                            >
                              Update Password
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setResetPwUserId(null);
                                setResetPwValue('');
                              }}
                              className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300"
                            >
                              Cancel
                            </button>
                          </form>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          ) : (
            <form onSubmit={handleCreateUser} className="max-w-lg space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="alex"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Display Name
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={64}
                    value={newDisplayName}
                    onChange={(e) => setNewDisplayName(e.target.value)}
                    placeholder="Alex Morgan"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Initial Password
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    maxLength={128}
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Minimum 6 characters"
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-transparent px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Role
                  </label>
                  <div className="relative">
                    <select
                      value={newRole}
                      onChange={(e) => {
                        const r = e.target.value as UserRole;
                        setNewRole(r);
                        setNewPerms({
                          canCreateWorkspace: r !== 'viewer',
                          canSharePublic: r !== 'viewer',
                          canManageTags: r !== 'viewer',
                        });
                      }}
                      className="appearance-none w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 pl-3 pr-8 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      <option value="editor">Editor</option>
                      <option value="viewer">Viewer</option>
                      <option value="admin">Admin</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
                  </div>
                </div>
              </div>

              <div className="space-y-2 pt-2">
                <span className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Permissions
                </span>
                <div className="flex flex-wrap gap-4 text-xs text-slate-600 dark:text-slate-300">
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newPerms.canCreateWorkspace}
                      onChange={(e) =>
                        setNewPerms((p) => ({ ...p, canCreateWorkspace: e.target.checked }))
                      }
                    />
                    <span>Create Workspaces</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newPerms.canSharePublic}
                      onChange={(e) => setNewPerms((p) => ({ ...p, canSharePublic: e.target.checked }))}
                    />
                    <span>Public Share Links</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      checked={newPerms.canManageTags}
                      onChange={(e) => setNewPerms((p) => ({ ...p, canManageTags: e.target.checked }))}
                    />
                    <span>Manage Tags &amp; Categories</span>
                  </label>
                </div>
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-medium text-sm px-4 py-2.5 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                <span>Create User Account</span>
              </button>
            </form>
          )}
    </>
  );

  if (embedded) {
    return (
      <div className="w-full bg-white dark:bg-slate-950">
        {headerContent}
        {tabsContent}
        <div className="p-4">{bodyInner}</div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[90vh] flex flex-col rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-2xl overflow-hidden">
        {headerContent}
        {tabsContent}
        <div className="flex-1 overflow-y-auto p-6">{bodyInner}</div>
      </div>
    </div>
  );
};
