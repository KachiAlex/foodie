import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, Crumb, Empty, Food, Ic, Panel, Pill, SectionHead, TextLink } from "@/components/redesign/ui";
import { DishCard, imgFor, type DishLike } from "@/components/redesign/cards";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { fetchCommunityVendors, type CommunityVendor } from "@/services/vendorApi";
import { fetchFavorites, saveVendor, unsaveVendor } from "@/services/favoritesApi";
import { usePageMeta } from "@/hooks/usePageMeta";
import { getVendorReviews, type Review } from "@/services/reviewApi";

export function VendorProfile() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { showToast } = useToast();
  const [vendors, setVendors] = useState<CommunityVendor[]>([]);
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [loading, setLoading] = useState(true);
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);

  const vendor = useMemo(
    () => vendors.find((v) => v.userId === id || v.id === id) ?? null,
    [vendors, id]
  );

  usePageMeta(
    vendor ? vendor.kitchenName : "Chef Profile",
    vendor ? `${vendor.kitchenName} - verified home chef on ChopVela serving authentic home-cooked meals.` : undefined
  );

  useEffect(() => {
    fetchCommunityVendors()
      .then(setVendors)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!vendor?.id) return;
    getVendorReviews(vendor.id)
      .then(setReviews)
      .catch(() => setReviews([]));
    if (user) {
      fetchFavorites()
        .then((f) => setSaved(f.vendors.some((v) => v.id === vendor.id)))
        .catch(() => {});
    }
  }, [vendor?.id, user]);

  const dishes: DishLike[] = useMemo(
    () =>
      (vendor?.menuItems ?? [])
        .filter((m) => m.isAvailable)
        .map((m) => ({
          id: m.id,
          name: m.name,
          chef: vendor!.kitchenName,
          vendorId: vendor!.userId,
          price: m.price,
          cat: m.category || "Other",
          img: imgFor(m.id),
          imageUrl: m.imageUrl,
          rating: vendor!.rating || undefined,
          loc: [vendor!.city, vendor!.state].filter(Boolean).join(", ") || "Lagos",
        })),
    [vendor]
  );

  if (loading) {
    return (
      <PublicShell>
        <Empty icon="search" title="Loading kitchen…" />
      </PublicShell>
    );
  }

  if (!vendor) {
    return (
      <PublicShell>
        <Empty
          icon="search"
          title="Kitchen not found"
          desc="This kitchen may no longer be listed."
          action={
            <Btn v="primary" onClick={() => navigate("/community/vendor-market")}>
              Explore kitchens
            </Btn>
          }
        />
      </PublicShell>
    );
  }

  const loc = [vendor.city, vendor.state].filter(Boolean).join(", ") || "Lagos";

  return (
    <PublicShell>
      <Crumb>
        <TextLink to="/community/vendor-market">Explore food</TextLink>
        <Ic n="chevron" c="s" />
        {vendor.kitchenName}
      </Crumb>
      <Food img={imgFor(vendor.id)} className="bannerphoto" />
      <div className="profhead">
        <div className="avatar">{vendor.kitchenName.split(" ").map((x) => x[0]).slice(0, 2).join("")}</div>
        <div className="grow">
          <h1>{vendor.kitchenName}</h1>
          <div className="row wrap tiny">
            {vendor.rating ? <span>★ {vendor.rating}</span> : null}
            {vendor.verified ? <Pill label="Verified kitchen" color="green" /> : null}
            <span>{loc}</span>
          </div>
        </div>
        <span className="row gap8">
          <Btn
            v="outline"
            sm
            icon="heart"
            onClick={async () => {
              if (!user) return showToast("Sign in to save kitchens");
              const next = !saved;
              setSaved(next);
              try {
                await (next ? saveVendor(vendor.id) : unsaveVendor(vendor.id));
                showToast(next ? "Kitchen saved to favourites" : "Kitchen removed from favourites");
              } catch {
                setSaved(!next);
                showToast("Could not update favourites");
              }
            }}
          >
            {saved ? "Saved" : "Save kitchen"}
          </Btn>
          <Btn
            v="outline"
            sm
            onClick={() => {
              navigator.clipboard
                ?.writeText(window.location.href)
                .then(() => showToast("Profile link copied"))
                .catch(() => showToast("Use your browser address bar to share this profile"));
            }}
          >
            Copy profile link
          </Btn>
        </span>
      </div>
      <div className="split sectiongap">
        <div>
          <SectionHead title="Menu" desc="Available dishes and custom offers" />
          {dishes.length ? (
            <div className="grid g2">
              {dishes.map((d) => (
                <DishCard key={d.id} dish={d} />
              ))}
            </div>
          ) : (
            <Empty icon="fork" title="No dishes listed" desc="This kitchen hasn't published menu items yet." />
          )}
        </div>
        <div className="stack">
          <Panel>
            <h3>About this kitchen</h3>
            <p style={{ margin: "13px 0" }}>
              {vendor.specialties.join(" · ") || "A home kitchen on ChopVela."}
            </p>
            <div className="row">
              <Ic n="pin" />
              {loc}
            </div>
            <div className="sep" />
            {vendor.isOnline ? <Pill label="Accepting orders" color="green" /> : <Pill label="Paused" color="amber" />}
          </Panel>
          <Panel>
            <h3>Customer reviews</h3>
            <div className="sep" />
            {reviews === null ? (
              <p>Loading reviews…</p>
            ) : reviews.length === 0 ? (
              <p>No reviews yet for this kitchen.</p>
            ) : (
              reviews.map((r) => (
                <div className="listrow" key={r.id}>
                  <div className="grow">
                    <strong>
                      {r.buyer?.name ?? "Customer"} · <span style={{ color: "#9a6c1e" }}>★ {r.rating}</span>
                    </strong>
                    {r.comment ? <p className="tiny">{r.comment}</p> : null}
                    <small>{new Date(r.createdAt).toLocaleDateString()}</small>
                  </div>
                </div>
              ))
            )}
          </Panel>
        </div>
      </div>
    </PublicShell>
  );
}
