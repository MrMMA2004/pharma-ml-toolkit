import assert from 'node:assert/strict'
import { db } from '../src/lib/db'

async function main() {
  try {
    const result = await db.$queryRaw<{ value: bigint }[]>`SELECT 1 AS value`
    assert.deepEqual(result, [{ value: BigInt(1) }])
  } finally {
    await db.$disconnect()
  }
}

main().catch((error: unknown) => {
  console.error(error)
  process.exitCode = 1
})
