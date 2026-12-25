import { Router } from "express";
import { authenticate } from "../middleware/auth";
import * as favoritesController from "../controllers/favoritesController";

const router = Router();

router.get("/", authenticate, favoritesController.listFavorites);
router.put("/vendors/:id", authenticate, favoritesController.addVendorFavorite);
router.delete("/vendors/:id", authenticate, favoritesController.removeVendorFavorite);
router.put("/dishes/:id", authenticate, favoritesController.addDishFavorite);
router.delete("/dishes/:id", authenticate, favoritesController.removeDishFavorite);

export default router;
