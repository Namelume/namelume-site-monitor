export const MAX_AT_ONCE = 4;
export const PAUSE_MS = 500;

/** Runs checks a few at a time, with a short pause between starts, so no server is flooded. */
export class CheckQueue {
  readonly #run: (id: string) => Promise<void>;
  readonly #sleep: (ms: number) => Promise<void>;
  readonly #onChange: () => void;
  readonly #waiting = new Set<string>();
  readonly #checking = new Set<string>();
  #starting = false;

  constructor(options: {
    run: (id: string) => Promise<void>;
    sleep: (ms: number) => Promise<void>;
    onChange: () => void;
  }) {
    this.#run = options.run;
    this.#sleep = options.sleep;
    this.#onChange = options.onChange;
  }

  /** Adds sites to the queue. A site that is already waiting or being checked is not added twice. */
  add(ids: string[]): void {
    for (const id of ids) if (!this.#checking.has(id)) this.#waiting.add(id);
    this.#onChange();
    void this.#start();
  }

  remove(id: string): void {
    this.#waiting.delete(id);
  }

  busy(): Record<string, 'waiting' | 'checking'> {
    return Object.fromEntries([
      ...[...this.#waiting].map((id) => [id, 'waiting'] as const),
      ...[...this.#checking].map((id) => [id, 'checking'] as const),
    ]);
  }

  async #start(): Promise<void> {
    if (this.#starting) return;
    this.#starting = true;
    while (this.#checking.size < MAX_AT_ONCE) {
      const [id] = this.#waiting;
      if (id === undefined) break;
      this.#waiting.delete(id);
      this.#checking.add(id);
      this.#onChange();
      void this.#finish(id);
      await this.#sleep(PAUSE_MS);
    }
    this.#starting = false;
  }

  async #finish(id: string): Promise<void> {
    try {
      await this.#run(id);
    } catch (error) {
      console.error('A check stopped unexpectedly:', error);
    }
    this.#checking.delete(id);
    this.#onChange();
    void this.#start();
  }
}
