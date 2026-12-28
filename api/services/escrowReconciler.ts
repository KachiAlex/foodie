import { prisma } from "../lib/prisma";
import * as paystack from "./paystackService";
import { creditDeposit, applyTransferOutcome, releaseOrderEscrow, notifyUser } from "../controllers/escrowController";

// Backstop for the Paystack webhook: polls the API for pending escrow
// transactions and applies their real status. Catches events missed when the
// webhook chain was down — and covers apps sharing the account's single
// webhook URL. Also owns order-lifecycle housekeeping: unpaid-order expiry,
// stale-delivery alerts, auto-release, and stuck-transaction alerting.

const MIN_AGE_MS = 2 * 60 * 1000;              // ignore txs created <2min ago (still in-flight)
const DEPOSIT_WINDOW_MS = 24 * 60 * 60 * 1000; // stop polling deposits after 24h
const UNPAID_ORDER_MS = 48 * 60 * 60 * 1000;   // accepted-but-never-paid orders expire
const STALE_DELIVERY_MS = 72 * 60 * 60 * 1000; // delivered-but-unconfirmed → alert admins
const AUTO_RELEASE_MS = 7 * 24 * 60 * 60 * 1000; // delivered >7d, no dispute → release
const STUCK_TX_MS = 24 * 60 * 60 * 1000;       // pending tx older than this → alert admins
const BATCH = 25;
const INTERVAL_MS = 5 * 60 * 1000;

let running = false;

export interface ReconcileResult {
  skipped?: boolean;
  depositsChecked: number;
  depositsCredited: number;
  withdrawalsChecked: number;
  withdrawalsResolved: number;
  ordersExpired: number;
  autoReleased: number;
  alertsSent: number;
  errors: number;
}

async function notifyAdmins(title: string, body: string) {
  const admins = await prisma.user.findMany({ where: { role: "admin" }, select: { id: true } });
  for (const a of admins) {
    await prisma.notification
      .create({ data: { userId: a.id, title, body, type: "escrow_alert" } })
      .catch(() => {});
  }
}

// Deduped admin alert — one notification per entity (dedupeKey embedded in body)
async function alertAdminsOnce(title: string, dedupeKey: string, body: string): Promise<boolean> {
  const existing = await prisma.notification.findFirst({
    where: { type: "escrow_alert", body: { contains: dedupeKey } },
  });
  if (existing) return false;
  await notifyAdmins(title, `${body} [${dedupeKey}]`);
  return true;
}

async function sweepOrderLifecycle(result: ReconcileResult): Promise<void> {
  const now = Date.now();

  // ── Unpaid orders: accepted but never funded → cancel + reopen the request ──
  const unpaid = await prisma.order.findMany({
    where: { status: "accepted", createdAt: { lt: new Date(now - UNPAID_ORDER_MS) } },
    include: { request: { select: { id: true, foodName: true } } },
    take: BATCH,
  });
  for (const order of unpaid) {
    try {
      // Kill pending deposits so a late-completing charge can't credit a dead order
      await prisma.escrowTransaction.updateMany({
        where: { orderId: order.id, type: "deposit", status: "pending" },
        data: { status: "failed" },
      });
      await prisma.order.update({ where: { id: order.id }, data: { status: "cancelled" } });
      if (order.requestId) {
        const remainingBids = await prisma.bid.count({ where: { requestId: order.requestId } });
        await prisma.foodRequest.update({
          where: { id: order.requestId },
          data: { status: remainingBids > 0 ? "bidding" : "open", selectedBidId: null },
        });
        await prisma.bid.updateMany({
          where: { requestId: order.requestId, status: { in: ["selected", "rejected"] } },
          data: { status: "active" },
        });
      }
      await notifyUser(
        order.buyerId,
        "Order expired — payment was never completed",
        `Your order for "${order.request?.foodName ?? "a meal"}" expired unpaid. The request is open again — pick a proposal to restart.`,
        "order_update"
      );
      await notifyUser(
        order.vendorId,
        "Order expired unpaid",
        `The order for "${order.request?.foodName ?? "a meal"}" was cancelled — the buyer never completed payment.`,
        "order_update"
      );
      result.ordersExpired++;
    } catch (err) {
      result.errors++;
      console.error("[escrow-reconciler] unpaid expiry failed", order.id, err);
    }
  }

  // ── Stale deliveries: delivered but never confirmed ──
  const staleCutoff = new Date(now - STALE_DELIVERY_MS);
  const autoCutoff = new Date(now - AUTO_RELEASE_MS);
  const delivered = await prisma.order.findMany({
    where: {
      status: "delivered",
      OR: [
        { deliveredAt: { lt: staleCutoff } },
        { deliveredAt: null, createdAt: { lt: staleCutoff } },
      ],
    },
    include: { request: { select: { foodName: true } } },
    take: BATCH,
  });
  for (const order of delivered) {
    const openDispute = await prisma.dispute.findFirst({
      where: { orderId: order.id, status: { in: ["open", "under_review"] } },
    });
    if (openDispute) continue;

    const ageHrs = Math.round((now - (order.deliveredAt ?? order.createdAt).getTime()) / 3_600_000);
    const isAuto = (order.deliveredAt ?? order.createdAt) < autoCutoff;

    if (isAuto) {
      try {
        await releaseOrderEscrow(order.id);
        await notifyUser(
          order.buyerId,
          "Order auto-completed",
          `"${order.request?.foodName ?? "Your order"}" was delivered ${ageHrs}h ago and auto-completed — escrow released to the vendor.`,
          "order_update"
        );
        result.autoReleased++;
      } catch (err) {
        result.errors++;
        await alertAdminsOnce(
          "Auto-release failed",
          order.id,
          `Order for "${order.request?.foodName ?? "meal"}" could not auto-release: ${err instanceof Error ? err.message : "unknown"}. Order`
        );
      }
    } else if (
      await alertAdminsOnce(
        "Stale delivery awaiting confirmation",
        order.id,
        `"${order.request?.foodName ?? "An order"}" was delivered ${ageHrs}h ago and is still unconfirmed — ₦${Number(order.totalAmount).toLocaleString()} sits in escrow. Order`
      )
    ) {
      result.alertsSent++;
    }
  }

  // ── Stuck transactions: pending too long → alert admins ──
  const stuckCutoff = new Date(now - STUCK_TX_MS);
  const stuckDeposits = await prisma.escrowTransaction.findMany({
    where: { type: "deposit", status: "pending", createdAt: { lt: stuckCutoff } },
    take: BATCH,
  });
  for (const tx of stuckDeposits) {
    if (
      await alertAdminsOnce(
        "Stuck deposit",
        tx.id,
        `Deposit ${tx.paystackReference ?? tx.id} (₦${Number(tx.amount).toLocaleString()}) has been pending >24h — checkout may have been abandoned or the charge needs review. Tx`
      )
    ) {
      result.alertsSent++;
    }
  }
  const stuckWithdrawals = await prisma.escrowTransaction.findMany({
    where: { type: "withdrawal", status: "pending", createdAt: { lt: stuckCutoff } },
    take: BATCH,
  });
  for (const tx of stuckWithdrawals) {
    if (
      await alertAdminsOnce(
        "Stuck withdrawal",
        tx.id,
        `Withdrawal ${tx.paystackReference ?? tx.id} (₦${Number(tx.amount).toLocaleString()}) pending >24h — may need OTP approval in the Paystack dashboard. Tx`
      )
    ) {
      result.alertsSent++;
    }
  }
}

export async function reconcileEscrow(): Promise<ReconcileResult> {
  const result: ReconcileResult = {
    depositsChecked: 0,
    depositsCredited: 0,
    withdrawalsChecked: 0,
    withdrawalsResolved: 0,
    ordersExpired: 0,
    autoReleased: 0,
    alertsSent: 0,
    errors: 0,
  };
  if (running) return { ...result, skipped: true };
  running = true;
  try {
    const minAge = new Date(Date.now() - MIN_AGE_MS);

    const deposits = await prisma.escrowTransaction.findMany({
      where: {
        type: "deposit",
        status: "pending",
        createdAt: { lt: minAge, gt: new Date(Date.now() - DEPOSIT_WINDOW_MS) },
        paystackReference: { not: null },
      },
      take: BATCH,
    });
    for (const tx of deposits) {
      result.depositsChecked++;
      try {
        const v = await paystack.verifyTransaction(tx.paystackReference!);
        // Only credit on definitive success — never fail a deposit here, a
        // checkout session can still be completed later.
        if (v.status === "success" && (await creditDeposit(tx.paystackReference!))) {
          result.depositsCredited++;
        }
      } catch {
        result.errors++;
      }
    }

    const withdrawals = await prisma.escrowTransaction.findMany({
      where: {
        type: "withdrawal",
        status: "pending",
        createdAt: { lt: minAge },
        paystackReference: { not: null },
      },
      take: BATCH,
    });
    for (const tx of withdrawals) {
      result.withdrawalsChecked++;
      try {
        const t = await paystack.verifyTransfer(tx.paystackReference!);
        if (await applyTransferOutcome(tx.paystackReference!, t.status)) {
          result.withdrawalsResolved++;
        }
      } catch {
        result.errors++;
      }
    }

    await sweepOrderLifecycle(result);
  } finally {
    running = false;
  }
  return result;
}

export function startEscrowReconciler(): void {
  setInterval(() => {
    reconcileEscrow()
      .then((r) => {
        if (!r.skipped && (r.depositsCredited || r.withdrawalsResolved || r.ordersExpired || r.autoReleased || r.alertsSent || r.errors)) {
          console.log("[escrow-reconciler]", JSON.stringify(r));
        }
      })
      .catch((err) => console.error("[escrow-reconciler] sweep failed", err));
  }, INTERVAL_MS).unref();

  // First sweep shortly after boot
  setTimeout(() => reconcileEscrow().catch(() => {}), 30_000).unref();
}
