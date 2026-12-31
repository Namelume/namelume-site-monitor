import type { Site, SiteResult } from '../engine/types.ts';

/** One website in the user's list, with its latest results. */
export interface TrackedSite {
  id: string;
  site: Site;
  /** Client name. May be empty. */
  label: string;
  note: string;
  result?: SiteResult;
  /** The site turned red and the user has not been told yet. */
  alertPending?: boolean;
  /** The day of the last notification about this site, for example "2026-12-29". */
  alertedOn?: string;
}

export interface SiteInput {
  address: string;
  label: string;
  note: string;
}

export interface AppState {
  sites: TrackedSite[];
  /** Sites being checked now, or waiting for their turn. */
  busy: Record<string, 'waiting' | 'checking'>;
  /** A problem the user should know about, for example that saving failed. */
  notice?: string;
}

export interface SkippedLine {
  line: number;
  text: string;
  reason: string;
}

export interface ImportSummary {
  added: number;
  skipped: SkippedLine[];
}

export type ImportReply =
  { kind: 'cancelled' } | { kind: 'failed'; reason: string } | ({ kind: 'done' } & ImportSummary);

export type ExportReply =
  { kind: 'cancelled' } | { kind: 'failed'; reason: string } | { kind: 'done'; path: string };

export type SaveResult = { ok: true; id: string } | { ok: false; reason: string };

/** Everything the window is allowed to ask the app to do. */
export interface AppApi {
  getState(): Promise<AppState>;
  onState(listener: (state: AppState) => void): () => void;
  addSite(input: SiteInput): Promise<SaveResult>;
  editSite(id: string, input: SiteInput): Promise<SaveResult>;
  deleteSite(id: string): Promise<void>;
  checkAll(): Promise<void>;
  checkSite(id: string): Promise<void>;
  /** Opens a file picker and imports the chosen CSV file. */
  importSites(): Promise<ImportReply>;
  /** Opens a "save as" box and writes the CSV file. */
  exportSites(): Promise<ExportReply>;
  dismissNotice(): Promise<void>;
  openNamelume(): Promise<void>;
  getVersion(): Promise<string>;
}
