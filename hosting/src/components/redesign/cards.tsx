import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Btn, Food, Ic, Pill, Status, useFmt } from "@/components/redesign/ui";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { saveDish, unsaveDish, saveVendor, unsaveVendor } from "@/services/favoritesApi";

/* deterministic fallback image from an id string */
export function imgFor(id: string | number) {
  const s = String(id);
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h) % 6;
}

export function Categories({
  options,
  active,
  onChange,
}: {
  options: string[];
  active: string;
  onChange: (c: string) => void;
}) {
  return (
    <div className="market-cats">
      {options.map((c) => (
        <button key={c} type="button" className={`cat ${active === c ? "active" : ""}`} onClick={() => onChange(c)}>
          {c}
        </button>
      ))}
    </div>
  );
}

export interface DishLike {
  id: string;
  name: string;
  chef: string;
  vendorId?: string;
  price: number;
  cat: string;
  img?: number;
  imageUrl?: string | null;
  desc?: string;
  rating?: number;
  loc: string;
  available?: boolean;
}

export function DishCard({ dish, saved, onSavedChange }: { dish: DishLike; saved?: boolean; onSavedChange?: (id: string, saved: boolean) => void }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user } = useAuth();
  const fmt = useFmt();
  const [fav, setFav] = useState(() => saved ?? localStorage.getItem(`fav_${dish.id}`) === "1");
  useEffect(() => {
    if (saved !== undefined) setFav(saved);
  }, [saved]);

  const toggleFav = async () => {
    const next = !fav;
    setFav(next);
    if (user) {
      try {
        await (next ? saveDish(dish.id) : unsaveDish(dish.id));
        onSavedChange?.(dish.id, next);
      } catch {
        setFav(!next);
        return showToast("Could not update favourites");
      }
    } else {
      localStorage.setItem(`fav_${dish.id}`, next ? "1" : "0");
    }
    showToast(next ? "Saved to favourites" : "Removed from favourites");
  };

  return (
    <article className="foodcard">
      <div className={`food f${dish.img ?? imgFor(dish.id)}`} style={dish.imageUrl ? { backgroundImage: `url(${dish.imageUrl})` } : undefined} role="img" aria-label={dish.name}>
        <button className="fav" aria-label={`Save ${dish.name}`} onClick={toggleFav}>
          <Ic n="heart" />
          {fav ? (
            <span className="liked-mark" style={{ position: "absolute", color: "var(--orange)" }}>
              ♥
            </span>
          ) : null}
        </button>
      </div>
      <div className="info">
        <div>
          <button
            className="textlink"
            style={{ color: "var(--ink)", fontSize: 16 }}
            onClick={() => navigate(`/community/dishes/${dish.id}`)}
          >
            {dish.name}
          </button>
          <p className="tiny">{dish.chef}</p>
        </div>
        <div className="row between tiny">
          <span className="row gap8">
            <Ic n="pin" c="s" />
            {dish.loc}
          </span>
          {dish.rating ? <span style={{ color: "#9a6c1e" }}>★ {dish.rating}</span> : null}
        </div>
        <div className="row between cardfoot">
          <span className="price">{fmt(dish.price)}</span>
          <Btn v="outline" sm onClick={() => navigate(`/community/dishes/${dish.id}`)}>
            View dish
          </Btn>
        </div>
      </div>
    </article>
  );
}

export interface ChefLike {
  id: string;
  profileId?: string;
  name: string;
  loc: string;
  img?: number;
  imageUrl?: string | null;
  rating?: number;
  special: string;
  verified?: boolean;
  items: { id: string; name: string; price: number; imageUrl?: string | null }[];
}

export function ChefCard({ chef, saved, onSavedChange }: { chef: ChefLike; saved?: boolean; onSavedChange?: (id: string, saved: boolean) => void }) {
  const navigate = useNavigate();
  const { showToast } = useToast();
  const { user } = useAuth();
  const fmt = useFmt();
  const [fav, setFav] = useState(saved ?? false);
  useEffect(() => {
    if (saved !== undefined) setFav(saved);
  }, [saved]);

  const toggleFav = async () => {
    const next = !fav;
    setFav(next);
    if (user) {
      try {
        await (next ? saveVendor(chef.profileId ?? chef.id) : unsaveVendor(chef.profileId ?? chef.id));
        onSavedChange?.(chef.profileId ?? chef.id, next);
      } catch {
        setFav(!next);
        return showToast("Could not update favourites");
      }
    } else {
      return showToast("Sign in to save kitchens");
    }
    showToast(next ? "Kitchen saved" : "Kitchen removed");
  };

  return (
    <article className="panel vendorcard">
      <Food img={chef.img ?? imgFor(chef.id)} url={chef.imageUrl} />
      <div className="row between">
        <div className="avatar vendor-avatar">{chef.name.split(" ").map((x) => x[0]).slice(0, 2).join("")}</div>
        <span className="row gap8">
          {chef.verified ? <Pill label="Verified kitchen" color="green" /> : null}
          <button className="fav" aria-label={`Save ${chef.name}`} onClick={toggleFav} style={{ position: "static" }}>
            <Ic n="heart" />
            {fav ? (
              <span className="liked-mark" style={{ position: "absolute", color: "var(--orange)" }}>
                ♥
              </span>
            ) : null}
          </button>
        </span>
      </div>
      <h3 style={{ marginTop: 10 }}>{chef.name}</h3>
      <div className="row between tiny">
        <span>{chef.loc}</span>
        {chef.rating ? <strong style={{ color: "#9a6c1e" }}>★ {chef.rating}</strong> : null}
      </div>
      <p className="tiny" style={{ marginTop: 8 }}>
        {chef.special}
      </p>
      <div className="sep" />
      {chef.items.map((item, j) => (
        <div className="menuitem" key={item.id ?? j}>
          <Food img={imgFor(item.id ?? j)} url={item.imageUrl} className="thumb" />
          <div className="grow">
            <strong>{item.name}</strong>
            <small style={{ display: "block" }}>{fmt(item.price)}</small>
          </div>
          <button
            className="textlink"
            aria-label="View dish"
            onClick={() => navigate(item.id ? `/community/dishes/${item.id}` : `/community/vendors/${chef.id}`)}
          >
            <Ic n="chevron" />
          </button>
        </div>
      ))}
      <div style={{ marginTop: 12 }}>
        <Btn v="outline" full sm onClick={() => navigate(`/community/vendors/${chef.id}`)}>
          View kitchen
        </Btn>
      </div>
    </article>
  );
}

export interface RequestLike {
  id: string;
  name: string;
  cat: string;
  loc: string;
  date: string;
  qty: string;
  min: number;
  max: number;
  note?: string | null;
  state: string;
  owner: string;
  bidCount: number;
}

export function RequestCard({
  r,
  cta,
  onCta,
}: {
  r: RequestLike;
  cta: "vendor" | "owner" | "view";
  onCta: () => void;
}) {
  const fmt = useFmt();
  return (
    <article className="panel requestcard">
      <div className="row between">
        <div className="row wrap">
          <Pill label={r.cat} />
          <Status s={r.state} />
        </div>
        <small>#{r.id.slice(0, 8)}</small>
      </div>
      <h3>{r.name}</h3>
      <div className="requestmeta">
        <span>
          <Ic n="pin" c="s" />
          {r.loc}
        </span>
        <span>
          <Ic n="clock" c="s" />
          {r.date}
        </span>
        <span>
          <Ic n="people" c="s" />
          {r.qty}
        </span>
      </div>
      {r.note ? <p>{r.note}</p> : null}
      <div className="budget row between">
        <div>
          <small>Budget range</small>
          <div className="price">
            {fmt(r.min)} – {fmt(r.max)}
          </div>
        </div>
        <span className="tiny">
          {r.bidCount} proposal{r.bidCount === 1 ? "" : "s"}
        </span>
      </div>
      <div className="actions row between">
        <small>Requested by {r.owner}</small>
        {cta === "vendor" ? (
          <Btn v="primary" sm icon="arrow" onClick={onCta}>
            Submit proposal
          </Btn>
        ) : cta === "owner" ? (
          <Btn v="primary" sm icon="arrow" onClick={onCta}>
            Compare bids
          </Btn>
        ) : (
          <Btn v="outline" sm icon="chevron" onClick={onCta}>
            View request
          </Btn>
        )}
      </div>
    </article>
  );
}
