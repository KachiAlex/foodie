import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { asyncHandler } from "../utils/asyncHandler";
import { prisma } from "../lib/prisma";
import { getJwtSecret } from "../lib/security";
import type { AuthUser } from "../middleware/auth";
import {
  isEmailConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "../services/emailService";

const JWT_SECRET = getJwtSecret();
const JWT_EXPIRES_IN = "7d";

function signToken(user: { id: string; email: string; name: string; role: string }) {
  return jwt.sign({ id: user.id, email: user.email, name: user.name, role: user.role }, JWT_SECRET, {
    expiresIn: JWT_EXPIRES_IN,
  });
}

async function sendVerifyEmail(user: { id: string; email: string; name: string }): Promise<boolean> {
  if (!isEmailConfigured()) {
    console.log(`[email] SMTP not configured — skipping verification email for ${user.email}`);
    return false;
  }
  const token = jwt.sign({ id: user.id, email: user.email, purpose: "verify-email" }, JWT_SECRET, {
    expiresIn: "24h",
  });
  const link = `${process.env.FRONTEND_URL ?? "https://chopvela.com.ng"}/auth/verify-email?token=${token}`;
  try {
    await sendVerificationEmail(user.email, link, user.name);
    return true;
  } catch (e) {
    console.error("[verify email]", e);
    return false;
  }
}

export const signUp = asyncHandler(async (req: Request, res: Response) => {
  const { password, name, role, vendorVerification } = req.body;
  const email = String(req.body.email || "").trim().toLowerCase();
  const safeRole = role === "vendor" ? "vendor" : "buyer";

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    res.status(409).json({ success: false, error: { message: "Email already registered" } });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const user = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role: safeRole,
      verificationStatus: safeRole === "vendor" ? "pending" : "verified",
    },
  });

  if (user.role === "vendor") {
    await prisma.vendorProfile.create({
      data: {
        userId: user.id,
        kitchenName: vendorVerification?.kitchenName?.trim() || name,
        streetAddress: vendorVerification?.streetAddress || "",
        city: vendorVerification?.city || "",
        state: vendorVerification?.state || "",
        landmark: vendorVerification?.landmark || "",
        specialties: ["Nigerian"],
        rating: 0,
        totalOrders: 0,
        isOnline: false,
        verified: false,
      },
    });
    await prisma.escrowWallet.create({
      data: {
        vendorId: user.id,
        available: 0,
        pending: 0,
        totalEarned: 0,
        currency: "NGN",
      },
    });
    // Notify admins that a vendor awaits verification
    prisma.user
      .findMany({ where: { role: "admin" }, select: { id: true } })
      .then((admins) =>
        Promise.all(
          admins.map((admin) =>
            prisma.notification.create({
              data: {
                userId: admin.id,
                title: "New vendor awaiting verification",
                body: `${vendorVerification?.kitchenName?.trim() || name} (${email}) has signed up and is awaiting document review.`,
                type: "vendor_verification",
              },
            })
          )
        )
      )
      .catch((e) => console.error("[notify admins]", e));
  }

  sendVerifyEmail(user);

  res.status(201).json({
    success: true,
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      verificationStatus: user.verificationStatus,
      emailVerified: user.emailVerified,
      token: signToken({ id: user.id, email: user.email, name: user.name, role: user.role }),
    },
  });
});

export const signIn = asyncHandler(async (req: Request, res: Response) => {
  const { password } = req.body;
  const email = String(req.body.email || "").trim().toLowerCase();

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    res.status(401).json({ success: false, error: { message: "Invalid credentials" } });
    return;
  }

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) {
    res.status(401).json({ success: false, error: { message: "Invalid credentials" } });
    return;
  }

  res.json({
    success: true,
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      verificationStatus: user.verificationStatus,
      emailVerified: user.emailVerified,
      token: signToken({ id: user.id, email: user.email, name: user.name, role: user.role }),
    },
  });
});

export const verifyEmail = asyncHandler(async (req: Request, res: Response) => {
  const { token } = req.body;
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET) as { id: string; purpose?: string };
  } catch {
    res.status(400).json({ success: false, error: { message: "Invalid or expired verification link" } });
    return;
  }
  if (payload.purpose !== "verify-email") {
    res.status(400).json({ success: false, error: { message: "Invalid verification link" } });
    return;
  }
  await prisma.user.update({ where: { id: payload.id }, data: { emailVerified: true } });
  res.json({ success: true, data: { message: "Email verified successfully" } });
});

export const resendVerification = asyncHandler(async (req: Request, res: Response) => {
  const authUser = (req as Request & { user?: AuthUser }).user;
  if (!authUser) {
    res.status(401).json({ success: false, error: { message: "Unauthorized" } });
    return;
  }
  const user = await prisma.user.findUnique({ where: { id: authUser.id } });
  if (!user) {
    res.status(404).json({ success: false, error: { message: "User not found" } });
    return;
  }
  if (user.emailVerified) {
    res.json({ success: true, data: { message: "Email already verified" } });
    return;
  }
  const sent = await sendVerifyEmail(user);
  if (!sent) {
    res.status(502).json({ success: false, error: { message: "Could not send verification email — please try again later" } });
    return;
  }
  res.json({ success: true, data: { message: "Verification email sent" } });
});

export const requestPasswordReset = asyncHandler(async (req: Request, res: Response) => {
  const email = String(req.body.email || "").trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  
  if (user) {
    const resetToken = jwt.sign({ id: user.id, email: user.email, purpose: "password-reset" }, JWT_SECRET, { expiresIn: "1h" });
    const resetLink = `${process.env.FRONTEND_URL ?? "https://chopvela.com.ng"}/auth/reset-password?token=${resetToken}`;

    if (isEmailConfigured()) {
      await sendPasswordResetEmail(email, resetLink);
    } else {
      console.log(`[dev] Password reset link for ${email}: ${resetLink}`);
    }
  }

  res.json({
    success: true,
    data: {
      message: "If an account exists with that email, a password reset link has been sent.",
    },
  });
});

export const resetPassword = asyncHandler(async (req: Request, res: Response) => {
  const { token, password } = req.body;
  let payload;
  try {
    payload = jwt.verify(token, JWT_SECRET) as { id: string; email: string; purpose?: string };
  } catch {
    res.status(400).json({ success: false, error: { message: "Invalid or expired reset token" } });
    return;
  }
  if (payload.purpose !== "password-reset") {
    res.status(400).json({ success: false, error: { message: "Invalid or expired reset token" } });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 10);
  await prisma.user.update({
    where: { id: payload.id },
    data: { passwordHash },
  });

  res.json({ success: true, data: { message: "Password reset successfully" } });
});

export const getMe = asyncHandler(async (req: Request, res: Response) => {
  const authUser = (req as Request & { user?: AuthUser }).user;
  if (!authUser) {
    res.status(401).json({ success: false, error: { message: "Unauthorized" } });
    return;
  }
  const user = await prisma.user.findUnique({ where: { id: authUser.id } });
  if (!user) {
    res.status(404).json({ success: false, error: { message: "User not found" } });
    return;
  }
  res.json({
    success: true,
    data: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      verificationStatus: user.verificationStatus,
      emailVerified: user.emailVerified,
    },
  });
});

export const refreshToken = asyncHandler(async (req: Request, res: Response) => {
  const user = (req as Request & { user?: AuthUser }).user;
  if (!user) {
    res.status(401).json({ success: false, error: { message: "Unauthorized" } });
    return;
  }
  const token = signToken({ id: user.id, email: user.email, name: user.name, role: user.role });
  res.json({ success: true, data: { token } });
});

export const signOut = asyncHandler(async (_req: Request, res: Response) => {
  res.json({ success: true, message: "Signed out" });
});
