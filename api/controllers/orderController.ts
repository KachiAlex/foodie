import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { prisma } from "../lib/prisma";
import { updateBuyerPreferences } from "../services/tasteMatchService";
import type { AuthUser } from "../middleware/auth";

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
  const authUser = (req as Request & { user?: AuthUser }).user!;
  const { buyerId, vendorId } = req.query as Record<string, string | undefined>;
  const where =
    authUser.role === "admin"
      ? {
          ...(buyerId ? { buyerId } : {}),
          ...(vendorId ? { vendorId } : {}),
        }
      : authUser.role === "vendor"
        ? { vendorId: authUser.id }
        : { buyerId: authUser.id };
  const data = await prisma.order.findMany({
    where,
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
  const { requestId, vendorId, bidId, deliveryMethod } = req.body;

  const buyerId = (req as Request & { user?: { id: string } }).user?.id;
  if (!buyerId) {
    res.status(401).json({ success: false, error: { message: "Unauthorized" } });
    return;
  }
  if (!requestId || !bidId || !vendorId) {
    res.status(400).json({ success: false, error: { message: "requestId, bidId and vendorId are required" } });
    return;
  }

  const request = await prisma.foodRequest.findUnique({
    where: { id: requestId },
    select: { buyerId: true, status: true },
  });
  if (!request) {
    res.status(404).json({ success: false, error: { message: "Request not found" } });
    return;
  }
  if (request.buyerId !== buyerId) {
    res.status(403).json({ success: false, error: { message: "You can only order on your own requests" } });
    return;
  }

  const bid = await prisma.bid.findUnique({ where: { id: bidId } });
  if (!bid || bid.requestId !== requestId || bid.vendorId !== vendorId) {
    res.status(400).json({ success: false, error: { message: "Bid does not match this request and vendor" } });
    return;
  }

  const foodCost = Math.round(Number(bid.bidAmount) || 0);
  if (foodCost <= 0) {
    res.status(400).json({ success: false, error: { message: "Bid amount is invalid" } });
    return;
  }

  const vp = await prisma.vendorProfile.findUnique({ where: { userId: vendorId } });
  if (deliveryMethod === "vendor_delivery" && !vp?.offersDelivery) {
    res.status(400).json({ success: false, error: { message: "This vendor does not offer delivery" } });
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

  const deliveryFee = deliveryMethod === "vendor_delivery" ? Math.round(Number(vp?.deliveryFeeNaira) || 0) : 0;
  const platformFee = Math.round(foodCost * 0.05);
  const escrowFee = Math.round(foodCost * 0.02);
  const totalAmount = foodCost + deliveryFee + platformFee + escrowFee;

  const order = await prisma.order.create({
    data: {
      requestId,
      buyerId,
      vendorId,
      bidId,
      foodCost,
      deliveryFee,
      platformFee,
      escrowFee,
      totalAmount,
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
  const authUser = (req as Request & { user?: AuthUser }).user!;
  const order = await prisma.order.findUnique({
    where: { id: req.params.id },
    include: {
      buyer: { select: { id: true, name: true } },
      request: true,
      dispute: true,
      review: true,
    },
  });
  if (!order || (order.buyerId !== authUser.id && order.vendorId !== authUser.id && authUser.role !== "admin")) {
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

const TERMINAL_STATUSES = ["completed", "disputed", "cancelled"] as const;
const VENDOR_STATUSES = ["cooking", "ready_for_pickup", "delivered"] as const;
const BUYER_STATUSES = ["picked_up", "delivered", "cancelled"] as const;

export const updateStatus = asyncHandler(async (req: Request, res: Response) => {
  const authUser = (req as Request & { user?: AuthUser }).user!;
  const { status } = req.body;
  if (!VALID_ORDER_STATUSES.includes(status)) {
    res.status(400).json({ success: false, error: { message: "Invalid order status" } });
    return;
  }
  const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!existing || (existing.buyerId !== authUser.id && existing.vendorId !== authUser.id && authUser.role !== "admin")) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }
  if (TERMINAL_STATUSES.includes(existing.status as typeof TERMINAL_STATUSES[number]) || existing.status === "delivered") {
    res.status(400).json({ success: false, error: { message: `Order is already ${existing.status}` } });
    return;
  }
  const isVendor = existing.vendorId === authUser.id;
  const isBuyer = existing.buyerId === authUser.id;
  if (authUser.role !== "admin") {
    if (isVendor) {
      if (!VENDOR_STATUSES.includes(status)) {
        res.status(403).json({ success: false, error: { message: "Vendors can only set: cooking, ready_for_pickup, delivered" } });
        return;
      }
      if (existing.status === "accepted") {
        res.status(400).json({ success: false, error: { message: "Awaiting buyer payment — the order unlocks once escrow is funded" } });
        return;
      }
    }
    if (isBuyer) {
      if (!BUYER_STATUSES.includes(status)) {
        res.status(403).json({ success: false, error: { message: "Buyers can only set: picked_up, delivered, cancelled" } });
        return;
      }
      if (status === "cancelled" && existing.status !== "accepted") {
        res.status(400).json({ success: false, error: { message: "Paid orders can only be cancelled through a dispute — funds are held in escrow" } });
        return;
      }
      if ((status === "picked_up" || status === "delivered") && existing.status === "accepted") {
        res.status(400).json({ success: false, error: { message: "Order has not been paid for yet" } });
        return;
      }
    }
  }
  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { status },
  });

  if (status === "cancelled" && existing.requestId) {
    await prisma.foodRequest.update({ where: { id: existing.requestId }, data: { status: "cancelled" } });
  }

  const otherParty = isVendor ? existing.buyerId : existing.vendorId;
  await notify(
    otherParty,
    "Order update",
    `Order status changed to "${status.replace(/_/g, " ")}"`,
    "order_update"
  );

  res.json({ success: true, data: order });
});

export const confirmDelivery = asyncHandler(async (req: Request, res: Response) => {
  const authUser = (req as Request & { user?: AuthUser }).user!;
  const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!existing || (existing.buyerId !== authUser.id && authUser.role !== "admin")) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }
  if (!["delivered", "picked_up"].includes(existing.status)) {
    res.status(400).json({ success: false, error: { message: "Order is not awaiting delivery confirmation" } });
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
  const authUser = (req as Request & { user?: AuthUser }).user!;
  const { reason } = req.body;

  const existing = await prisma.order.findUnique({ where: { id: req.params.id } });
  if (!existing || (existing.buyerId !== authUser.id && existing.vendorId !== authUser.id && authUser.role !== "admin")) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }
  if (["disputed", "cancelled", "completed"].includes(existing.status)) {
    res.status(400).json({ success: false, error: { message: `Cannot dispute an order that is ${existing.status}` } });
    return;
  }

  const order = await prisma.order.update({
    where: { id: req.params.id },
    data: { status: "disputed" },
  });

  const dispute = await prisma.dispute.create({
    data: {
      orderId: req.params.id,
      openedById: authUser.id,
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
