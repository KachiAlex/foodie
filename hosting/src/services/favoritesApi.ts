import { api } from "./apiClient";

export interface FavoriteVendor {
  id: string;
  userId: string;
  kitchenName: string;
  city?: string | null;
  specialties: string[];
  isOnline: boolean;
  user?: { id: string; name: string };
  menuItems: { id: string; name: string; price: number; imageUrl?: string | null }[];
}

export interface FavoriteDish {
  id: string;
  name: string;
  description?: string | null;
  price: number;
  category: string;
  imageUrl?: string | null;
  isAvailable: boolean;
  vendor: { id: string; kitchenName: string; userId: string };
}

export interface FavoritesData {
  vendors: FavoriteVendor[];
  dishes: FavoriteDish[];
}

export async function fetchFavorites(): Promise<FavoritesData> {
  return api.get<FavoritesData>("/favorites");
}

export async function saveVendor(vendorProfileId: string): Promise<void> {
  await api.put(`/favorites/vendors/${vendorProfileId}`, {});
}

export async function unsaveVendor(vendorProfileId: string): Promise<void> {
  await api.del(`/favorites/vendors/${vendorProfileId}`);
}

export async function saveDish(menuItemId: string): Promise<void> {
  await api.put(`/favorites/dishes/${menuItemId}`, {});
}

export async function unsaveDish(menuItemId: string): Promise<void> {
  await api.del(`/favorites/dishes/${menuItemId}`);
}
