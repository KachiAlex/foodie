import { usePageMeta } from "../hooks/usePageMeta";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import {
  Btn,
  Food,
  IconBox,
  Ic,
  Reveal,
  RouteMotion,
  SectionHead,
  TextLink,
} from "@/components/redesign/ui";
import { DishCard, Categories, imgFor } from "@/components/redesign/cards";
import { fetchCommunityVendors, type CommunityVendor } from "@/services/vendorApi";
import { NewRequestModal } from "@/components/redesign/modals";

export interface LandingDish {
  id: string;
  name: string;
  chef: string;
  vendorId: string;
  price: number;
  cat: string;
  img: number;
  imageUrl?: string | null;
  featured?: boolean;
  rating: number;
  loc: string;
}

export function toLandingDish(v: CommunityVendor, itemIndex: number, img: number): LandingDish | null {
  const item = v.menuItems[itemIndex];
  if (!item) return null;
  return {
    id: item.id,
    name: item.name,
    chef: v.kitchenName,
    vendorId: v.userId,
    price: item.price,
    cat: item.category || "Other",
    img,
    imageUrl: item.imageUrl,
    featured: item.isFeatured,
    rating: v.rating,
    loc: [v.city, v.state].filter(Boolean).join(", ") || "Lagos",
  };
}

export function LandingPage() {
  usePageMeta();
  const navigate = useNavigate();
  const [vendors, setVendors] = useState<CommunityVendor[]>([]);
  const [category, setCategory] = useState("All");
  const [heroQuery, setHeroQuery] = useState("");
  const [showRequest, setShowRequest] = useState(false);

  useEffect(() => {
    fetchCommunityVendors().then(setVendors).catch(() => {});
  }, []);

  const dishes = useMemo(() => {
    const out: LandingDish[] = [];
    vendors.forEach((v) =>
      v.menuItems.forEach((m, mi) => {
        if (!m.isAvailable) return;
        const d = toLandingDish(v, mi, imgFor(m.id));
        if (d) out.push(d);
      })
    );
    out.sort(
      (a, b) =>
        Number(Boolean(b.featured)) - Number(Boolean(a.featured)) ||
        Number(Boolean(b.imageUrl)) - Number(Boolean(a.imageUrl))
    );
    return out.slice(0, 8);
  }, [vendors]);

  const categories = useMemo(
    () => ["All", ...Array.from(new Set(dishes.map((d) => d.cat)))],
    [dishes]
  );
  const filtered = category === "All" ? dishes : dishes.filter((d) => d.cat === category);

  const withImg = dishes.filter((d) => d.imageUrl);
  const heroDish = withImg[0] ?? dishes[0];
  const bandDish1 = withImg[1];
  const bandDish2 = withImg[2] ?? withImg[0];

  return (
    <PublicShell>
      <RouteMotion routeKey="home">
        <section className="hero">
          <div className="hero-copy">
            <div className="row gap8" style={{ fontWeight: 600, color: "var(--green)" }}>
              <Ic n="pin" c="s" /> Locally made in Lagos
            </div>
            <h1>
              Real food.
              <br />
              Made for <em>you.</em>
            </h1>
            <p>
              Discover talented home chefs near you, order something delicious, or tell them exactly what you're
              craving.
            </p>
            <form
              className="hero-search"
              onSubmit={(e) => {
                e.preventDefault();
                navigate(`/community/vendor-market${heroQuery.trim() ? `?search=${encodeURIComponent(heroQuery.trim())}` : ""}`);
              }}
            >
              <div className="searchbox">
                <Ic n="search" />
                <input
                  id="herosearch"
                  placeholder="What are you craving?"
                  aria-label="Search dishes"
                  value={heroQuery}
                  onChange={(e) => setHeroQuery(e.target.value)}
                />
              </div>
              <Btn v="primary" icon="arrow" type="submit">
                Find food
              </Btn>
            </form>
            <div className="hero-actions">
              <Btn v="outline" icon="plus" onClick={() => setShowRequest(true)}>
                Post a meal request
              </Btn>
              <Btn v="ghost" icon="arrow" onClick={() => navigate("/auth/sign-up?role=vendor")}>
                Become a chef
              </Btn>
            </div>
          </div>
          <div className="hero-media">
            <Food img={0} url={heroDish?.imageUrl} className="heroimg" label={heroDish?.name} />
            <div className="hero-caption">
              <div>
                <h3>{heroDish?.name ?? "Smoky party jollof & chicken"}</h3>
                <p className="tiny">{heroDish ? `${heroDish.chef} · ${heroDish.loc}` : "Home kitchens near you"}</p>
              </div>
              {heroDish ? (
                <Btn v="primary" sm icon="chevron" onClick={() => navigate(`/community/dishes/${heroDish.id}`)}>
                  View dish
                </Btn>
              ) : null}
            </div>
          </div>
        </section>

        <div className="trustbar">
          <div className="row">
            <Ic n="shield" />
            <div>
              <strong>Verified home chefs</strong>
              <br />
              <small>Identity and kitchen review</small>
            </div>
          </div>
          <div className="row">
            <Ic n="lock" />
            <div>
              <strong>Protected payments</strong>
              <br />
              <small>Funds held until fulfilment</small>
            </div>
          </div>
          <div className="row">
            <Ic n="fork" />
            <div>
              <strong>Made to your request</strong>
              <br />
              <small>Compare chef proposals</small>
            </div>
          </div>
        </div>

        <Reveal>
          <section className="public-section">
            <SectionHead
              title="Find your next favourite"
              desc="Explore meals from local kitchens."
              action={<TextLink to="/community/vendor-market">Explore all food →</TextLink>}
            />
            <Categories options={categories} active={category} onChange={setCategory} />
            <div className="grid g4">
              {filtered.map((d) => (
                <DishCard key={d.id} dish={d} />
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="featureband">
            <Food img={5} url={bandDish1?.imageUrl} label={bandDish1?.name} />
            <div className="copy">
              <h2>Craving something specific?</h2>
              <p>
                Post your meal request, set your budget and receive proposals from home chefs. Choose the one that
                works for you.
              </p>
              <Btn v="primary" icon="plus" onClick={() => setShowRequest(true)}>
                Create a request
              </Btn>
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="public-section">
            <SectionHead title="How ChopVela works" desc="From craving to doorstep in three steps." />
            <div className="grid g3 m-one">
              {[
                ["requests", "Post a request", "Tell local chefs what you want, your budget and when you need it."],
                ["people", "Choose your chef", "Compare proposals, price and delivery arrangements."],
                ["lock", "Pay securely & enjoy", "Complete your checkout and track your meal."],
              ].map(([icon, t, d]) => (
                <div className="panel" key={t}>
                  <IconBox icon={icon as never} />
                  <h3 style={{ margin: "12px 0 6px" }}>{t}</h3>
                  <p>{d}</p>
                </div>
              ))}
            </div>
          </section>
        </Reveal>

        <Reveal>
          <section className="featureband">
            <div className="copy">
              <h2>Turn your cooking into a business.</h2>
              <p>Build your kitchen profile, receive requests and manage orders from one workspace.</p>
              <Btn v="primary" icon="arrow" onClick={() => navigate("/auth/sign-up?role=vendor")}>
                Start selling
              </Btn>
            </div>
            <Food img={4} url={bandDish2?.imageUrl} label={bandDish2?.name} />
          </section>
        </Reveal>
      </RouteMotion>
      {showRequest ? <NewRequestModal onClose={() => setShowRequest(false)} /> : null}
    </PublicShell>
  );
}
