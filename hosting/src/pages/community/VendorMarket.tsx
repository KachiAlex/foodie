import { usePageMeta } from "../../hooks/usePageMeta";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import {
  Btn,
  Empty,
  Notice,
  PageHead,
  Panel,
  SearchBox,
  SectionHead,
} from "@/components/redesign/ui";
import { ChefCard, DishCard, imgFor, type ChefLike, type DishLike } from "@/components/redesign/cards";
import { NewRequestModal } from "@/components/redesign/modals";
import { fetchCommunityVendors, type CommunityVendor } from "@/services/vendorApi";
import { fetchFavorites } from "@/services/favoritesApi";
import { useAuth } from "@/context/AuthContext";

function toDish(v: CommunityVendor, itemIdx: number): DishLike | null {
  const m = v.menuItems[itemIdx];
  if (!m) return null;
  return {
    id: m.id,
    name: m.name,
    chef: v.kitchenName,
    vendorId: v.userId,
    price: m.price,
    cat: m.category || "Other",
    img: imgFor(m.id),
    imageUrl: m.imageUrl,
    desc: [m.description, v.specialties.join(" ")].filter(Boolean).join(" "),
    rating: v.rating || undefined,
    loc: [v.city, v.state].filter(Boolean).join(", ") || "Lagos",
    available: m.isAvailable,
  };
}

function toChef(v: CommunityVendor): ChefLike {
  return {
    id: v.userId,
    profileId: v.id,
    name: v.kitchenName,
    loc: [v.city, v.state].filter(Boolean).join(", ") || "Lagos",
    img: imgFor(v.id),
    rating: v.rating || undefined,
    special: v.specialties.join(" · ") || "Home kitchen",
    verified: v.verified,
    items: v.menuItems
      .filter((m) => m.isAvailable)
      .slice(0, 3)
      .map((m) => ({ id: m.id, name: m.name, price: m.price, imageUrl: m.imageUrl })),
  };
}

export function VendorMarket() {
  usePageMeta("Browse Local Chefs & Dishes", "Explore verified home chefs and signature dishes near you on ChopVela. Order authentic Nigerian home-cooked meals with escrow protection.");
  const [searchParams] = useSearchParams();
  const [vendors, setVendors] = useState<CommunityVendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [query, setQuery] = useState(searchParams.get("search") ?? "");
  const [category, setCategory] = useState("All");
  const [mobileFilters, setMobileFilters] = useState(false);
  const [showRequest, setShowRequest] = useState(false);
  const { user } = useAuth();
  const [savedVendors, setSavedVendors] = useState<Set<string>>(new Set());
  const [savedDishes, setSavedDishes] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;
    fetchFavorites()
      .then((f) => {
        setSavedVendors(new Set(f.vendors.map((v) => v.id)));
        setSavedDishes(new Set(f.dishes.map((d) => d.id)));
      })
      .catch(() => {});
  }, [user]);

  const markDish = (id: string, saved: boolean) =>
    setSavedDishes((prev) => {
      const s = new Set(prev);
      saved ? s.add(id) : s.delete(id);
      return s;
    });
  const markVendor = (id: string, saved: boolean) =>
    setSavedVendors((prev) => {
      const s = new Set(prev);
      saved ? s.add(id) : s.delete(id);
      return s;
    });

  const load = () => {
    setLoading(true);
    setError("");
    fetchCommunityVendors()
      .then(setVendors)
      .catch(() => setError("Could not load kitchens. Please try again."))
      .finally(() => setLoading(false));
  };

  useEffect(load, []);

  const dishes = useMemo(
    () =>
      vendors.flatMap((v) =>
        v.menuItems
          .map((_, i) => toDish(v, i))
          .filter((d): d is DishLike => Boolean(d) && d!.available !== false)
      ),
    [vendors]
  );

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(dishes.map((d) => d.cat)))],
    [dishes]
  );

  const match = (...s: (string | undefined | null)[]) =>
    s.filter(Boolean).join(" ").toLowerCase().includes(query.toLowerCase());

  const dishList = dishes.filter(
    (d) => match(d.name, d.chef, d.loc, d.cat, d.desc) && (category === "All" || d.cat === category)
  );
  const chefList = vendors.map(toChef).filter((c) => match(c.name, c.loc, c.special));

  const uniqueLocs = useMemo(
    () => Array.from(new Set(vendors.map((v) => v.city).filter(Boolean) as string[])),
    [vendors]
  );

  return (
    <PublicShell>
      <PageHead
        title="Explore food near you"
        desc="Find authentic dishes and trusted home kitchens across Lagos."
        actions={
          <Btn v="primary" icon="plus" onClick={() => setShowRequest(true)}>
            Post request
          </Btn>
        }
      />
      <div className="filters">
        <SearchBox value={query} onChange={setQuery} placeholder="Search dishes, kitchens or locations" />
        <select className="select" aria-label="Filter by category" value={category} onChange={(e) => setCategory(e.target.value)}>
          {categories.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <Btn
          v="outline"
          icon="filter"
          onClick={() => {
            setQuery("");
            setCategory("All");
          }}
        >
          Reset
        </Btn>
        <button
          className="btn outline mobile-filter-button"
          aria-expanded={mobileFilters}
          onClick={() => setMobileFilters((s) => !s)}
        >
          More filters
        </button>
      </div>
      <div className="marketlayout">
        <aside className={`filterrail ${mobileFilters ? "mobile-open" : ""}`}>
          <Panel>
            <h3>Categories</h3>
            {categories.map((c) => (
              <label className="check" key={c}>
                <input type="radio" name="category" checked={category === c} onChange={() => setCategory(c)} />
                {c}
              </label>
            ))}
            <div className="sep" />
            <h3>Location</h3>
            {uniqueLocs.length ? (
              uniqueLocs.map((loc) => (
                <div key={loc}>
                  <button className="textlink" onClick={() => setQuery(loc)}>
                    {loc}
                  </button>
                </div>
              ))
            ) : (
              <p className="tiny">No locations available</p>
            )}
          </Panel>
          <Notice icon="shield" title="Shop with confidence" desc="All kitchens shown here have completed identity verification." />
        </aside>
        <div>
          {error ? (
            <Empty
              icon="alert"
              title="Couldn't load the market"
              desc={error}
              action={
                <Btn v="primary" onClick={load}>
                  Retry
                </Btn>
              }
            />
          ) : (
            <>
              <SectionHead title="Dishes" desc={loading ? "Loading…" : `${dishList.length} results`} />
              {dishList.length ? (
                <div className="grid g3">
                  {dishList.map((d) => (
                    <DishCard key={d.id} dish={d} saved={savedDishes.has(d.id)} onSavedChange={markDish} />
                  ))}
                </div>
              ) : (
                <Empty icon="search" title="No matching dishes" desc="Try another search or category." />
              )}
              <div className="sectiongap-lg">
                <SectionHead title="Home kitchens" desc={`${chefList.length} matching kitchens`} />
                <div className="grid g3 m-one">
                  {chefList.map((c) => (
                    <ChefCard key={c.id} chef={c} saved={savedVendors.has(c.profileId ?? c.id)} onSavedChange={markVendor} />
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
      {showRequest ? <NewRequestModal onClose={() => setShowRequest(false)} /> : null}
    </PublicShell>
  );
}
