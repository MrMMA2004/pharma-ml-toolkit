/**
 * Pure guards for destructive database operations. Kept separate from the
 * CLI wrapper so the safety policy can be tested without touching a database.
 */
export function getDbResetGuardError({
  databaseUrl,
  allowReset,
  nodeEnv,
  isInteractive,
}) {
  if (allowReset !== '1') {
    return 'Set PHARMAML_ALLOW_DB_RESET=1 to explicitly enable a local database reset.';
  }

  if (nodeEnv === 'production') {
    return 'Database reset is refused when NODE_ENV=production.';
  }

  if (!isInteractive) {
    return 'Database reset requires an interactive terminal; non-interactive execution is refused.';
  }

  if (typeof databaseUrl !== 'string' || !databaseUrl.startsWith('file:')) {
    return 'Only a local SQLite file: DATABASE_URL can be reset by this command.';
  }

  if (/[\u0000-\u001f\u007f]/.test(databaseUrl)) {
    return 'Control characters are not accepted in DATABASE_URL for a destructive reset.';
  }

  if (databaseUrl.startsWith('file://') || databaseUrl.startsWith('file:\\\\')) {
    return 'Network/UNC SQLite locations are not accepted by the reset command.';
  }

  const [filePath, query = ''] = databaseUrl.slice('file:'.length).split('?', 2);
  if (!filePath.trim() || filePath.trim() === ':memory:' || /(?:^|&)mode=memory(?:&|$)/i.test(query)) {
    return 'An empty or in-memory SQLite database cannot be reset by this command.';
  }

  return null;
}

export function getDbResetConfirmation(databaseUrl) {
  return \`RESET \${databaseUrl}\`;
}
