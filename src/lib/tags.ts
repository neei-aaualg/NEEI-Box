// Tags live in their own table (see prisma/schema.prisma). Two names that
// differ only in case, accents or spacing ("Exame", "exame ") share a slug
// and are the same tag. The tags migration builds slugs the same way.

import { LIMITS } from '@/lib/validation';

export type Tag = { name: string; slug: string };

export function normalizeTagName(value: string): string {
  return value.trim().replace(/\s+/g, ' ');
}

export function tagSlug(name: string): string {
  return normalizeTagName(name)
    .toLocaleLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '');
}

// Validates the tag names sent with an upload. Returns null when a value is
// not a string, a name is too long or there are too many tags. Empty names
// and repeats are dropped.
export function parseTagNames(values: unknown[]): Tag[] | null {
  const tags: Tag[] = [];
  const seen = new Set<string>();

  for (const value of values) {
    if (typeof value !== 'string') return null;

    const name = normalizeTagName(value);
    if (!name) continue;
    if (name.length > LIMITS.tagName) return null;

    const slug = tagSlug(name);
    if (seen.has(slug)) continue;

    seen.add(slug);
    tags.push({ name, slug });
  }

  return tags.length > LIMITS.tagsPerMaterial ? null : tags;
}

export function materialHasTag(
  material: { tags: Tag[] },
  slug: string
): boolean {
  return material.tags.some((tag) => tag.slug === slug);
}
