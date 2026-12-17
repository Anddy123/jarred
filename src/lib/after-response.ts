import "server-only";
import { after } from "next/server";

/**
 * Runs `task` after the response has gone out (emails after a committed
 * write). A failure is logged under `failure` and never reaches the caller:
 * the write it follows has already succeeded.
 */
export function afterResponse(
  task: () => Promise<unknown>,
  failure: string,
): void {
  after(async () => {
    try {
      await task();
    } catch (error) {
      console.error(failure, error);
    }
  });
}
