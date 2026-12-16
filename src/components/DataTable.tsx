import type { ReactNode } from 'react';
import { formatValue, humanize } from '../lib/format';
import { useI18n } from '../i18n';

type Row = Record<string, unknown>;

const isScalar = (value: unknown) =>
  value === null || ['string', 'number', 'boolean'].includes(typeof value);

/**
 * A table for lists whose columns the backend may extend: the scalar fields of
 * the first row, minus the ones asked to leave out. Text is shown as text.
 */
export function DataTable({
  rows,
  skip = [],
  actions,
}: {
  rows: Row[];
  skip?: string[];
  actions?: (row: Row) => ReactNode;
}) {
  const { t, date } = useI18n();
  const first = rows[0];
  if (!first) return null;
  const columns = Object.keys(first).filter((key) => isScalar(first[key]) && !skip.includes(key));
  return (
    <div className="scroll">
      <table className="table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column}>{humanize(column)}</th>
            ))}
            {actions && <th />}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={String(row.id ?? index)}>
              {columns.map((column) => {
                const value = row[column];
                const asDate = column.endsWith('At') && typeof value === 'string';
                return (
                  <td key={column}>
                    {asDate ? date(value) : formatValue(value, t('common.yes'), t('common.no'))}
                  </td>
                );
              })}
              {actions && <td>{actions(row)}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
