// Remembers every item path created by tests, so cleanup knows what to delete.
export class CreatedSecretsTracker {
  private readonly paths: string[] = [];

  // Registers a path once (calling it twice for the same path is harmless).
  track(path: string): void {
    if (!this.paths.includes(path)) {
      this.paths.push(path);
    }
  }

  // Forgets a path after it was deleted, so later cleanups do not try it again.
  untrack(path: string): void {
    const index = this.paths.indexOf(path);
    if (index !== -1) {
      this.paths.splice(index, 1);
    }
  }

  list(): readonly string[] {
    return this.paths;
  }
}
