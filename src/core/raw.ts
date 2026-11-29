// Minimal shapes of the REST data Baton consumes. The Forge layer (src/forge/*) fetches
// and normalizes into these; src/core/* only ever sees these shapes. Pure types.

import type { ISODate, Person } from './types';

/** Atlassian Document Format node (loose). */
export interface AdfNode {
  type: string;
  text?: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
  marks?: { type: string; attrs?: Record<string, unknown> }[];
}

export interface JiraUser {
  accountId: string;
  displayName: string;
  accountType?: 'atlassian' | 'app' | 'customer' | string;
  active?: boolean;
  avatarUrls?: Record<string, string>;
}

export interface JiraComment {
  id: string;
  author: JiraUser;
  created: ISODate; // timestamp
  updated?: ISODate;
  body: AdfNode | string; // ADF doc from REST v3; string tolerated
  /** Set when the comment is restricted to a role or group. */
  visibility?: { type: string; value: string } | null;
  /** false for a JSM internal note. */
  jsdPublic?: boolean;
}

export interface JiraChangeItem {
  field: string; // "status" | "assignee" | "priority" | "duedate" | "resolution" | ...
  fieldId?: string;
  from?: string | null;
  fromString?: string | null;
  to?: string | null;
  toString?: string | null;
}

export interface JiraHistory {
  id: string;
  author?: JiraUser;
  created: ISODate; // timestamp
  items: JiraChangeItem[];
}

export interface JiraIssueLink {
  type: { name: string; inward: string; outward: string };
  outwardIssue?: { key: string; fields?: { summary?: string; status?: { statusCategory?: { key: string } } } };
  inwardIssue?: { key: string; fields?: { summary?: string; status?: { statusCategory?: { key: string } } } };
}

export interface JiraIssue {
  id: string;
  key: string;
  fields: {
    summary: string;
    status?: { name: string; statusCategory?: { key: 'new' | 'indeterminate' | 'done' | string } };
    priority?: { name: string } | null;
    duedate?: ISODate | null; // "2026-12-27"
    assignee?: JiraUser | null;
    reporter?: JiraUser | null;
    issuelinks?: JiraIssueLink[];
    comment?: { comments: JiraComment[]; total?: number };
    updated?: ISODate;
    created?: ISODate;
    resolutiondate?: ISODate | null;
    project?: { key: string; name?: string };
    issuetype?: { name: string };
    labels?: string[];
  };
  changelog?: { histories: JiraHistory[] };
}

/** Confluence page, normalized by the Forge layer from v2 + CQL results. */
export interface RawPage {
  id: string;
  title: string;
  spaceKey?: string;
  url: string; // absolute
  ownerId?: string; // v2 ownerId
  authorId?: string; // creator
  createdAt?: ISODate;
  lastEditedBy?: Person;
  lastEditedAt?: ISODate;
  /** Editors other than the owner in the last 30 days, newest first. */
  recentEditors?: { person: Person; at: ISODate }[];
  openFooterComments: number;
  openInlineComments: number;
  /** Newest open comments, max 5. */
  comments?: { by: Person; at: ISODate; excerpt: string }[];
  tasks?: { id: string; text: string; due?: ISODate; assigneeId?: string }[];
}

/** Jira product event payload as delivered to a Forge trigger (fields Baton reads). */
export interface JiraEvent {
  eventType: string; // "avi:jira:updated:issue" | "avi:jira:commented:issue" | "avi:jira:assigned:issue"
  issue: { id: string; key: string; fields?: Partial<JiraIssue['fields']> };
  atlassianId?: string; // actor accountId
  user?: { accountId: string; displayName?: string };
  changelog?: { id?: string; items: JiraChangeItem[] };
  comment?: { id: string; author?: JiraUser; body?: AdfNode | string; created?: ISODate; visibility?: { type: string; value: string } | null; jsdPublic?: boolean };
  timestamp?: number; // epoch ms
  selfGenerated?: boolean;
}
