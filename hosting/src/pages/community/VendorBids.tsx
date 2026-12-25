import { usePageMeta } from "../../hooks/usePageMeta";
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, Empty, PageHead, SearchBox, Status } from "@/components/redesign/ui";
import {
  BidEditorModal,
} from "@/components/redesign/modals";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { fetchMyBids, fetchMarketRequests, updateBid, type MarketRequest, type MyBid } from "@/services/marketApi";
import { useFmt } from "@/components/redesign/ui";

export function VendorBids() {
  usePageMeta("Buyer Requests");
  const { user } = useAuth();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const fmt = useFmt();
  const [bids, setBids] = useState<MyBid[]>([]);
  const [requests, setRequests] = useState<MarketRequest[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [editTarget, setEditTarget] = useState<{ request: MarketRequest; bid: MyBid } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [b, r] = await Promise.all([fetchMyBids("", "", 1, 50), fetchMarketRequests()]);
      setBids(b.data);
      setRequests(r);
    } catch {
      showToast("Could not load your proposals");
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    load();
  }, [load]);

  const match = (...s: (string | null | undefined)[]) =>
    s.filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase());

  const list = bids.filter((b) => match(b.request?.foodName, b.request?.id, b.id));

  if (!user || user.role !== "vendor") {
    return (
      <PublicShell>
        <Empty
          icon="shield"
          title="Vendor workspace required"
          desc="Sign in as a vendor to manage your proposals."
          action={
            <Btn v="primary" onClick={() => navigate("/auth/sign-in")}>
              Sign in
            </Btn>
          }
        />
      </PublicShell>
    );
  }

  return (
    <PublicShell>
      <PageHead
        title="My proposals"
        desc="Review your submitted bids and follow their progress."
        actions={
          <Btn v="primary" icon="search" onClick={() => navigate("/community/buyer-market")}>
            Find requests
          </Btn>
        }
      />
      <div className="filters">
        <SearchBox value={query} onChange={setQuery} placeholder="Search proposals" />
      </div>
      {loading ? (
        <Empty icon="file" title="Loading proposals…" />
      ) : list.length === 0 ? (
        <Empty
          icon="requests"
          title="No proposals yet"
          desc="Submit a proposal on a customer request."
          action={
            <Btn v="primary" onClick={() => navigate("/community/buyer-market")}>
              Find requests
            </Btn>
          }
        />
      ) : (
        <div className="grid g2 m-one">
          {list.map((bid) => {
            const request = requests.find((r) => r.id === bid.requestId);
            return (
              <div className="panel stack" key={bid.id}>
                <div className="row between">
                  <h3>{bid.request?.foodName ?? "Meal request"}</h3>
                  <Status s={bid.status} />
                </div>
                <p>{new Date(bid.createdAt).toLocaleDateString()}</p>
                <div className="price" style={{ fontSize: 26 }}>
                  {fmt(bid.bidAmount)}
                </div>
                <div className="row between tiny">
                  <span>Prep: {bid.prepTimeMinutes} min</span>
                  <span>Delivery: {bid.estimatedDeliveryTime || "—"}</span>
                </div>
                {bid.message ? <p>{bid.message}</p> : null}
                {request ? (
                  <div>
                    <Btn v="outline" icon="edit" onClick={() => setEditTarget({ request, bid })}>
                      Edit proposal
                    </Btn>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
      {editTarget ? (
        <BidEditorModal
          request={editTarget.request}
          existing={editTarget.bid as never}
          onClose={() => setEditTarget(null)}
          onSave={async (values) => {
            await updateBid(editTarget.bid.id, values);
            showToast("Proposal updated");
            load();
          }}
        />
      ) : null}
    </PublicShell>
  );
}
