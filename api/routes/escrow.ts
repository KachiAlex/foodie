import { Router } from "express";
import { authenticate, requireRole } from "../middleware/auth";
import { validate } from "../middleware/validate";
import * as escrowController from "../controllers/escrowController";
import {
  initiatePaymentSchema,
  withdrawSchema,
  legacyDepositSchema,
} from "../validators/routeSchemas";

const router = Router();

router.get("/wallet", authenticate, escrowController.getWallet);
router.get("/transactions", authenticate, escrowController.getTransactions);
router.get("/banks", authenticate, escrowController.getBanks);

// Paystack payment flow
router.post("/initiate-payment", authenticate, validate(initiatePaymentSchema), escrowController.initiatePayment);
router.post("/verify-payment", escrowController.verifyPayment);        // called by frontend after Paystack redirect (no auth)
router.post("/webhook", escrowController.paystackWebhook);             // Paystack webhook URL (signature-verified)
router.post("/release/:orderId", authenticate, requireRole("admin"), escrowController.releaseEscrow);
router.post("/refund/:orderId", authenticate, requireRole("admin"), escrowController.refundEscrow);
router.post("/reconcile", authenticate, requireRole("admin"), escrowController.reconcileNow);

// Wallet operations
router.post("/deposit", authenticate, requireRole("admin"), validate(legacyDepositSchema), escrowController.deposit);
router.post("/withdraw", authenticate, requireRole("vendor"), validate(withdrawSchema), escrowController.withdraw);

export default router;
