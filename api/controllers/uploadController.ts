import { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { uploadToR2 } from "../lib/r2";
import { validateBase64Upload } from "../lib/uploadValidation";
import crypto from "crypto";

export const uploadImage = asyncHandler(async (req: Request, res: Response) => {
  const { fileBase64, folder } = req.body;
  const userId = (req as any).user?.id;

  if (!fileBase64) {
    res.status(400).json({ success: false, error: { message: "File is required" } });
    return;
  }

  const validated = validateBase64Upload(fileBase64, ["image/jpeg", "image/png", "image/webp"]);
  if ("error" in validated) {
    res.status(400).json({ success: false, error: { message: validated.error } });
    return;
  }

  const allowedFolders = ["foodie/uploads", "foodie/reviews", "foodie/menu", "foodie/circles"];
  const requested = typeof folder === "string" ? folder.replace(/[^a-zA-Z0-9/_-]/g, "") : "";
  const folderPath = allowedFolders.includes(requested)
    ? `${requested}/${userId || "guest"}`
    : `foodie/uploads/${userId || "guest"}`;
  const key = `${folderPath}/${crypto.randomUUID()}.${validated.ext}`;

  const result = await uploadToR2(validated.buffer, key, validated.contentType);

  res.status(201).json({
    success: true,
    data: {
      url: result.url,
      publicId: result.key,
    },
  });
});
