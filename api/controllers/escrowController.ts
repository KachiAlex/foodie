import crypto from "crypto";
import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { prisma } from "../lib/prisma";
import type { AuthUser } from "../middleware/auth";
import * as paystack from "../services/paystackService";

// ─── GET WALLET ────────────────────────────────────────────────────────────────

export const getWallet = asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as Request & { user?: AuthUser }).user!.id;
  const wallet = await prisma.escrowWallet.findUnique({ where: { vendorId: userId } });
  if (!wallet) {
    res.status(404).json({ success: false, error: { message: "Wallet not found" } });
    return;
  }
  res.json({ success: true, data: wallet });
});

// ─── GET TRANSACTIONS ──────────────────────────────────────────────────────────

export const getTransactions = asyncHandler(async (req: Request, res: Response) => {
  const userId = (req as Request & { user?: AuthUser }).user!.id;
  const data = await prisma.escrowTransaction.findMany({
    where: { vendorId: userId },
    orderBy: { createdAt: "desc" },
    include: { vendor: { select: { id: true, name: true } } },
  });
  res.json({ success: true, data });
});

// ─── INITIATE PAYMENT (buyer pays for an order) ────────────────────────────────
// POST /api/escrow/initiate-payment
// Body: { orderId }
// Returns: { authorization_url, reference }

export const initiatePayment = asyncHandler(async (req: Request, res: Response) => {
  const buyer = (req as Request & { user?: AuthUser }).user!;
  const { orderId } = req.body as { orderId: string };

  const order = await prisma.order.findUnique({
    where: { id: orderId },
    include: { buyer: { select: { id: true, email: true, name: true } }, request: true },
  });

  if (!order) {
    res.status(404).json({ success: false, error: { message: "Order not found" } });
    return;
  }
  if (order.buyerId !== buyer.id) {
    res.status(403).json({ success: false, error: { message: "Not your order" } });
    return;
  }
  if (order.status !== "accepted") {
    res.status(400).json({ success: false, error: { message: `Order already in status: ${order.status}` } });
    return;
  }

  // Expire any previous unpaid deposit attempts so only one payable reference exists
  await prisma.escrowTransaction.updateMany({
    where: { orderId, type: "deposit", status: "pending" },
    data: { status: "failed" },
  });

  const reference = `fdm_${orderId}_${Date.now()}`;
  const amount = Number(order.totalAmount);

  const result = await paystack.initializeTransaction({
    email: order.buyer.email,
    amount,
    reference,
    metadata: { app: "chopvela", orderId, buyerId: buyer.id, vendorId: order.vendorId },
    callback_url: `${process.env.FRONTEND_URL ?? "https://chopvela.com.ng"}/community/buyer-market?payment=success&ref=${reference}`,
  });

  // Create a pending escrow transaction
  await prisma.escrowTransaction.create({
    data: {
      orderId,
      vendorId: order.vendorId,
      amount,
      type: "deposit",
      status: "pending",
      paystackReference: reference,
      paystackAccessCode: result.access_code,
      metadata: JSON.stringify({ buyerId: buyer.id }),
    },
  });

  res.json({ success: true, data: { authorization_url: result.authorization_url, reference } });
});

// ─── VERIFY PAYMENT (called after redirect OR as Paystack webhook) ─────────────
// POST /api/escrow/verify-payment
// Body: { reference } or Paystack webhook payload

function rawBodyOf(req: Request): Buffer {
  return Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body ?? {}));
}

function parsedBody(req: Request): any {
  if (Buffer.isBuffer(req.body)) {
    try {
      return JSON.parse(req.body.toString("utf8") || "{}");
    } catch {
      return {};
    }
  }
  return req.body ?? {};
}

export const verifyPayment = asyncHandler(async (req: Request, res: Response) => {
  // Paystack webhook signature verification
  const paystackSig = req.headers["x-paystack-signature"] as string | undefined;
  const secret = process.env.PAYSTACK_SECRET_KEY ?? "";

  if (paystackSig) {
    const hash = crypto.createHmac("sha512", secret).update(rawBodyOf(req)).digest("hex");
    if (hash !== paystackSig) {
      res.status(401).json({ success: false, error: { message: "Invalid signature" } });
      return;
    }
  }

  const body = parsedBody(req);
  const reference: string = body?.data?.reference ?? body?.reference;

  if (!reference) {
    res.status(400).json({ success: false, error: { message: "reference required" } });
    return;
  }

  const verification = await paystack.verifyTransaction(reference);

  if (verification.status !== "success") {
    res.json({ success: false, data: { status: verification.status } });
    return;
  }

  const credited = await creditDeposit(reference);
  res.json({ success: true, data: credited ? { status: "success", orderId: credited } : { status: "already_processed" } });
});

// Atomically claim a pending deposit and fund the vendor's pending balance.
// Returns the orderId on credit, null if already processed/unknown.
export async function creditDeposit(reference: string): Promise<string | null> {
  const claim = await prisma.escrowTransaction.updateMany({
    where: { paystackReference: reference, type: "deposit", status: "pending" },
    data: { status: "completed" },
  });

  if (claim.count === 0) return null;

  const escrowTx = await prisma.escrowTransaction.findFirst({
    where: { paystackReference: reference, type: "deposit" },
  });
  const orderId = escrowTx!.orderId!;
  const vendorId = escrowTx!.vendorId;
  const amount = Number(escrowTx!.amount);

  // Hold funds in vendor wallet as pending (not yet available until delivery)
  const wallet = await prisma.escrowWallet.findUnique({ where: { vendorId } });
  if (wallet) {
    await prisma.escrowWallet.update({
      where: { vendorId },
      data: { pending: { increment: amount } },
    });
  } else {
    await prisma.escrowWallet.create({
      data: { vendorId, available: 0, pending: amount, totalEarned: 0, currency: "NGN" },
    });
  }

  // Advance order to paid
  const order = await prisma.order.update({
    where: { id: orderId },
    data: { status: "paid" },
  });

  // Advance linked request to paid
  if (order.requestId) {
    await prisma.foodRequest.update({
      where: { id: order.requestId },
      data: { status: "paid" },
    });
  }

  await notifyUser(vendorId, "Payment received", "A buyer paid into escrow — you can start preparing the order.", "payment");

  return orderId;
}

// ─── PAYSTACK WEBHOOK (transfers + charges) ───────────────────────────────────
// POST /api/escrow/webhook — register as THE Paystack webhook URL (one per account)

export const paystackWebhook = asyncHandler(async (req: Request, res: Response) => {
  const secret = process.env.PAYSTACK_SECRET_KEY ?? "";
  const paystackSig = req.headers["x-paystack-signature"] as string | undefined;

  if (secret) {
    const hash = crypto.createHmac("sha512", secret).update(rawBodyOf(req)).digest("hex");
    if (!paystackSig || hash !== paystackSig) {
      res.status(401).json({ success: false, error: { message: "Invalid signature" } });
      return;
    }
  } else {
    console.warn("[webhook] PAYSTACK_SECRET_KEY not set — signature verification disabled");
  }

  const body = parsedBody(req);
  const event: string | undefined = body?.event;
  const data = body?.data;
  const reference: string | undefined = data?.reference;

  if (event === "charge.success" && reference) {
    const verification = await paystack.verifyTransaction(reference).catch(() => null);
    if (verification?.status === "success") await creditDeposit(reference);
  } else if (event?.startsWith("transfer.") && reference) {
    await applyTransferOutcome(reference, event.slice("transfer.".length));
  }

  res.json({ success: true });
});

// Applies a terminal transfer status to a pending withdrawal — shared by the
// webhook handler and the escrow reconciler. Returns true when a tx changed.
export async function applyTransferOutcome(reference: string, status: string): Promise<boolean> {
  if (status === "success") {
    const r = await prisma.escrowTransaction.updateMany({
      where: { paystackReference: reference, type: "withdrawal", status: "pending" },
      data: { status: "completed" },
    });
    return r.count > 0;
  }
  if (status !== "failed" && status !== "reversed") return false;

  // Claim the pending withdrawal, then re-credit the vendor's available balance
  const claim = await prisma.escrowTransaction.updateMany({
    where: { paystackReference: reference, type: "withdrawal", status: "pending" },
    data: { status: "failed" },
  });
  if (claim.count === 0) return false;

  const tx = await prisma.escrowTransaction.findFirst({ where: { paystackReference: reference } });
  if (tx) {
    await prisma.escrowWallet.update({
      where: { vendorId: tx.vendorId },
      data: { available: { increment: Number(tx.amount) } },
    });
    await notifyUser(
      tx.vendorId,
      "Withdrawal failed",
      `₦${Number(tx.amount).toLocaleString()} was returned to your available balance — the transfer ${status === "reversed" ? "was reversed" : "failed"}.`,
      "withdrawal"
    );
  }
  return true;
}

// POST /api/escrow/reconcile — admin-triggered sweep (also runs on a timer)
export const reconcileNow = asyncHandler(async (_req: Request, res: Response) => {
  const { reconcileEscrow } = await import("../services/escrowReconciler");
  const result = await reconcileEscrow();
  res.json({ success: true, data: result });
});

// ─── SHARED ESCROW ENGINE ────────────────────────────────────────────────────

export async function notifyUser(userId: string, title: string, body: string, type: string) {
  try {
    await prisma.notification.create({ data: { userId, title, body, type } });
  } catch (err) {
    console.error("[notification] failed", { title, type, error: err });
  }
}

export class EscrowError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function releaseOrderEscrow(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId } });
  if (!order) throw new EscrowError(404, "Order not found");
  if (order.status !== "delivered" && order.status !== "completed") {
    throw new EscrowError(400, "Order must be delivered before escrow release");
  }

  const alreadyReleased = await prisma.escrowTransaction.findFirst({
    where: { orderId, type: "release", status: "completed" },
  });
  if (alreadyReleased) throw new EscrowError(409, "Escrow already released for this order");

  const vendorId = order.vendorId;
  const amount = Number(order.totalAmount);
  const platformFee = Number(order.platformFee);
  const escrowFee = Number(order.escrowFee);
  // Vendor earns food + their delivery charge; platform keeps platformFee + escrowFee
  const releaseAmount = amount - platformFee - escrowFee;

  const wallet = await prisma.escrowWallet.findUnique({ where: { vendorId } });
  if (!wallet) throw new EscrowError(404, "Vendor wallet not found");
  if (Number(wallet.pending) < amount) {
    throw new EscrowError(400, `Wallet pending balance (₦${Number(wallet.pending).toLocaleString()}) is below the held amount — payment may not have been verified`);
  }

  await prisma.escrowWallet.update({
    where: { vendorId },
    data: {
      pending: { decrement: amount },
      available: { increment: releaseAmount },
      totalEarned: { increment: releaseAmount },
    },
  });

  const tx = await prisma.escrowTransaction.create({
    data: {
      orderId,
      vendorId,
      amount: releaseAmount,
      type: "release",
      status: "completed",
      metadata: JSON.stringify({ platformFee, escrowFee, grossAmount: amount }),
    },
  });

  await prisma.order.update({
    where: { id: orderId },
    data: { status: "completed", deliveredAt: order.deliveredAt ?? new Date() },
  });

  await notifyUser(vendorId, "Payout released", `₦${releaseAmount.toLocaleString()} is now available for withdrawal.`, "payout");

  return tx;
}

export async function refundOrderEscrow(orderId: string) {
  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { request: true } });
  if (!order) throw new EscrowError(404, "Order not found");

  const deposit = await prisma.escrowTransaction.findFirst({
    where: { orderId, type: "deposit", status: "completed" },
    orderBy: { createdAt: "desc" },
  });
  if (!deposit) throw new EscrowError(400, "No verified payment found for this order");

  const alreadyRefunded = await prisma.escrowTransaction.findFirst({
    where: { orderId, type: "refund" },
  });
  if (alreadyRefunded) throw new EscrowError(409, "Escrow already refunded for this order");

  const vendorId = order.vendorId;
  const amount = Number(deposit.amount);
  const wallet = await prisma.escrowWallet.findUnique({ where: { vendorId } });
  if (!wallet || Number(wallet.pending) < amount) {
    throw new EscrowError(400, "Held funds are no longer in the vendor's pending balance");
  }

  // Remove the hold from the vendor wallet first — ledger is always correct
  await prisma.escrowWallet.update({
    where: { vendorId },
    data: { pending: { decrement: amount } },
  });

  // Attempt the real Paystack refund; a failure leaves a pending tx for retry
  let refundStatus: "completed" | "pending" = "completed";
  let refundNote = "";
  try {
    if (deposit.paystackReference) await paystack.refundTransaction(deposit.paystackReference);
  } catch (err) {
    refundStatus = "pending";
    refundNote = `Paystack refund failed — retry required: ${err instanceof Error ? err.message : "unknown"}`;
    console.error("[escrow] Paystack refund failed", { orderId, error: err });
  }

  const tx = await prisma.escrowTransaction.create({
    data: {
      orderId,
      vendorId,
      amount,
      type: "refund",
      status: refundStatus,
      paystackReference: deposit.paystackReference,
      metadata: JSON.stringify({ buyerId: order.buyerId, note: refundNote }),
    },
  });

  await prisma.order.update({ where: { id: orderId }, data: { status: "cancelled" } });
  if (order.requestId) {
    await prisma.foodRequest.update({ where: { id: order.requestId }, data: { status: "cancelled" } });
  }
  await prisma.dispute.updateMany({ where: { orderId, status: "open" }, data: { status: "resolved", resolution: "Refunded to buyer", resolvedAt: new Date() } });

  await notifyUser(order.buyerId, "Refund processed", `₦${amount.toLocaleString()} was refunded for "${order.request?.foodName ?? "your order"}".`, "refund");
  await notifyUser(vendorId, "Order refunded", `The escrow hold for "${order.request?.foodName ?? "an order"}" was released back to the buyer.`, "refund");

  return tx;
}

// ─── RELEASE ESCROW (called on delivery confirmation) ─────────────────────────
// POST /api/escrow/release/:orderId

export const releaseEscrow = asyncHandler(async (req: Request, res: Response) => {
  const authUser = (req as Request & { user?: AuthUser }).user!;
  if (authUser.role !== "admin") {
    res.status(403).json({ success: false, error: { message: "Only admins can release escrow" } });
    return;
  }
  try {
    const tx = await releaseOrderEscrow(req.params.orderId);
    res.json({ success: true, data: tx });
  } catch (err) {
    if (err instanceof EscrowError) {
      res.status(err.status).json({ success: false, error: { message: err.message } });
      return;
    }
    throw err;
  }
});

// ─── REFUND ESCROW (cancelled/disputed orders) ────────────────────────────────
// POST /api/escrow/refund/:orderId

export const refundEscrow = asyncHandler(async (req: Request, res: Response) => {
  const authUser = (req as Request & { user?: AuthUser }).user!;
  if (authUser.role !== "admin") {
    res.status(403).json({ success: false, error: { message: "Only admins can process refunds" } });
    return;
  }
  try {
    const tx = await refundOrderEscrow(req.params.orderId);
    res.json({ success: true, data: tx });
  } catch (err) {
    if (err instanceof EscrowError) {
      res.status(err.status).json({ success: false, error: { message: err.message } });
      return;
    }
    throw err;
  }
});

// ─── BANK LIST (for withdraw form) ────────────────────────────────────────────

export const getBanks = asyncHandler(async (_req: Request, res: Response) => {
  const banks = await paystack.listBanks();
  res.json({ success: true, data: banks });
});

// ─── WITHDRAW (vendor withdraws available balance) ────────────────────────────
// POST /api/escrow/withdraw
// Body: { amount, account_number, bank_code }

export const withdraw = asyncHandler(async (req: Request, res: Response) => {
  const vendor = (req as Request & { user?: AuthUser }).user!;
  const { amount, account_number, bank_code } = req.body as {
    amount: number;
    account_number: string;
    bank_code: string;
  };

  // Resolve the account first — surfaces typos/bad bank codes before any money
  // moves, and gives us the bank's own account-holder name for the recipient.
  let resolved;
  try {
    resolved = await paystack.resolveAccount(account_number, bank_code);
  } catch {
    res.status(400).json({ success: false, error: { message: "Could not resolve that account number with the selected bank" } });
    return;
  }

  // Atomic conditional debit — concurrent withdraws can't both pass the check.
  const debit = await prisma.escrowWallet.updateMany({
    where: { vendorId: vendor.id, available: { gte: amount } },
    data: { available: { decrement: amount } },
  });
  if (debit.count === 0) {
    res.status(400).json({ success: false, error: { message: "Insufficient available balance" } });
    return;
  }

  try {
    const recipient = await paystack.createTransferRecipient({
      name: resolved.account_name,
      account_number,
      bank_code,
    });

    const reference = `fdm_withdraw_${vendor.id}_${Date.now()}`;
    const transfer = await paystack.initiateTransfer({
      amount,
      recipient: recipient.recipient_code,
      reason: "ChopVela vendor payout",
      reference,
    });

    const tx = await prisma.escrowTransaction.create({
      data: {
        vendorId: vendor.id,
        amount,
        type: "withdrawal",
        status: transfer.status === "success" ? "completed" : "pending",
        paystackReference: reference,
        metadata: JSON.stringify({ transfer_code: transfer.transfer_code, account_name: resolved.account_name }),
      },
    });

    res.json({ success: true, data: tx });
  } catch (err) {
    await prisma.escrowWallet.update({
      where: { vendorId: vendor.id },
      data: { available: { increment: amount } },
    });
    throw err;
  }
});

// ─── LEGACY deposit kept for admin use ────────────────────────────────────────
export const deposit = asyncHandler(async (req: Request, res: Response) => {
  const { vendorId, amount, orderId } = req.body;
  const tx = await prisma.escrowTransaction.create({
    data: { vendorId, orderId, amount: Number(amount) || 0, type: "deposit", status: "completed" },
  });
  const wallet = await prisma.escrowWallet.findUnique({ where: { vendorId } });
  if (wallet) {
    await prisma.escrowWallet.update({
      where: { vendorId },
      data: { pending: { increment: Number(amount) || 0 } },
    });
  } else {
    await prisma.escrowWallet.create({
      data: { vendorId, available: 0, pending: Number(amount) || 0, totalEarned: 0, currency: "NGN" },
    });
  }
  res.json({ success: true, data: tx });
});
