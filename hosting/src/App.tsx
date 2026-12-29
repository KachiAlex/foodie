import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { useAnalytics } from "@/hooks/useAnalytics";
import { LandingPage } from "@/pages/Landing";
import { ToastViewport } from "@/components/ToastViewport";
import { ErrorBoundary } from "@/components/ErrorBoundary";

const DashboardLanding = lazy(() =>
  import("@/pages/DashboardLanding").then((m) => ({ default: m.DashboardLanding }))
);
const DashboardGuard = lazy(() =>
  import("@/pages/DashboardGuard").then((m) => ({ default: m.DashboardGuard }))
);
const SignUpPage = lazy(() => import("@/pages/auth/SignUp").then((m) => ({ default: m.SignUpPage })));
const SignInPage = lazy(() => import("@/pages/auth/SignIn").then((m) => ({ default: m.SignInPage })));
const ForgotPasswordPage = lazy(() =>
  import("@/pages/auth/ForgotPassword").then((m) => ({ default: m.ForgotPasswordPage }))
);
const VerifyEmailPage = lazy(() =>
  import("@/pages/auth/VerifyEmail").then((m) => ({ default: m.VerifyEmailPage }))
);
const ResetPasswordPage = lazy(() =>
  import("@/pages/auth/ResetPassword").then((m) => ({ default: m.ResetPasswordPage }))
);
const FoodCommunity = lazy(() =>
  import("@/pages/community/FoodCommunity").then((m) => ({ default: m.FoodCommunity }))
);
const BuyerMarket = lazy(() =>
  import("@/pages/community/BuyerMarket").then((m) => ({ default: m.BuyerMarket }))
);
const VendorMarket = lazy(() =>
  import("@/pages/community/VendorMarket").then((m) => ({ default: m.VendorMarket }))
);
const VendorProfile = lazy(() =>
  import("@/pages/community/VendorProfile").then((m) => ({ default: m.VendorProfile }))
);
const DishDetails = lazy(() =>
  import("@/pages/community/DishDetails").then((m) => ({ default: m.DishDetails }))
);
const VendorBids = lazy(() =>
  import("@/pages/community/VendorBids").then((m) => ({ default: m.VendorBids }))
);
const TasteMatch = lazy(() =>
  import("@/pages/community/TasteMatch").then((m) => ({ default: m.TasteMatch }))
);
const FoodCircles = lazy(() =>
  import("@/pages/community/FoodCircles").then((m) => ({ default: m.FoodCircles }))
);

function RouteTracker() {
  const location = useLocation();
  const { track } = useAnalytics();
  useEffect(() => {
    track("pageview", { path: location.pathname + location.search });
  }, [location.pathname, location.search, track]);
  return null;
}

export default function App() {
  return (
    <ErrorBoundary>
      <RouteTracker />
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/sell" element={<Navigate to="/auth/sign-up?role=vendor" replace />} />
          <Route path="/vendor" element={<Navigate to="/auth/sign-up?role=vendor" replace />} />
          <Route path="/become-a-vendor" element={<Navigate to="/auth/sign-up?role=vendor" replace />} />
          <Route path="/auth/sign-up" element={<SignUpPage />} />
          <Route path="/auth/sign-in" element={<SignInPage />} />
          <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/auth/verify-email" element={<VerifyEmailPage />} />
          <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
          <Route path="/community" element={<FoodCommunity />} />
          <Route path="/community/buyer-market" element={<BuyerMarket />} />
          <Route path="/community/vendor-market" element={<VendorMarket />} />
          <Route path="/community/vendors/:id" element={<VendorProfile />} />
          <Route path="/community/dishes/:id" element={<DishDetails />} />
          <Route path="/community/vendor-bids" element={<VendorBids />} />
          <Route path="/community/taste-match" element={<TasteMatch />} />
          <Route path="/community/circles" element={<FoodCircles />} />
          <Route path="/community/circles/:id" element={<FoodCircles />} />
          <Route path="/dashboard" element={<DashboardLanding />} />
          <Route path="/dashboard/:roleSlug" element={<DashboardGuard />} />
        </Routes>
      </Suspense>
      <ToastViewport />
    </ErrorBoundary>
  );
}
