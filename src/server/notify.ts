export type NotifyEvent =
  | "PLACED" | "PAYMENT_VERIFIED" | "PAYMENT_REJECTED" | "ARRIVED" | "SHIPPED" | "CANCELLED" | "REFUND_DUE";

/**
 * Customer notifications. v1 only logs. Swap the body for an SMS gateway call later;
 * every caller already goes through here.
 */
export async function notifyCustomer(order: { orderNumber: string; phone: string }, event: NotifyEvent): Promise<void> {
  if (process.env.NODE_ENV !== "test") {
    console.log(`[notify] ${event} → ${order.phone} (${order.orderNumber})`);
  }
}
