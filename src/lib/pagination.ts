export interface Page {
  page: number;
  pages: number;
}

/**
 * Where a `?page=` value lands in a list of `total`. Anything that isn't a page
 * number is the first page, and a number past the end is the last.
 */
export function paginate(
  requested: string | string[] | undefined,
  total: number,
  size: number,
): Page & { offset: number } {
  const pages = Math.max(Math.ceil(total / size), 1);
  const wanted =
    typeof requested === "string" && /^[1-9]\d{0,8}$/.test(requested)
      ? Number(requested)
      : 1;
  const page = Math.min(wanted, pages);
  return { page, pages, offset: (page - 1) * size };
}
