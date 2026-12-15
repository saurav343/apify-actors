import { randomBytes } from 'node:crypto';
import type { ExtractionRecipe, FieldMappingRule } from '../../browser-extractor/src/index.ts';

export class RecipeStore {
  private readonly recipes = new Map<string, ExtractionRecipe>();

  list(): ExtractionRecipe[] {
    return [...this.recipes.values()];
  }

  get(id: string): ExtractionRecipe | undefined {
    return this.recipes.get(id);
  }

  upsert(input: {
    id?: string;
    name: string;
    hostPattern: string;
    pathPattern?: string;
    actorIds: string[];
    mode: 'single' | 'list';
    itemSelector?: string;
    fields: FieldMappingRule[];
    notes?: string;
  }): ExtractionRecipe {
    const id = input.id?.trim() || `rcp_${randomBytes(6).toString('hex')}`;
    const existing = this.recipes.get(id);
    const now = new Date().toISOString();
    const recipe: ExtractionRecipe = {
      id,
      name: input.name.trim(),
      version: existing ? existing.version + 1 : 1,
      hostPattern: input.hostPattern.trim(),
      ...(input.pathPattern ? { pathPattern: input.pathPattern.trim() } : {}),
      actorIds: input.actorIds.length ? input.actorIds : ['*'],
      mode: input.mode,
      ...(input.itemSelector ? { itemSelector: input.itemSelector } : {}),
      fields: input.fields,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      ...(input.notes ? { notes: input.notes } : {}),
    };
    this.recipes.set(id, recipe);
    return recipe;
  }

  delete(id: string): boolean {
    return this.recipes.delete(id);
  }
}
