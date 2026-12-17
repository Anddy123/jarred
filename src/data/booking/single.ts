import "server-only";
import type { CheckoutHandler } from "./handlers";
import { oneTimePayment, recordPurchase } from "./purchases";

/** One session, paid once. */
export const singleCheckout: CheckoutHandler = {
  sessionParams: oneTimePayment,
  recordSale: recordPurchase,
};
