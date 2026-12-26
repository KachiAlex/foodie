export type PortionType = "Pot" | "Portion" | "Tray";

export type RequestStatus = "draft" | "collecting_bids" | "in_progress" | "fulfilled";

export interface BuyerRequest {
  id: string;
  title: string;
  cuisine: string;
  portionType: PortionType;
  servings: number;
  budget: number;
  status: RequestStatus;
  rawStatus: string;
  deliveryWindow: string;
  bids: number;
}

export interface OrderReview {
  id: string;
  rating: number;
  comment?: string;
  images: string[];
  createdAt: string;
}

export interface BuyerOrder {
  id: string;
  requestId: string;
  chef: string;
  dishes: string;
  amount: number;
  foodCost?: number;
  deliveryFee?: number;
  platformFee?: number;
  escrowFee?: number;
  eta: string;
  status: "New" | "Cooking" | "Out for delivery" | "Delivered" | "Disputed" | "Cancelled";
  rawStatus: string;
  deliveryMethod?: string;
  deliveryAddress?: string;
  createdAt?: string;
  review?: OrderReview | null;
}

export interface VendorBid {
  id: string;
  requestId: string;
  vendorId: string;
  chef: string;
  price: number;
  eta: string;
  confidence: number;
  delivery?: { offers: boolean; fee: number | null; note: string | null };
}

export interface VendorOpenRequest {
  id: string;
  title: string;
  location: string;
  servings: string;
  budget: string;
  deadline: string;
  tags: string[];
}

export interface VendorMetric {
  label: string;
  value: string;
  change: string;
  trend: "up" | "down";
}

export interface VendorOrderStage {
  id: string;
  customer: string;
  items: string;
  status: "New" | "Cooking" | "Ready" | "Delivered";
  deliveryMethod?: string;
  deliveryAddress?: string;
  createdAt: string;
}

export interface MenuItem {
  id: string;
  name: string;
  price: string;
  availability: string;
  tags: string[];
  description?: string;
  imageUrl?: string | null;
  isFeatured?: boolean;
}

export interface AdminVendorRecord {
  id: string;
  name: string;
  email?: string;
  kycStatus: "Pending" | "Approved" | "Flagged";
  rating: number;
  totalOrders: number;
  kitchenName?: string;
  streetAddress?: string | null;
  city?: string | null;
  state?: string | null;
  landmark?: string;
}
