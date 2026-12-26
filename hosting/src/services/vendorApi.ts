import type { VendorMetric, MenuItem, VendorOpenRequest } from "@/types/domain";
import { fileToDataUrl } from "@/utils/fileHelpers";
import { api } from "./apiClient";

/* Backend shape mapping */
interface BackendWallet {
  balance: number;
  totalEarned: number;
  totalWithdrawn: number;
}

interface BackendMenuItem {
  id: string;
  name: string;
  price: number;
  category: string;
  description?: string | null;
  imageUrl?: string | null;
  isAvailable?: boolean;
  isFeatured?: boolean;
}

interface BackendOpenRequest {
  id: string;
  foodName: string;
  deliveryAddress: string;
  quantity: number;
  budgetMin: number;
  budgetMax: number;
  deliveryDateTime: string;
  category: string;
}

function mapMenuItem(item: BackendMenuItem): MenuItem {
  return {
    id: item.id,
    name: item.name,
    price: `₦${item.price.toLocaleString()}`,
    availability: item.isAvailable ? "Available" : "Unavailable",
    tags: [item.category, item.description].filter(Boolean) as string[],
    description: item.description ?? "",
    imageUrl: item.imageUrl ?? null,
    isFeatured: item.isFeatured ?? false,
  };
}

function mapOpenRequest(r: BackendOpenRequest): VendorOpenRequest {
  return {
    id: r.id,
    title: r.foodName,
    location: r.deliveryAddress || "Lagos",
    servings: `${r.quantity} ${r.category}`,
    budget: `₦${(r.budgetMin || 0).toLocaleString()} - ₦${(r.budgetMax || 0).toLocaleString()}`,
    deadline: new Date(r.deliveryDateTime).toLocaleString(),
    tags: [r.category],
  };
}

export interface AddMenuItemPayload {
  name: string;
  price: string;
  description?: string;
  category?: string;
  imageUrl?: string;
  isAvailable?: boolean;
  isFeatured?: boolean;
}

export async function fetchVendorMetrics(): Promise<VendorMetric[]> {
  const data = await api.get<BackendWallet>("/vendors/wallet");
  return [
    { label: "Wallet Balance", value: `₦${(data.balance || 0).toLocaleString()}`, change: "0%", trend: "up" },
    { label: "Total Earned", value: `₦${(data.totalEarned || 0).toLocaleString()}`, change: "0%", trend: "up" },
    { label: "Total Withdrawn", value: `₦${(data.totalWithdrawn || 0).toLocaleString()}`, change: "0%", trend: "down" },
  ];
}

export async function fetchMenuItems(): Promise<MenuItem[]> {
  const data = await api.get<BackendMenuItem[]>("/vendors/menu");
  return data.map(mapMenuItem);
}

export async function addMenuItem(payload: AddMenuItemPayload): Promise<MenuItem> {
  const numericPrice = Number(payload.price.replace(/[^0-9.]/g, "")) || 0;
  const data = await api.post<BackendMenuItem>("/vendors/menu", {
    name: payload.name,
    price: numericPrice,
    category: payload.category || "",
    description: payload.description || "",
    imageUrl: payload.imageUrl || "",
    ...(payload.isAvailable !== undefined && { isAvailable: payload.isAvailable }),
    ...(payload.isFeatured !== undefined && { isFeatured: payload.isFeatured }),
  });
  return mapMenuItem(data);
}

export async function updateMenuItem(
  id: string,
  payload: Partial<Pick<BackendMenuItem, "name" | "description" | "price" | "category" | "imageUrl" | "isAvailable" | "isFeatured">>
): Promise<MenuItem> {
  const data = await api.patch<BackendMenuItem>(`/vendors/menu/${id}`, payload);
  return mapMenuItem(data);
}

export interface FeaturedVendor {
  id: string;
  name: string;
  kitchenName: string;
  streetAddress?: string | null;
  city?: string | null;
  state?: string | null;
  specialties: string[];
  menuItems: { id: string; name: string; price: number; imageUrl?: string | null }[];
}

interface BackendVendorProfile {
  id: string;
  userId: string;
  kitchenName: string;
  streetAddress?: string | null;
  city?: string | null;
  state?: string | null;
  specialties: string[];
  user: { id: string; name: string };
  menuItems: { id: string; name: string; price: number; imageUrl?: string | null }[];
}

export async function searchVendors(query: string): Promise<FeaturedVendor[]> {
  const data = await api.get<BackendVendorProfile[]>("/vendors/search?q=" + encodeURIComponent(query));
  return data.map((v) => ({
    id: v.userId,
    name: v.user?.name ?? "Unknown Chef",
    kitchenName: v.kitchenName ?? "",
    streetAddress: v.streetAddress ?? "",
    city: v.city ?? "",
    state: v.state ?? "",
    specialties: v.specialties ?? [],
    menuItems: v.menuItems ?? [],
  }));
}

export async function toggleVendorOnline(): Promise<boolean> {
  const data = await api.patch<{ isOnline: boolean }>("/vendors/toggle-online", {});
  return data.isOnline;
}

export async function listVendors(): Promise<FeaturedVendor[]> {
  const data = await api.get<BackendVendorProfile[]>("/vendors");
  return data.map((v) => ({
    id: v.userId,
    name: v.user?.name ?? "Unknown Chef",
    kitchenName: v.kitchenName ?? "",
    streetAddress: v.streetAddress ?? "",
    city: v.city ?? "",
    state: v.state ?? "",
    specialties: v.specialties ?? [],
    menuItems: v.menuItems ?? [],
  }));
}

export interface CommunityMenuItem {
  id: string;
  name: string;
  description: string | null;
  price: number;
  category: string;
  imageUrl: string | null;
  isAvailable: boolean;
  isFeatured: boolean;
}

export interface CommunityVendor {
  id: string;
  userId: string;
  kitchenName: string;
  streetAddress?: string | null;
  city?: string | null;
  state?: string | null;
  specialties: string[];
  rating: number;
  totalOrders: number;
  isOnline: boolean;
  verified: boolean;
  user: { id: string; name: string; email: string };
  menuItems: CommunityMenuItem[];
}

export async function fetchCommunityVendors(): Promise<CommunityVendor[]> {
  return api.get<CommunityVendor[]>("/community/vendors");
}

export async function fetchVendorOpenRequests(): Promise<VendorOpenRequest[]> {
  const data = await api.get<BackendOpenRequest[]>("/vendors/open-requests");
  return data.map(mapOpenRequest);
}

export async function createVendorOpenRequest(
  payload: Omit<VendorOpenRequest, "id">
): Promise<VendorOpenRequest> {
  const data = await api.post<BackendOpenRequest>("/requests", {
    foodName: payload.title,
    category: payload.tags[0] || "General",
    quantity: Number(payload.servings.replace(/[^0-9]/g, "")) || 1,
    unit: "Portion",
    budgetMin: 0,
    budgetMax: Number(payload.budget.replace(/[^0-9]/g, "")) || 0,
    deliveryAddress: payload.location,
    deliveryDateTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    instructions: "",
    imageUrl: "",
  });
  return mapOpenRequest(data);
}

export interface UploadedDocument {
  id: string;
  type: string;
  url: string;
  status: string;
  rejectionReason?: string | null;
  uploadedAt: string;
}

export async function uploadVendorDocument(type: string, file: File): Promise<UploadedDocument> {
  const fileBase64 = await fileToDataUrl(file);
  return api.post<UploadedDocument>("/vendors/documents", { type, fileBase64 });
}

export interface VendorProfileView {
  id: string;
  userId: string;
  kitchenName: string;
  streetAddress?: string | null;
  city?: string | null;
  state?: string | null;
  landmark?: string | null;
  specialties: string[];
  verified: boolean;
  isOnline: boolean;
  offersDelivery?: boolean;
  deliveryFeeNaira?: number | string | null;
  deliveryNote?: string | null;
}

export async function getVendorProfile(): Promise<VendorProfileView> {
  return api.get<VendorProfileView>("/vendors/profile");
}

export async function updateVendorProfile(
  payload: Partial<Pick<VendorProfileView, "kitchenName" | "streetAddress" | "city" | "state" | "landmark" | "specialties" | "isOnline" | "offersDelivery" | "deliveryFeeNaira" | "deliveryNote">>
): Promise<VendorProfileView> {
  return api.patch<VendorProfileView>("/vendors/profile", payload);
}

export async function getVendorDocuments(): Promise<UploadedDocument[]> {
  return api.get<UploadedDocument[]>("/vendors/documents");
}
