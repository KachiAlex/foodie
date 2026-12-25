import { usePageMeta } from "../../hooks/usePageMeta";
import { useNavigate } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import { Btn, IconBox, PageHead } from "@/components/redesign/ui";
import type { IconName } from "@/components/redesign/ui";

const MODULES: { icon: IconName; title: string; desc: string; to: string }[] = [
  { icon: "market", title: "Explore kitchens", desc: "Browse menus and request food from local home chefs.", to: "/community/vendor-market" },
  { icon: "requests", title: "Post a meal request", desc: "Tell chefs what you need and compare their proposals.", to: "/community/buyer-market" },
  { icon: "spark", title: "Taste Match", desc: "Find kitchens that suit your food preferences.", to: "/community/taste-match" },
  { icon: "people", title: "Food Circles", desc: "Join your neighbours to share group orders and delivery costs.", to: "/community/circles" },
];

export function FoodCommunity() {
  usePageMeta("Food Community", "Connect with chefs and food lovers in your neighborhood on ChopVela.");
  const navigate = useNavigate();
  return (
    <PublicShell>
      <PageHead title="Food, made local" desc="Discover new kitchens, share meal requests and order together with your neighbourhood." />
      <div className="grid g2 m-one">
        {MODULES.map((m) => (
          <article className="panel stack" key={m.to}>
            <IconBox icon={m.icon} large />
            <h2>{m.title}</h2>
            <p>{m.desc}</p>
            <div>
              <Btn v="outline" icon="arrow" onClick={() => navigate(m.to)}>
                Explore
              </Btn>
            </div>
          </article>
        ))}
      </div>
    </PublicShell>
  );
}
