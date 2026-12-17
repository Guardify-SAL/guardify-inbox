/**
 * Read every row of a query in pages. PostgREST caps a response (1,000 rows
 * by default), so admin views that need all workspaces must page through.
 */
type Page<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>

export async function fetchAll<T>(page: (from: number, to: number) => Page<T>, opts: { pageSize?: number; max?: number } = {}): Promise<T[]> {
  const size = opts.pageSize ?? 1000
  const max = opts.max ?? 100_000
  const out: T[] = []
  for (let from = 0; from < max; from += size) {
    const { data, error } = await page(from, Math.min(from + size, max) - 1)
    if (error) throw new Error(error.message)
    out.push(...(data ?? []))
    if (!data || data.length < size) break
  }
  return out
}
