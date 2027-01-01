/**
 * Keep potentially sensitive SQL and bound-parameter logging out of production.
 * Development retains query visibility; other environments log only errors.
 */
export type PrismaLogLevel = 'query' | 'warn' | 'error';

export function getPrismaLogLevels(
  nodeEnv: string | undefined = process.env.NODE_ENV,
): PrismaLogLevel[] {
  return nodeEnv === 'development'
    ? ['query', 'warn', 'error']
    : ['error'];
}
