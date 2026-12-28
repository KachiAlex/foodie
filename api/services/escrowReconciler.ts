import { prisma } from "../lib/prisma";
import * as paystack from "./paystackService";
import { creditDeposit, applyTransferOutcome } from "../controllers/escrowController";

// Backstop for the Paystack webhook: polls the API for pending escrow
// transactions and applies their real status. Catches events missed when the
// webhook chain was down — and covers apps sharing the account's single
// webhook URL.

const MIN_AGE_MS = 2 * 60 * 1000;              // ignore txs created <2min ago (still in-flight)
const DEPOSIT_WINDOW_MS = 24 * 60 * 60 * 1000; // stop polling deposits after 24h
const BATCH = 25;
const INTERVAL_MS = 5 * 60 * 1000;

let running = false;

export interface ReconcileResult {
  skipped?: boolean;
  depositsChecked: number;
  depositsCredited: number;
  withdrawalsChecked: number;
  withdrawalsResolved: number;
  errors: number;
}

export async function reconcileEscrow(): Promise<ReconcileResult> {
  const result: ReconcileResult = {
    depositsChecked: 0,
    depositsCredited: 0,
    withdrawalsChecked: 0,
    withdrawalsResolved: 0,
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
  } finally {
    running = false;
  }
  return result;
}

export function startEscrowReconciler(): void {
  setInterval(() => {
    reconcileEscrow()
      .then((r) => {
        if (!r.skipped && (r.depositsCredited || r.withdrawalsResolved || r.errors)) {
          console.log("[escrow-reconciler]", JSON.stringify(r));
        }
      })
      .catch((err) => console.error("[escrow-reconciler] sweep failed", err));
  }, INTERVAL_MS).unref();

  // First sweep shortly after boot
  setTimeout(() => reconcileEscrow().catch(() => {}), 30_000).unref();
}
