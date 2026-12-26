import type { BuyerOrder, OrderReview, VendorOrderStage } from "@/types/domain";
import { api } from "./apiClient";

/* Backend shape mapping */
interface BackendOrder {
  id: string;
  requestId?: string;
  buyer?: { name: string };
  request?: { foodName: string; deliveryAddress?: string };
  foodCost: number;
  deliveryFee: number;
  totalAmount: number;
  deliveryMethod?: string;
  status: string;
  createdAt: string;
  deliveredAt?: string | null;
  review?: {
    id: string;
    rating: number;
    comment?: string;
    images?: string[];
    createdAt: string;
  } | null;
}

export type BuyerOrderStatus = "New" | "Cooking" | "Out for delivery" | "Delivered" | "Disputed" | "Cancelled";

function mapOrderStatus(status: string): BuyerOrder["status"] {
  switch (status) {
    case "accepted":
      return "New";
    case "paid":
    case "cooking":
      return "Cooking";
    case "ready_for_pickup":
    case "picked_up":
      return "Out for delivery";
    case "delivered":
    case "completed":
      return "Delivered";
    case "disputed":
      return "Disputed";
    case "cancelled":
      return "Cancelled";
    default:
      return "New";
  }
}

function mapVendorOrderStatus(status: string): VendorOrderStage["status"] {
  switch (status) {
    case "paid":
    case "accepted":
      return "New";
    case "cooking":
      return "Cooking";
    case "ready_for_pickup":
    case "picked_up":
      return "Ready";
    case "delivered":
    case "completed":
      return "Delivered";
    case "disputed":
    case "cancelled":
      return "Delivered";
    default:
      return "New";
  }
}

function mapReview(r: BackendOrder["review"]): OrderReview | null | undefined {
  if (!r) return r === null ? null : undefined;
  return {
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    images: r.images ?? [],
    createdAt: r.createdAt,
  };
}

function mapBuyerOrder(o: BackendOrder): BuyerOrder {
  return {
    id: o.id,
    requestId: o.requestId || "",
    chef: o.request?.foodName || "Unknown",
    dishes: o.request?.foodName || "Unknown",
    amount: o.totalAmount || o.foodCost + o.deliveryFee || 0,
    eta: o.deliveredAt ? new Date(o.deliveredAt).toLocaleString() : "Pending",
    status: mapOrderStatus(o.status),
    rawStatus: o.status,
    deliveryMethod: o.deliveryMethod,
    createdAt: o.createdAt,
    review: mapReview(o.review),
  };
}

function mapVendorOrder(o: BackendOrder): VendorOrderStage {
  return {
    id: o.id,
    customer: o.buyer?.name || "Unknown",
    items: o.request?.foodName || "Unknown",
    status: mapVendorOrderStatus(o.status),
    deliveryMethod: o.deliveryMethod,
    deliveryAddress: o.request?.deliveryAddress,
    createdAt: o.createdAt,
  };
}

export interface CreateOrderPayload {
  chef: string;
  dishes: string;
  amount: number;
  eta: string;
  requestId?: string;
  bidId?: string;
  vendorId?: string;
}

export interface UpdateOrderStatusPayload {
  orderId: string;
  status: BuyerOrder["status"];
}

export async function fetchOrders(): Promise<BuyerOrder[]> {
  const data = await api.get<BackendOrder[]>("/orders");
  return data.map(mapBuyerOrder);
}

export async function createOrder(payload: CreateOrderPayload): Promise<BuyerOrder> {
  const platformFee = Math.round(payload.amount * 0.05);
  const deliveryFee = Math.round(payload.amount * 0.10);
  const escrowFee = Math.round(payload.amount * 0.02);
  const data = await api.post<BackendOrder>("/orders", {
    requestId: payload.requestId ?? "",
    bidId: payload.bidId ?? "",
    vendorId: payload.vendorId ?? "",
    foodCost: payload.amount,
    deliveryFee,
    platformFee,
    escrowFee,
    totalAmount: payload.amount + deliveryFee + platformFee + escrowFee,
  });
  return mapBuyerOrder(data);
}

export async function updateOrderStatus({ orderId, status }: UpdateOrderStatusPayload): Promise<BuyerOrder> {
  if (status === "Delivered") {
    return confirmOrderDelivery(orderId);
  }
  const backendStatus = status === "Out for delivery" ? "picked_up" : "cooking";
  const data = await api.patch<BackendOrder>(`/orders/${orderId}/status`, { status: backendStatus });
  return mapBuyerOrder(data);
}

export async function confirmOrderDelivery(orderId: string): Promise<BuyerOrder> {
  const data = await api.post<BackendOrder>(`/orders/${orderId}/confirm-delivery`, {});
  return mapBuyerOrder(data);
}

export async function markOrderPickedUp(orderId: string): Promise<BuyerOrder> {
  const data = await api.patch<BackendOrder>(`/orders/${orderId}/status`, { status: "picked_up" });
  return mapBuyerOrder(data);
}

export async function fetchVendorOrders(): Promise<VendorOrderStage[]> {
  const data = await api.get<BackendOrder[]>("/vendors/orders");
  return data.map(mapVendorOrder);
}

export async function updateVendorOrderStatus(
  orderId: string,
  status: VendorOrderStage["status"]
): Promise<VendorOrderStage> {
  const backendStatus =
    status === "Delivered"
      ? "delivered"
      : status === "Ready"
        ? "ready_for_pickup"
        : status === "Cooking"
          ? "cooking"
          : "accepted";
  const data = await api.patch<BackendOrder>(`/orders/${orderId}/status`, { status: backendStatus });
  return mapVendorOrder(data);
}

export async function reorderOrder(orderId: string): Promise<void> {
  await api.post(`/orders/${orderId}/reorder`, {});
}

export async function createVendorOrder(_order: Omit<VendorOrderStage, "id">): Promise<VendorOrderStage> {
  const data = await api.post<BackendOrder>("/orders", {
    requestId: "",
    foodCost: 0,
    deliveryFee: 0,
    totalAmount: 0,
  });
  return mapVendorOrder(data);
}
