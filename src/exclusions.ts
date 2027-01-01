interface Exclusion {
  files?: string[];
  paths?: string[];
  languageIds?: string[];
}

function valid(item: unknown): item is Exclusion {
  if (!item || typeof item !== 'object') return false;
  const entries = Object.entries(item);
  return entries.length > 0 && entries.every(([key, values]) =>
    ['files', 'paths', 'languageIds'].includes(key) &&
    Array.isArray(values) && values.length > 0 &&
    values.every(value => typeof value === 'string' && value.trim().length > 0));
}

// A null result excludes the entire document before parsing.
export function excludedPaths(settings: unknown, language: string, matchesFile?: (mask: string) => boolean) {
  const paths: string[] = [];
  if (!Array.isArray(settings)) return paths;
  for (const item of settings) {
    if (!valid(item)) continue;
    if (item.languageIds && !item.languageIds.includes(language)) continue;
    if (item.files && (!matchesFile || !item.files.some(matchesFile))) continue;
    if (!item.paths) return null;
    paths.push(...item.paths);
  }
  return paths;
}
