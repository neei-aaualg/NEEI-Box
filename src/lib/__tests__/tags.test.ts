import { describe, it, expect } from 'vitest';
import {
  isValidNewTagName,
  materialHasTag,
  normalizeTagName,
  parseTagNames,
  tagSlug,
} from '@/lib/tags';

describe('normalizeTagName', () => {
  it('trims and collapses whitespace', () => {
    expect(normalizeTagName('  Época \t  normal \n')).toBe('Época normal');
  });
});

describe('tagSlug', () => {
  it('lowercases and removes accents', () => {
    expect(tagSlug('Frequências')).toBe('frequencias');
    expect(tagSlug('ÉPOCA  Normal ')).toBe('epoca normal');
  });

  it('gives the same slug to spelling variants', () => {
    expect(tagSlug('Exame')).toBe(tagSlug(' exame '));
    expect(tagSlug('Resolução')).toBe(tagSlug('resolucao'));
  });
});

describe('parseTagNames', () => {
  it('returns an empty list when there are no tags', () => {
    expect(parseTagNames([])).toEqual([]);
    expect(parseTagNames(['', '   '])).toEqual([]);
  });

  it('keeps the first spelling of each tag, in order', () => {
    expect(parseTagNames([' Exame ', 'Resumos', 'exame', 'EXAME'])).toEqual([
      { name: 'Exame', slug: 'exame' },
      { name: 'Resumos', slug: 'resumos' },
    ]);
  });

  it('rejects values that are not strings', () => {
    expect(parseTagNames(['Exame', new Blob(['x'])])).toBeNull();
  });

  it('rejects names longer than 40 characters', () => {
    expect(parseTagNames(['x'.repeat(40)])).toHaveLength(1);
    expect(parseTagNames(['x'.repeat(41)])).toBeNull();
  });

  it('accepts at most 10 tags', () => {
    const names = (n: number) =>
      Array.from({ length: n }, (_, i) => `Etiqueta ${i}`);
    expect(parseTagNames(names(10))).toHaveLength(10);
    expect(parseTagNames(names(11))).toBeNull();
  });

  it('counts repeats once when checking the limit', () => {
    const names = [...Array(10).keys()].map((i) => `T${i}`);
    expect(parseTagNames([...names, 't0', 'T1'])).toHaveLength(10);
  });
});

describe('materialHasTag', () => {
  const material = {
    tags: [
      { name: 'Exame', slug: 'exame' },
      { name: 'Frequências', slug: 'frequencias' },
    ],
  };

  it('matches by slug', () => {
    expect(materialHasTag(material, 'frequencias')).toBe(true);
    expect(materialHasTag(material, 'resumos')).toBe(false);
  });

  it('is false for materials without tags', () => {
    expect(materialHasTag({ tags: [] }, 'exame')).toBe(false);
  });
});

describe('tag name safety', () => {
  it('normalizes names to NFC, so composed and decomposed accents match', () => {
    const decomposed = 'Fi\u0301sica';
    expect(normalizeTagName(decomposed)).toBe('Física');
    expect(parseTagNames([decomposed])).toEqual([
      { name: 'Física', slug: 'fisica' },
    ]);
  });

  it('rejects invisible characters and stray combining marks', () => {
    expect(parseTagNames(['Exa\u200Bme'])).toBeNull();
    expect(parseTagNames(['Exame\u0000'])).toBeNull();
    expect(parseTagNames(['\u0301'])).toBeNull();
  });

  it('rejects names that are only accent symbols', () => {
    expect(parseTagNames(['^'])).toBeNull();
    expect(parseTagNames(['Exame', '`'])).toBeNull();
  });

  it('allows letters, digits, spaces and simple punctuation in new tags', () => {
    expect(isValidNewTagName('Época de recurso')).toBe(true);
    expect(isValidNewTagName('2.º semestre')).toBe(true);
    expect(isValidNewTagName('C++ & SO-2 (v1.0) #3')).toBe(true);
    expect(isValidNewTagName("D'Alembert")).toBe(true);
    expect(isValidNewTagName('<script>')).toBe(false);
    expect(isValidNewTagName('-Exame')).toBe(false);
    expect(isValidNewTagName('Exame: 2025')).toBe(false);
  });
});
