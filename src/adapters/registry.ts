import { ExecutionAdapter } from './types';

export class AdapterRegistry {
  private readonly adapters = new Map<string, ExecutionAdapter>();

  register(adapter: ExecutionAdapter): this {
    if (this.adapters.has(adapter.id)) {
      throw new Error(`An adapter with id "${adapter.id}" is already registered.`);
    }
    this.adapters.set(adapter.id, adapter);
    return this;
  }

  all(): ExecutionAdapter[] {
    return [...this.adapters.values()];
  }

  adaptersFor(types: readonly string[]): ExecutionAdapter[] {
    return this.all().filter((adapter) => adapter.detect(types));
  }
}
