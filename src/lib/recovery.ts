/** The recovery codes as a text file: shown once, so it must be saved. */
export function recoveryFileText(
  codes: readonly string[],
  account: string,
  issuer: string,
  when = new Date(),
): string {
  return [
    `${issuer} - recovery codes / codici di recupero`,
    `Account: ${account}`,
    `Created / creati: ${when.toISOString().slice(0, 10)}`,
    '',
    'Each code works once. Keep this file somewhere safe.',
    'Ogni codice vale una volta sola. Conserva questo file in un posto sicuro.',
    '',
    ...codes,
    '',
  ].join('\n');
}

export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
