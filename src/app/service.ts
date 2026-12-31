import { randomUUID } from 'node:crypto';
import type { RegistryDirectory } from '../engine/bootstrap.ts';
import { checkSite, refreshResult } from '../engine/checkSite.ts';
import { parseSite } from '../engine/domain.ts';
import type { Network, Site, SiteResult } from '../engine/types.ts';
import type { AppState, ImportSummary, SaveResult, SiteInput, TrackedSite } from './api.ts';
import { readSites, skipped, writeSites } from './csv.ts';
import { CheckQueue } from './queue.ts';
import { calendarDay, isDue, RETRY_MS } from './schedule.ts';
import type { SiteStore } from './store.ts';

const MAX_LABEL = 100;
const MAX_NOTE = 1000;

/** A message for the user, shown outside the window. */
export interface Alert {
  title: string;
  body: string;
}

/** The user's list and everything that can be done with it. Knows nothing about windows. */
export class SiteService {
  readonly #store: SiteStore;
  readonly #network: Network;
  readonly #directory: RegistryDirectory;
  readonly #onChange: (state: AppState) => void;
  readonly #onAlert: (alert: Alert) => void;
  readonly #queue: CheckQueue;
  #sites: TrackedSite[] = [];
  #notice: string | undefined;
  /** When each automatic check was started, so a faulty one is not repeated all the time. */
  readonly #tried = new Map<string, number>();

  constructor(options: {
    store: SiteStore;
    network: Network;
    directory: RegistryDirectory;
    onChange: (state: AppState) => void;
    onAlert: (alert: Alert) => void;
  }) {
    this.#store = options.store;
    this.#network = options.network;
    this.#directory = options.directory;
    this.#onChange = options.onChange;
    this.#onAlert = options.onAlert;
    this.#queue = new CheckQueue({
      run: (id) => this.#check(id),
      sleep: (ms) => this.#network.sleep(ms),
      onChange: () => {
        this.#changed();
        this.#sendAlerts();
      },
    });
  }

  async load(): Promise<void> {
    const { sites, damagedCopy } = await this.#store.load();
    this.#sites = sites;
    if (damagedCopy) {
      this.#notice = `Your saved list could not be read, so the app started with an empty one. The old file is kept here: ${damagedCopy}`;
    }
    this.checkDue();
    this.#sendAlerts();
  }

  state(): AppState {
    const now = this.#network.now();
    return {
      sites: this.#sites.map((entry) =>
        entry.result ? { ...entry, result: refreshResult(entry.result, now) } : entry,
      ),
      busy: this.#queue.busy(),
      ...(this.#notice && { notice: this.#notice }),
    };
  }

  async add(input: SiteInput): Promise<SaveResult> {
    const parsed = this.#parse(input);
    if (!parsed.ok) return parsed;
    const entry: TrackedSite = { id: randomUUID(), ...parsed.fields };
    this.#sites = [...this.#sites, entry];
    this.#queue.add([entry.id]);
    await this.#save();
    return { ok: true, id: entry.id };
  }

  async edit(id: string, input: SiteInput): Promise<SaveResult> {
    const old = this.#find(id);
    if (!old) return { ok: false, reason: 'This website is no longer in your list.' };
    const parsed = this.#parse(input, id);
    if (!parsed.ok) return parsed;
    const sameSite = parsed.fields.site.host === old.site.host;
    // Results of the old address say nothing about the new one.
    this.#replace(sameSite ? { ...old, ...parsed.fields } : { id, ...parsed.fields });
    if (!sameSite) this.#queue.add([id]);
    await this.#save();
    return { ok: true, id };
  }

  async delete(id: string): Promise<void> {
    this.#sites = this.#sites.filter((entry) => entry.id !== id);
    this.#queue.remove(id);
    await this.#save();
  }

  /** Adds every website in a CSV file. Saves once, at the end. */
  async importCsv(text: string): Promise<ImportSummary> {
    const summary: ImportSummary = { added: 0, skipped: [] };
    const added: string[] = [];
    for (const { line, input } of readSites(text)) {
      const parsed = this.#parse(input);
      if (parsed.ok) {
        const entry: TrackedSite = { id: randomUUID(), ...parsed.fields };
        this.#sites = [...this.#sites, entry];
        added.push(entry.id);
      } else {
        summary.skipped.push(skipped(line, input.address, parsed.reason));
      }
    }
    summary.added = added.length;
    if (added.length > 0) {
      this.#queue.add(added);
      await this.#save();
    }
    return summary;
  }

  exportCsv(): string {
    return writeSites(this.state().sites);
  }

  /** Checks the websites whose last check is too old. Called at the start and every few minutes. */
  checkDue(): void {
    const now = this.#network.now();
    const due = this.#sites.filter(
      (entry) =>
        isDue(entry, now) && Math.abs(now.getTime() - (this.#tried.get(entry.id) ?? 0)) >= RETRY_MS,
    );
    if (due.length === 0) return;
    for (const { id } of due) this.#tried.set(id, now.getTime());
    this.#queue.add(due.map((entry) => entry.id));
  }

  checkAll(): void {
    this.#queue.add(this.#sites.map((entry) => entry.id));
  }

  checkOne(id: string): void {
    if (this.#find(id)) this.#queue.add([id]);
  }

  dismissNotice(): void {
    this.#notice = undefined;
    this.#changed();
  }

  #find(id: string): TrackedSite | undefined {
    return this.#sites.find((entry) => entry.id === id);
  }

  #replace(changed: TrackedSite): void {
    this.#sites = this.#sites.map((entry) => (entry.id === changed.id ? changed : entry));
  }

  #parse(
    input: SiteInput,
    ownId?: string,
  ):
    | { ok: true; fields: { site: Site; label: string; note: string } }
    | { ok: false; reason: string } {
    const parsed = parseSite(input.address);
    if (!parsed.ok) return parsed;
    const label = input.label.trim();
    const note = input.note.trim();
    if (label.length > MAX_LABEL) {
      return { ok: false, reason: `The client name can have up to ${MAX_LABEL} characters.` };
    }
    if (note.length > MAX_NOTE) {
      return { ok: false, reason: `The note can have up to ${MAX_NOTE} characters.` };
    }
    const { domain } = parsed.site;
    if (this.#sites.some((entry) => entry.id !== ownId && entry.site.domain === domain)) {
      return { ok: false, reason: `${domain} is already in your list.` };
    }
    return { ok: true, fields: { site: parsed.site, label, note } };
  }

  async #check(id: string): Promise<void> {
    for (;;) {
      const before = this.#find(id);
      if (!before) return;
      let result: SiteResult;
      try {
        result = await checkSite(before.site, this.#network, this.#directory);
      } catch (error) {
        console.error(`The check of ${before.site.host} stopped:`, error);
        this.#notice = `The check of ${before.site.host} stopped because of a fault in the app. Please try again.`;
        return;
      }
      const after = this.#find(id);
      if (!after) return; // Deleted while it was being checked.
      if (after.site.host !== before.site.host) continue; // Edited meanwhile: check the new one.
      const turnedRed = result.status === 'red' && before.result?.status !== 'red';
      const stillPending = result.status === 'red' && after.alertPending === true;
      this.#replace({ ...after, result, alertPending: turnedRed || stillPending });
      await this.#save();
      return;
    }
  }

  /**
   * Tells the user about websites that turned red: once per site per day, and in one message
   * when there are several. Waits until all running checks are done.
   */
  #sendAlerts(): void {
    if (Object.keys(this.#queue.busy()).length > 0) return;
    const pending = this.#sites.filter((entry) => entry.alertPending);
    if (pending.length === 0) return;
    const today = calendarDay(this.#network.now());
    const news = pending.filter((entry) => entry.alertedOn !== today);
    this.#sites = this.#sites.map((entry) =>
      entry.alertPending
        ? { ...entry, alertPending: false, ...(news.includes(entry) && { alertedOn: today }) }
        : entry,
    );
    void this.#save();
    const [first] = news;
    if (!first?.result) return;
    if (news.length === 1) {
      const { domainExpiry, ssl, dns, web } = first.result;
      const cause = [domainExpiry, dns, ssl, web].find((check) => check.status === 'red');
      const name = first.label ? `${first.site.domain} (${first.label})` : first.site.domain;
      this.#onAlert({ title: `${name} needs attention`, body: cause?.reason ?? '' });
      return;
    }
    const names = news.slice(0, 5).map((entry) => entry.site.domain);
    const more = news.length > names.length ? ` and ${news.length - names.length} more` : '';
    this.#onAlert({
      title: `${news.length} websites need attention`,
      body: `${names.join(', ')}${more}`,
    });
  }

  async #save(): Promise<void> {
    try {
      await this.#store.save(this.#sites);
    } catch {
      this.#notice =
        'Your latest changes could not be saved to this computer. Check that the disk is not full.';
    }
    this.#changed();
  }

  #changed(): void {
    this.#onChange(this.state());
  }
}
