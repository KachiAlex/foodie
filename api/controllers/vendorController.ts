import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { prisma } from "../lib/prisma";
import { uploadToR2 } from "../lib/r2";
import { validateBase64Upload } from "../lib/uploadValidation";
import crypto from "crypto";

export const listVendors = asyncHandler(async (_req: Request, res: Response) => {
  const vendors = await prisma.vendorProfile.findMany({
    where: { verified: true },
    include: {
      user: { select: { id: true, name: true } },
      menuItems: { take: 3, select: { id: true, name: true, price: true, imageUrl: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  res.json({ success: true, data: vendors });
});

export const getProfile = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req.params.id || (req as Request & { user?: { id: string } }).user?.id) as string;
  const profile = await prisma.vendorProfile.findUnique({
    where: { userId: vendorId },
    include: {
      user: { select: { id: true, name: true, email: true } },
      menuItems: true,
    },
  });
  if (!profile) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }
  res.json({ success: true, data: profile });
});

export const updateProfile = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req as Request & { user?: { id: string } }).user?.id as string;
  const { kitchenName, streetAddress, city, state, landmark, specialties, isOnline, offersDelivery, deliveryFeeNaira, deliveryNote } = req.body;
  const existing = await prisma.vendorProfile.findUnique({ where: { userId: vendorId } });
  if (!existing) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }
  const data: Record<string, unknown> = {};
  if (kitchenName !== undefined) data.kitchenName = kitchenName;
  if (streetAddress !== undefined) data.streetAddress = streetAddress;
  if (city !== undefined) data.city = city;
  if (state !== undefined) data.state = state;
  if (landmark !== undefined) data.landmark = landmark;
  if (Array.isArray(specialties)) data.specialties = specialties.map((s: unknown) => String(s).trim()).filter(Boolean);
  if (isOnline !== undefined) data.isOnline = Boolean(isOnline);
  if (offersDelivery !== undefined) data.offersDelivery = Boolean(offersDelivery);
  if (deliveryFeeNaira !== undefined) data.deliveryFeeNaira = deliveryFeeNaira === null ? null : Math.max(0, Number(deliveryFeeNaira) || 0);
  if (deliveryNote !== undefined) data.deliveryNote = deliveryNote === null ? null : String(deliveryNote).trim() || null;

  const profile = await prisma.vendorProfile.update({
    where: { userId: vendorId },
    data,
    include: {
      user: { select: { id: true, name: true, email: true } },
      menuItems: true,
    },
  });
  res.json({ success: true, data: profile });
});

export const getWallet = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req.params.id || (req as Request & { user?: { id: string } }).user?.id) as string;
  let wallet = await prisma.escrowWallet.findUnique({ where: { vendorId } });
  if (!wallet) {
    wallet = await prisma.escrowWallet.create({
      data: {
        vendorId,
        available: 0,
        pending: 0,
        totalEarned: 0,
        currency: "NGN",
      },
    });
  }
  res.json({ success: true, data: wallet });
});

export const getVendorOrders = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req.params.id || (req as Request & { user?: { id: string } }).user?.id) as string;
  const data = await prisma.order.findMany({
    where: { vendorId },
    orderBy: { createdAt: "desc" },
    include: {
      buyer: { select: { id: true, name: true } },
      request: true,
    },
  });
  res.json({ success: true, data });
});

export const getMenu = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req.params.id || (req as Request & { user?: { id: string } }).user?.id) as string;
  const profile = await prisma.vendorProfile.findUnique({
    where: { userId: vendorId },
    include: { menuItems: true },
  });
  if (!profile) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }
  res.json({ success: true, data: profile.menuItems });
});

export const addMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req.params.id || (req as Request & { user?: { id: string } }).user?.id) as string;
  const { name, description, price, category, imageUrl, isAvailable, isFeatured } = req.body;

  const profile = await prisma.vendorProfile.findUnique({
    where: { userId: vendorId },
  });
  if (!profile) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }

  const item = await prisma.menuItem.create({
    data: {
      vendorId: profile.id,
      name,
      description,
      price: Number(price) || 0,
      category,
      imageUrl,
      ...(isAvailable !== undefined && { isAvailable: Boolean(isAvailable) }),
      ...(isFeatured !== undefined && { isFeatured: Boolean(isFeatured) }),
    },
  });
  res.status(201).json({ success: true, data: item });
});

export const updateMenuItem = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req as Request & { user?: { id: string } }).user?.id as string;
  const itemId = req.params.itemId as string;
  const { name, description, price, category, imageUrl, isAvailable, isFeatured } = req.body ?? {};

  const profile = await prisma.vendorProfile.findUnique({
    where: { userId: vendorId },
  });
  if (!profile) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }

  const item = await prisma.menuItem.findFirst({
    where: { id: itemId, vendorId: profile.id },
  });
  if (!item) {
    res.status(404).json({ success: false, error: { message: "Menu item not found" } });
    return;
  }

  const data: Record<string, unknown> = {};
  if (name !== undefined) data.name = name;
  if (description !== undefined) data.description = description;
  if (price !== undefined) data.price = Number(price) || 0;
  if (category !== undefined) data.category = category;
  if (imageUrl !== undefined) data.imageUrl = imageUrl;
  if (isAvailable !== undefined) data.isAvailable = Boolean(isAvailable);
  if (isFeatured !== undefined) data.isFeatured = Boolean(isFeatured);

  const updated = await prisma.menuItem.update({ where: { id: item.id }, data });
  res.json({ success: true, data: updated });
});

export const searchVendors = asyncHandler(async (req: Request, res: Response) => {
  const q = ((req.query.q as string) || "").trim().toLowerCase();
  const vendors = await prisma.vendorProfile.findMany({
    where: {
      verified: true,
      OR: [
        { kitchenName: { contains: q, mode: "insensitive" } },
        { streetAddress: { contains: q, mode: "insensitive" } },
        { city: { contains: q, mode: "insensitive" } },
        { state: { contains: q, mode: "insensitive" } },
        { user: { name: { contains: q, mode: "insensitive" } } },
        { menuItems: { some: { name: { contains: q, mode: "insensitive" } } } },
        { menuItems: { some: { description: { contains: q, mode: "insensitive" } } } },
        { menuItems: { some: { category: { contains: q, mode: "insensitive" } } } },
      ],
    },
    include: {
      user: { select: { id: true, name: true } },
      menuItems: { take: 3, select: { id: true, name: true, price: true, imageUrl: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 20,
  });
  res.json({ success: true, data: vendors });
});

export const toggleOnline = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req as Request & { user?: { id: string } }).user?.id as string;
  const profile = await prisma.vendorProfile.findUnique({ where: { userId: vendorId } });
  if (!profile) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }
  const updated = await prisma.vendorProfile.update({
    where: { userId: vendorId },
    data: { isOnline: !profile.isOnline },
  });
  res.json({ success: true, data: updated });
});

export const getOpenRequests = asyncHandler(async (_req: Request, res: Response) => {
  const data = await prisma.foodRequest.findMany({
    where: { status: "open" },
    orderBy: { createdAt: "desc" },
    include: {
      buyer: { select: { id: true, name: true } },
      bids: true,
    },
  });
  res.json({ success: true, data });
});

export const uploadDocument = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req as Request & { user?: { id: string } }).user?.id as string;
  const { type, fileBase64 } = req.body;

  if (!type || !fileBase64) {
    res.status(400).json({ success: false, error: { message: "Document type and file are required" } });
    return;
  }

  const profile = await prisma.vendorProfile.findUnique({ where: { userId: vendorId } });
  if (!profile) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }

  const validated = validateBase64Upload(fileBase64, [
    "image/jpeg",
    "image/png",
    "image/webp",
    "application/pdf",
  ]);
  if ("error" in validated) {
    res.status(400).json({ success: false, error: { message: validated.error } });
    return;
  }
  const key = `foodie/vendors/${vendorId}/${crypto.randomUUID()}.${validated.ext}`;
  const uploadResult = await uploadToR2(validated.buffer, key, validated.contentType);

  const doc = await prisma.vendorDocument.create({
    data: {
      vendorId: profile.id,
      type,
      url: uploadResult.url,
      publicId: uploadResult.key,
    },
  });

  res.status(201).json({ success: true, data: doc });
});

export const getDocuments = asyncHandler(async (req: Request, res: Response) => {
  const vendorId = (req.params.id || (req as Request & { user?: { id: string } }).user?.id) as string;
  const profile = await prisma.vendorProfile.findUnique({
    where: { userId: vendorId },
    include: { documents: { orderBy: { uploadedAt: "desc" } } },
  });
  if (!profile) {
    res.status(404).json({ success: false, error: { message: "Vendor not found" } });
    return;
  }
  res.json({ success: true, data: profile.documents });
});
