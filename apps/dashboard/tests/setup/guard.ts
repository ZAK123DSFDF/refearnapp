/**
 * The test run TRUNCATES tables, so refuse to run against anything that
 * doesn't look like a dedicated test database.
 */
export function assertTestDatabase(
  url: string | undefined = process.env.DATABASE_URL
): string {
  if (!url)
    throw new Error(
      "DATABASE_URL is not set. Copy .env.test.example to .env.test."
    )

  let dbName: string
  try {
    dbName = new URL(url).pathname.replace(/^\//, "")
  } catch {
    throw new Error("DATABASE_URL is not a valid URL.")
  }

  if (!/test/i.test(dbName)) {
    throw new Error(
      `Refusing to run: database "${dbName}" does not have "test" in its name. ` +
        `These tests wipe every table, so only a dedicated test database is allowed.`
    )
  }
  return url
}
