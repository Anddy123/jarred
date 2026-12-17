import "server-only";
import type { CheckoutHandler } from "./handlers";
import { oneTimePayment, recordPurchase } from "./purchases";

/** One session, paid once. Its purchase holds that one credit. */
export const singleCheckout: CheckoutHandler = {
  sessionParams: oneTimePayment,
  recordSale: (tx, sale) =>
    recordPurchase(tx, { ...sale, service: { ...sale.service, sessions: 1 } }),
};
