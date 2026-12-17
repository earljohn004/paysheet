/** The TrailBase migration files, bundled so the browser database runs the very same SQL. */
const files = import.meta.glob('../../traildepot/migrations/main/*.sql', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>

export const MIGRATIONS = Object.entries(files)
  .map(([path, sql]) => ({ name: path.split('/').pop()!, sql }))
  .sort((a, b) => a.name.localeCompare(b.name))
