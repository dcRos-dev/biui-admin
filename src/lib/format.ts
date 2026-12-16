/** Read-only rendering of a field of the product, whatever its shape. */
export function formatValue(value: unknown, yes = 'Si', no = 'No'): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? yes : no;
  if (typeof value === 'number' || typeof value === 'string') return String(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '-';
    return value.map((item) => formatItem(item, yes, no)).join(', ');
  }
  return formatItem(value, yes, no);
}

function formatItem(item: unknown, yes: string, no: string): string {
  if (item && typeof item === 'object') {
    const record = item as Record<string, unknown>;
    if (typeof record.name === 'string') {
      return typeof record.percentage === 'number'
        ? `${record.name} (${record.percentage}%)`
        : record.name;
    }
    return JSON.stringify(item);
  }
  return formatValue(item, yes, no);
}

/** "isGlutenFree" -> "Is gluten free": a label for a field with no text of its own. */
export function humanize(field: string): string {
  const spaced = field.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

/** Names of the fields a revision changed, whatever the shape of `changes`. */
export function changedFieldNames(changes: unknown): string[] {
  if (Array.isArray(changes)) {
    return changes
      .map((entry) =>
        typeof entry === 'string'
          ? entry
          : entry && typeof entry === 'object' && typeof (entry as { field?: unknown }).field === 'string'
            ? (entry as { field: string }).field
            : null,
      )
      .filter((name): name is string => name !== null);
  }
  if (changes && typeof changes === 'object') return Object.keys(changes);
  return [];
}
