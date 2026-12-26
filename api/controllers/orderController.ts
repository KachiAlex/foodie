import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { prisma } from "../lib/prisma";
import { updateBuyerPreferences } from "../services/tasteMatchService";

async function notify(userId: string, title: string, body: string, type: string) {
  try {
    await prisma.notification.create({
      data: { userId, title, body, type },
    });
  } catch (err) {
    console.error("[notification] failed to create notification for user", userId, { title, type, error: err });
  }
}

export const listOrders = asyncHandler(async (req: Request, res: Response) => {
  const { buyerId, vendorId } = req.query as Record<string, string | undefined>;
  const data = await prisma.order.findMany({
    where: {
      ...(buyerId ? { buyerId } : {}),
      ...(vendorId ? { vendorId } : {}),
    },
    orderBy: { createdAt: "desc" },
    include: {
      buyer: { select: { id: true, name: true, email: true } },
      request: true,
      dispute: true,
      review: true,
    },
  });
  res.json({ success: true, data });
});

export const createOrder = asyncHandler(async (req: Request, res: Response) => {
  const {
    requestId,
    vendorId,
    bidId,
    foodCost,
    deliveryFee,
    platformFee,
    escrowFee,
    totalAmount,
    deliveryMethod,
  } = req.body;

  const buyerId = (req as Request & { user?: { id: string } }).user?.id;
  if (!buyerId) {
    res.status(401).json({ success: false, error: { message: "Unauthorized" } });
    return;
  }
  if (!vendorId) {
    res.status(400).json({ success: false, error: { message: "vendorId is required" } });
    return;
  }
  if (!requestId || !bidId) {
    res.status(400).json({ success: false, error: { message: "requestId and bidId are required" } });
    return;
  }

  const existingActiveOrder = await prisma.order.findFirst({
    where: {
      requestId,
      status: { notIn: ["cancelled", "disputed"] },
    },
  });
  if (existingActiveOrder) {
    res.status(409).json({ success: false, error: { message: "An active order already exists for this request" } });
    return;
  }

  const order = await prisma.order.create({
    data: {
      requestId,
      buyerId,
      vendorId,
      bidId,
      foodCost: Number(foodCost) || 0,
      deliveryFee: Number(deliveryFee) || 0,
      platformFee: Number(platformFee) || 0,
      escrowFee: Number(escrowFee) || 0,
      totalAmount: Number(totalAmount) || 0,
      deliveryMethod: deliveryMethod === "vendor_delivery" ? "vendor_delivery" : "pickup",
      status: "accepted",
    },
    include: {
      buyer: { select: { id: true, name: true } },
      request: true,
      review: true,
    },
  });

  // Notify vendor that their bid was selected and payment is pending
  await notify(
    vendorId,
    "Bid selected",
    `Your bid for "${order.request?.foodName ?? "a request"}" was selected. Awaiting buyer payment.`,
    "bid_selected"
  );

  res.status(201).json({ success: true, data: order });
});

export const getOrder = asyncHandler(async (req: Request, res: Response) => {
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: {
      buyer: { select: { id: true, name: true } },
      request: true,
      dispute: true,
      review: true,
    },
  });
  if (!order) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }
  res.json({ success: true, data: order });
});

const VALID_ORDER_STATUSES = [
  "paid",
  "accepted",
  "cooking",
  "ready_for_pickup",
  "picked_up",
  "delivered",
  "completed",
  "disputed",
  "cancelled",
] as const;

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const { status } = req.body;
  if (!VALID_ORDER_STATUSES.includes(status)) {
    res.status(400).json({ success: false, error: { message: "Invalid order status" } });
    return;
  }
  const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }
  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { status },
  });

  await notify(
    existing.buyerId,
    "Order update",
    `Your order status changed to "${status}"`,
    "order_update"
  );

  res.json({ success: true, data: order });
});

export const confirmDelivery = asyncHandler(async (req: Request, res: Response) => {
  const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }
  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { status: "completed", deliveredAt: new Date() },
    include: {
      buyer: { select: { id: true, name: true } },
      request: true,
      review: true,
    },
  });

  // Update buyer's taste preferences after order completion
  updateBuyerPreferences(existing.buyerId).catch((err) =>
    console.error("[taste-match] Failed to update preferences:", err)
  );

  res.json({ success: true, data: order });
});

export const openDispute = asyncHandler(async (req: Request, res: Response) => {
  const { reason, openedById } = req.body;

  const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!existing) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }

  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { status: "disputed" },
  });

  const dispute = await prisma.dispute.create({
    data: {
      orderId: req.params.id,
      openedById,
      reason,
      status: "open",
    },
    include: {
      order: true,
      openedBy: { select: { id: true, name: true } },
    },
  });

  res.json({ success: true, data: { order, dispute } });
});

export const reorder = asyncHandler(async (req: Request, res: Response) => {
  const buyerId = (req as Request & { user?: { id: string } }).user?.id as string;

  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: { request: true, buyer: { select: { name: true } } },
  });
  if (!order || order.buyerId !== buyerId) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }
  if (order.status !== "delivered" && order.status !== "completed") {
    res.status(400).json({ success: false, error: { message: "Only completed orders can be reordered" } });
    return;
  }

  const src = order.request;
  const request = await prisma.foodRequest.create({
    data: {
      buyerId,
      foodName: src.foodName,
      category: src.category,
      quantity: src.quantity,
      unit: src.unit,
      budgetMin: src.budgetMin,
      budgetMax: src.budgetMax,
      deliveryAddress: src.deliveryAddress,
      deliveryLat: src.deliveryLat,
      deliveryLong: src.deliveryLong,
      deliveryDateTime: new Date(Date.now() + 24 * 60 * 60 * 1000),
      instructions: src.instructions,
      imageUrl: src.imageUrl,
      status: "open",
    },
  });

  await notify(
    order.vendorId,
    "Repeat request",
    `${order.buyer.name} wants "${src.foodName}" again — same spec as their last order. Bid before others do.`,
    "order_update"
  );

  res.status(201).json({ success: true, data: request });
});
