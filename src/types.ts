export type UserRole = 'admin' | 'editor' | 'viewer';

export interface UserPermissions {
  canCreateWorkspace: boolean;
  canSharePublic: boolean;
  canManageTags: boolean;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  role: UserRole;
  permissions: UserPermissions;
  isActive: boolean;
  isEnvAdmin?: boolean;
  isLocalAdmin?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AccountRequest {
  id: string;
  username: string;
  displayName: string;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
}

export interface Workspace {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  color: string;
  createdAt: string;
  updatedAt: string;
}

export interface Folder {
  id: string;
  workspaceId: string;
  parentId: string | null;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export type ItemType = 'note' | 'canvas' | 'diagram';

export interface Category {
  id: string;
  workspaceId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface Tag {
  id: string;
  workspaceId: string;
  name: string;
  createdAt: string;
}

export interface NoteItem {
  id: string;
  workspaceId: string;
  folderId: string | null;
  categoryId: string | null;
  title: string;
  type: ItemType;
  content: string;
  tags: string[];
  sortOrder: number;
  createdBy: string;
  updatedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShareLink {
  id: string;
  noteId: string;
  noteTitle?: string;
  noteType?: ItemType;
  workspaceName?: string;
  createdBy: string;
  token: string;
  visibility: 'public' | 'private';
  allowedUsernames: string[];
  hasPasscode: boolean;
  permission: 'view' | 'edit';
  expiresAt: string | null;
  isActive: boolean;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
}

// Excalidraw-style Canvas Data
export type CanvasElementType =
  | 'rect'
  | 'ellipse'
  | 'diamond'
  | 'line'
  | 'arrow'
  | 'freedraw'
  | 'text'
  | 'sticky';

export interface CanvasElement {
  id: string;
  type: CanvasElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  strokeColor: string;
  fillColor: string;
  strokeWidth: number;
  roughness: number;
  opacity: number;
  text?: string;
  fontSize?: number;
  points?: Array<{ x: number; y: number }>;
  seed: number;
}

export interface CanvasScene {
  elements: CanvasElement[];
  background?: string;
}

// Draw.io-style Diagram Data
export type DiagramNodeShape =
  | 'rect'
  | 'rounded'
  | 'diamond'
  | 'cylinder'
  | 'document'
  | 'cloud'
  | 'group';

export type PortSide = 'top' | 'right' | 'bottom' | 'left';

export interface DiagramNode {
  id: string;
  shape: DiagramNodeShape;
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  fillColor: string;
  strokeColor: string;
  textColor: string;
  fontSize: number;
  borderStyle?: 'solid' | 'dashed';
}

export interface DiagramEdge {
  id: string;
  sourceId: string;
  targetId: string;
  sourcePort: PortSide;
  targetPort: PortSide;
  label?: string;
  routing: 'orthogonal' | 'curved' | 'straight';
  strokeColor: string;
  strokeWidth: number;
  dashed?: boolean;
  arrowEnd: boolean;
  arrowStart?: boolean;
}

export interface DiagramScene {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export interface SyncEvent {
  type:
    | 'workspace:created'
    | 'workspace:updated'
    | 'workspace:deleted'
    | 'folder:created'
    | 'folder:updated'
    | 'folder:deleted'
    | 'note:created'
    | 'note:updated'
    | 'note:deleted'
    | 'category:updated'
    | 'tag:updated'
    | 'share:updated'
    | 'bulk:updated'
    | 'presence:update';
  payload: unknown;
  originClientId?: string;
  timestamp: string;
}

export type MigrationSource = 'notion' | 'onenote';

export interface MigrationRecord {
  id: string;
  userId: string;
  source: MigrationSource;
  workspaceId: string | null;
  workspaceName: string;
  fileName: string;
  foldersCreated: number;
  notesImported: number;
  notesSkipped: number;
  status: 'completed' | 'partial' | 'failed';
  createdAt: string;
}
