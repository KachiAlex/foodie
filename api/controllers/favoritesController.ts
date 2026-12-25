import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { prisma } from "../lib/prisma";

type AuthedRequest = Request & { user?: { id: string } };

const userId = (req: Request) => (req as AuthedRequest).user?.id as string;

export const listFavorites = asyncHandler(async (req: Request, res: Response) => {
  const favorites = await prisma.favorite.findMany({
    where: { buyerId: userId(req) },
    orderBy: { createdAt: "desc" },
    include: {
      vendorProfile: {
        include: {
          user: { select: { id: true, name: true } },
          menuItems: { take: 3, select: { id: true, name: true, price: true, imageUrl: true } },
        },
      },
      menuItem: { include: { vendor: { select: { id: true, kitchenName: true, userId: true } } } },
    },
  });
  res.json({
    success: true,
    data: {
      vendors: favorites.filter((f) => f.vendorProfile).map((f) => f.vendorProfile),
      dishes: favorites.filter((f) => f.menuItem).map((f) => f.menuItem),
    },
  });
});

export const addVendorFavorite = asyncHandler(async (req: Request, res: Response) => {
  const vendor = await prisma.vendorProfile.findUnique({ where: { id: req.params.id } });
  if (!vendor) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }
  const fav = await prisma.favorite.upsert({
    where: { buyerId_vendorProfileId: { buyerId: userId(req), vendorProfileId: vendor.id } },
    create: { buyerId: userId(req), vendorProfileId: vendor.id },
    update: {},
  });
  res.json({ success: true, data: fav });
});

export const removeVendorFavorite = asyncHandler(async (req: Request, res: Response) => {
  await prisma.favorite.deleteMany({
    where: { buyerId: userId(req), vendorProfileId: req.params.id },
  });
  res.json({ success: true });
});

export const addDishFavorite = asyncHandler(async (req: Request, res: Response) => {
  const item = await prisma.menuItem.findUnique({ where: { id: req.params.id } });
  if (!item) {
    res.status(404).json({ success: false, error: { message: "Dish not found" } });
    return;
  }
  const fav = await prisma.favorite.upsert({
    where: { buyerId_menuItemId: { buyerId: userId(req), menuItemId: item.id } },
    create: { buyerId: userId(req), menuItemId: item.id },
    update: {},
  });
  res.json({ success: true, data: fav });
});

export const removeDishFavorite = asyncHandler(async (req: Request, res: Response) => {
  await prisma.favorite.deleteMany({
    where: { buyerId: userId(req), menuItemId: req.params.id },
  });
  res.json({ success: true });
});
