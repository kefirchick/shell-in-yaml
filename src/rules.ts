import type { Rule } from './detection';

function strings(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 &&
    value.every(item => typeof item === 'string' && item.trim().length > 0);
}

export function validRules(value: unknown): Rule[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Rule => item !== null && typeof item === 'object' &&
    strings(item.files) && strings(item.paths) && (item.language === 'bash' || item.language === 'sh'));
}
