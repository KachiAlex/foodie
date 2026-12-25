import { Router } from "express";
import authRoutes from "./auth";
import requestRoutes from "./requests";
import bidRoutes from "./bids";
import orderRoutes from "./orders";
import vendorRoutes from "./vendors";
import adminRoutes from "./admin";
import escrowRoutes from "./escrow";
import notificationRoutes from "./notifications";
import vendorMarketRoutes from "./vendorMarket";
import reviewRoutes from "./review";
import uploadRoutes from "./upload";
import tasteMatchRoutes from "./tasteMatch";
import bidPricingRoutes from "./bidPricing";
import foodCircleRoutes from "./foodCircles";
import favoritesRoutes from "./favorites";

const router = Router();

router.use("/auth", authRoutes);
router.use("/requests", requestRoutes);
router.use("/bids", bidRoutes);
router.use("/orders", orderRoutes);
router.use("/vendors", vendorRoutes);
router.use("/admin", adminRoutes);
router.use("/escrow", escrowRoutes);
router.use("/notifications", notificationRoutes);
router.use("/community", vendorMarketRoutes);
router.use("/reviews", reviewRoutes);
router.use("/upload", uploadRoutes);
router.use("/taste-match", tasteMatchRoutes);
router.use("/bid-pricing", bidPricingRoutes);
router.use("/circles", foodCircleRoutes);
router.use("/favorites", favoritesRoutes);

export default router;
