import "server-only";
import type { CheckoutHandler } from "./handlers";
import { oneTimePayment, recordPurchase } from "./purchases";

/**
 * Several sessions, paid once: private packs and semi-private ones. The booking
 * made at checkout is the first session; the rest are the purchase's balance.
 */
export const packCheckout: CheckoutHandler = {
  sessionParams: oneTimePayment,
  recordSale: recordPurchase,
};
