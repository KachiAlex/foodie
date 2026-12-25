import { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, Crumb, Empty, Food, Ic, Notice, Pill, SectionHead, TextLink, useFmt } from "@/components/redesign/ui";
import { DishCard, imgFor, type DishLike } from "@/components/redesign/cards";
import { RequestDishModal } from "@/components/redesign/modals";
import { fetchCommunityVendors, type CommunityVendor } from "@/services/vendorApi";
import { usePageMeta } from "@/hooks/usePageMeta";

export function DishDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const fmt = useFmt();
  const [vendors, setVendors] = useState<CommunityVendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOffer, setShowOffer] = useState(false);

  useEffect(() => {
    fetchCommunityVendors()
      .then(setVendors)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const found = useMemo(() => {
    for (const v of vendors) {
      const item = v.menuItems.find((m) => m.id === id);
      if (item) return { vendor: v, item };
    }
    return null;
  }, [vendors, id]);

  usePageMeta(
    found ? `${found.item.name} by ${found.vendor.kitchenName}` : "Dish",
    found?.item.description ?? undefined
  );

  const others = useMemo(() => {
    const out: DishLike[] = [];
    vendors.forEach((v) =>
      v.menuItems.forEach((m) => {
        if (m.id === id || !m.isAvailable) return;
        out.push({
          id: m.id,
          name: m.name,
          chef: v.kitchenName,
          vendorId: v.userId,
          price: m.price,
          cat: m.category || "Other",
          img: imgFor(m.id),
          imageUrl: m.imageUrl,
          rating: v.rating || undefined,
          loc: [v.city, v.state].filter(Boolean).join(", ") || "Lagos",
        });
      })
    );
    return out.slice(0, 3);
  }, [vendors, id]);

  if (loading) {
    return (
      <PublicShell>
        <Empty icon="search" title="Loading dish…" />
      </PublicShell>
    );
  }

  if (!found) {
    return (
      <PublicShell>
        <Empty
          icon="search"
          title="Dish not found"
          desc="This dish may have been removed or is no longer available."
          action={
            <Btn v="primary" onClick={() => navigate("/community/vendor-market")}>
              Explore food
            </Btn>
          }
        />
      </PublicShell>
    );
  }

  const { vendor, item } = found;
  const loc = [vendor.city, vendor.state].filter(Boolean).join(", ") || "Lagos";

  return (
    <PublicShell>
      <Crumb>
        <TextLink to="/community/vendor-market">Explore food</TextLink>
        <Ic n="chevron" c="s" />
        {item.name}
      </Crumb>
      <div className="detailgrid">
        <Food img={imgFor(item.id)} url={item.imageUrl} />
        <div className="stack">
          <Pill label={item.category || "Dish"} />
          <h1>{item.name}</h1>
          <div className="row wrap">
            <strong>{vendor.kitchenName}</strong>
            {vendor.verified ? <Pill label="Verified kitchen" color="green" /> : null}
            {vendor.rating ? <span>★ {vendor.rating}</span> : null}
          </div>
          <p>{item.description || "A home-cooked favourite from this kitchen."}</p>
          <div className="row between">
            <div>
              <small>Starting price per serving</small>
              <div className="price" style={{ fontSize: 34 }}>
                {fmt(item.price)}
              </div>
            </div>
            <span className="chiplabel">
              <Ic n="pin" c="s" />
              {loc}
            </span>
          </div>
          {!item.isAvailable ? <Notice amber icon="clock" title="Currently unavailable" desc="This kitchen is not taking orders for this dish right now." /> : null}
          <Notice
            icon="requests"
            title="Request a custom meal"
            desc="Choose your quantities, delivery time and proposed price. Your chef will respond to your offer."
          />
          <Btn v="primary" full icon="arrow" disabled={!item.isAvailable} onClick={() => setShowOffer(true)}>
            Request this dish
          </Btn>
          <Btn v="outline" full onClick={() => navigate(`/community/vendors/${vendor.userId}`)}>
            View kitchen profile
          </Btn>
        </div>
      </div>
      <div className="sectiongap-lg">
        <SectionHead title="You may also like" />
        <div className="grid g3">
          {others.map((d) => (
            <DishCard key={d.id} dish={d} />
          ))}
        </div>
      </div>
      {showOffer ? (
        <RequestDishModal
          itemId={item.id}
          vendorId={vendor.userId}
          dishName={item.name}
          chefName={vendor.kitchenName}
          price={item.price}
          imageUrl={item.imageUrl}
          img={imgFor(item.id)}
          onClose={() => setShowOffer(false)}
        />
      ) : null}
    </PublicShell>
  );
}
