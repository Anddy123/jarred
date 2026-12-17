// Stub for `next/cache` under Node-based tests. The `"use cache"` directive is
// inert outside the Next build pipeline, so these just need to be no-ops that
// don't throw about missing cacheComponents config.
export function cacheLife(): void {}
export function cacheTag(): void {}
export function revalidatePath(): void {}
export function revalidateTag(): void {}
export function updateTag(): void {}
export async function io(): Promise<void> {}
export function refresh(): void {}
