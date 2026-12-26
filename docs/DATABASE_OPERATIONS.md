# Web console database operations

The root Next.js web console uses the SQLite database configured by
\`DATABASE_URL\` (see \`.env.example\`). Keep database operations separate from
the Python toolkit database and from PharmaML Studio's local application data.

## Routine schema changes

Run \`npm run db:push\` after reviewing a schema change. This command does not
pass Prisma's \`--accept-data-loss\` flag. If Prisma reports that a change may
lose data, stop and inspect the proposed change; do not make the warning
disappear by weakening the normal script. Back up the SQLite file before any
manual migration or schema operation that could rewrite existing data.

For migrations, use \`npm run db:migrate\` only when the project has a reviewed
migration workflow and migration files. Do not assume that \`db push\` and a
migration history are interchangeable.

## Destructive local reset

\`npm run db:reset\` is intentionally guarded. It will proceed only when all of
the following are true:

1. \`DATABASE_URL\` is a local SQLite \`file:\` URL. Network/UNC and in-memory
   targets are rejected.
2. \`PHARMAML_ALLOW_DB_RESET=1\` is set explicitly for this invocation.
3. \`NODE_ENV\` is not \`production\`.
4. The command runs in an interactive terminal.
5. The operator types the exact confirmation phrase containing the target URL.

PowerShell example (replace the database URL only after checking \`.env\`):

\`\`\`powershell
$env:PHARMAML_ALLOW_DB_RESET = "1"
npm run db:reset
Remove-Item Env:PHARMAML_ALLOW_DB_RESET
\`\`\`

Bash example:

\`\`\`bash
PHARMAML_ALLOW_DB_RESET=1 npm run db:reset
\`\`\`

The guarded reset invokes Prisma's SQLite schema push with an explicit reset
only after the checks and typed confirmation pass. This remains destructive: it
removes data in the selected database. Back up the database first and never run
it against production or a database containing patient, regulated, or otherwise
sensitive records. The guard is a defense-in-depth control, not a backup system.

## Logging

Prisma query text and bound parameters are logged only in development. Test and
production environments log errors only. Do not add request bodies, tokens,
credentials, patient information, or private research data to application logs.
