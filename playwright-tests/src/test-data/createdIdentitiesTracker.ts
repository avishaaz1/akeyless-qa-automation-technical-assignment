// The role and the key (auth method) of one temporary test identity.
export interface TemporaryIdentityNames {
  roleName: string;
  authMethodName: string;
}

// Remembers every temporary identity created by a test, so cleanup knows what to delete.
export class CreatedIdentitiesTracker {
  private readonly identities: TemporaryIdentityNames[] = [];

  track(names: TemporaryIdentityNames): void {
    this.identities.push(names);
  }

  // Forgets an identity after it was deleted.
  untrack(names: TemporaryIdentityNames): void {
    const index = this.identities.indexOf(names);
    if (index !== -1) {
      this.identities.splice(index, 1);
    }
  }

  list(): readonly TemporaryIdentityNames[] {
    return this.identities;
  }
}
