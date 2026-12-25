import { usePageMeta } from "../../hooks/usePageMeta";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Avatar, Btn, Empty, PageHead, Pill } from "@/components/redesign/ui";
import { useAuth } from "@/context/AuthContext";
import { getMatchedVendors, type VendorMatchScore } from "@/services/tasteMatchApi";

export function TasteMatch() {
  usePageMeta("Taste Match", "Discover dishes that match your taste on ChopVela.");
  const navigate = useNavigate();
  const { user } = useAuth();
  const [matches, setMatches] = useState<VendorMatchScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    getMatchedVendors()
      .then(setMatches)
      .catch(() => setError("We couldn't load your matches. Please try again."))
      .finally(() => setLoading(false));
  }, [user]);

  return (
    <PublicShell>
      <PageHead
        title="Taste Match"
        desc="Discover kitchens based on your meal preferences and past orders."
        actions={
          <Btn v="outline" onClick={() => navigate("/community/vendor-market")}>
            Browse all kitchens
          </Btn>
        }
      />
      {!user ? (
        <Empty
          icon="spark"
          title="Sign in to see your matches"
          desc="Taste Match learns from your orders and preferences."
          action={
            <Btn v="primary" onClick={() => navigate("/auth/sign-in")}>
              Sign in
            </Btn>
          }
        />
      ) : error ? (
        <Empty icon="alert" title="Couldn't load matches" desc={error} />
      ) : loading ? (
        <Empty icon="spark" title="Finding your matches…" />
      ) : matches.length === 0 ? (
        <Empty
          icon="spark"
          title="No matches yet"
          desc="Place a few orders and we'll start suggesting kitchens that fit your taste."
          action={
            <Btn v="primary" onClick={() => navigate("/community/vendor-market")}>
              Explore kitchens
            </Btn>
          }
        />
      ) : (
        <div className="grid g3 m-one sectiongap">
          {matches.map((m) => (
            <div className="panel stack" key={m.vendorId}>
              <div className="row between">
                <Avatar name={m.kitchenName} />
                <div className="matchscore">{Math.round(m.matchScore)}%</div>
              </div>
              <h3>{m.kitchenName}</h3>
              <p>{m.specialties.join(" · ") || "Home kitchen"}</p>
              <p className="tiny">
                {[m.city, m.state].filter(Boolean).join(", ")}
                {m.rating ? ` · ★ ${m.rating}` : ""}
              </p>
              <Pill label={m.matchScore >= 80 ? "Great match" : "Good match"} color="green" />
              <Btn v="outline" full onClick={() => navigate(`/community/vendors/${m.vendorId}`)}>
                View kitchen
              </Btn>
            </div>
          ))}
        </div>
      )}
    </PublicShell>
  );
}
