export type Availability = "IN_STOCK" | "PRE_ORDER" | "OUT_OF_STOCK";
export type DeliveryZone = "CHANDPUR" | "INSIDE_DHAKA" | "OUTSIDE_DHAKA";
export type PaymentMethod = "COD" | "BKASH" | "NAGAD";
export type LineKind = "IN_STOCK" | "PRE_ORDER";
export type OrderStatus =
  | "PENDING_VERIFICATION"
  | "PAYMENT_REJECTED"
  | "CONFIRMED"
  | "WAITING_FOR_SHIPMENT"
  | "ARRIVED"
  | "SHIPPED"
  | "DELIVERED"
  | "CANCELLED"
  | "EXPIRED";
export type BatchStatus = "ORDERING" | "IN_TRANSIT" | "ARRIVED";
export type PaymentStatus = "PENDING_VERIFICATION" | "VERIFIED" | "REJECTED";

export const DELIVERY_ZONES: DeliveryZone[] = ["CHANDPUR", "INSIDE_DHAKA", "OUTSIDE_DHAKA"];
export const ZONE_LABEL: Record<DeliveryZone, string> = {
  CHANDPUR: "Chandpur",
  INSIDE_DHAKA: "Inside Dhaka",
  OUTSIDE_DHAKA: "Outside Dhaka",
};
export const METHOD_LABEL: Record<PaymentMethod, string> = {
  COD: "Cash on Delivery",
  BKASH: "bKash",
  NAGAD: "Nagad",
};
