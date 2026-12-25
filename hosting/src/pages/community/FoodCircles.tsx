import { usePageMeta } from "../../hooks/usePageMeta";
import { useCallback, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { PublicShell } from "@/components/redesign/shells";
import {
  Avatar,
  Btn,
  Crumb,
  Empty,
  Fee,
  Field,
  Food,
  IconBox,
  Ic,
  Modal,
  Notice,
  PageHead,
  Panel,
  Pill,
  SelectField,
  TextLink,
  Track,
  useFmt,
} from "@/components/redesign/ui";
import { imgFor } from "@/components/redesign/cards";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import {
  createCircle,
  createGroupOrder,
  getCircle,
  joinCircle,
  joinGroupOrder,
  leaveCircle,
  listCircles,
  type FoodCircle,
  type GroupOrder,
} from "@/services/foodCircleApi";
import { fetchCommunityVendors, type CommunityVendor } from "@/services/vendorApi";

export function FoodCircles() {
  usePageMeta("Food Circles", "Join group food orders with your community on ChopVela and save together.");
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { showToast } = useToast();
  const fmt = useFmt();

  const [circles, setCircles] = useState<FoodCircle[]>([]);
  const [circle, setCircle] = useState<FoodCircle | null>(null);
  const [vendors, setVendors] = useState<CommunityVendor[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [showGroup, setShowGroup] = useState(false);
  const [joinOrder, setJoinOrder] = useState<GroupOrder | null>(null);
  const [servings, setServings] = useState(1);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      if (id) {
        setCircle(await getCircle(id));
      } else {
        setCircles(await listCircles());
      }
    } catch {
      showToast("Could not load circles");
    } finally {
      setLoading(false);
    }
  }, [id, showToast]);

  useEffect(() => {
    load();
    fetchCommunityVendors().then(setVendors).catch(() => {});
  }, [load]);

  const toggleMembership = async (c: FoodCircle) => {
    if (!user) return navigate("/auth/sign-in");
    try {
      if (c.isMember) {
        await leaveCircle(c.id);
        showToast("You left this circle");
      } else {
        await joinCircle(c.id);
        showToast("You joined this circle");
      }
      load();
    } catch {
      showToast("Could not update membership");
    }
  };

  /* ── Circle detail ── */
  if (id) {
    const activeOrders = (circle?.groupOrders ?? []).filter((g) => g.status !== "completed" && g.status !== "cancelled");
    const order = activeOrders[0];
    return (
      <PublicShell>
        <Crumb>
          <TextLink to="/community/circles">Food Circles</TextLink>
          <Ic n="chevron" c="s" />
          {circle?.name ?? "Circle"}
        </Crumb>
        {loading || !circle ? (
          <Empty icon="people" title="Loading circle…" />
        ) : (
          <>
            <PageHead
              title={circle.name}
              desc={`${circle.neighborhood}, ${circle.city} · ${circle._count?.members ?? 0} members`}
              actions={
                <Btn v="primary" icon="plus" onClick={() => (user ? setShowGroup(true) : navigate("/auth/sign-in"))}>
                  Start group order
                </Btn>
              }
            />
            <div className="split">
              <Panel className="stack">
                <div className="row between">
                  <h2>Active group order</h2>
                  {order ? (
                    <Pill
                      label={order.filledServings >= order.targetServings ? "Fully booked" : "Open"}
                      color="green"
                    />
                  ) : null}
                </div>
                {order ? (
                  <>
                    <Food img={imgFor(order.id)} className="bannerphoto" />
                    <h3>{order.foodName}</h3>
                    <p>
                      By {order.vendor?.kitchenName} · {order.deliveryWindow} · {order.deliveryAddress}
                    </p>
                    <div className="row between">
                      <strong>{fmt(Number(order.pricePerServing) + Number(order.deliveryFeePerServing || 0))} / serving</strong>
                      <span>
                        {order.filledServings}/{order.targetServings} servings filled
                      </span>
                    </div>
                    <Track pct={(order.filledServings / Math.max(1, order.targetServings)) * 100} />
                    <Btn
                      v="primary"
                      icon="people"
                      disabled={order.filledServings >= order.targetServings}
                      onClick={() => (user ? setJoinOrder(order) : navigate("/auth/sign-in"))}
                    >
                      {order.filledServings >= order.targetServings ? "Fully booked" : "Join group order"}
                    </Btn>
                  </>
                ) : (
                  <Empty icon="orders" title="No active group orders" desc="Create an order to get started." />
                )}
              </Panel>
              <Panel>
                <h3>Circle members</h3>
                <div className="sep" />
                {(circle.members ?? []).length === 0 ? (
                  <p>Member list unavailable.</p>
                ) : (
                  (circle.members ?? []).map((m) => (
                    <div className="listrow" key={m.id}>
                      <Avatar name={m.user.name} sm />
                      <div className="grow">{m.user.name}</div>
                      {m.role === "admin" ? <Pill label="Admin" /> : null}
                    </div>
                  ))
                )}
              </Panel>
            </div>
          </>
        )}

        {showGroup ? (
          <StartGroupOrderModal
            circleId={id}
            vendors={vendors}
            onClose={() => setShowGroup(false)}
            onCreated={() => {
              setShowGroup(false);
              load();
            }}
          />
        ) : null}

        {joinOrder ? (
          <Modal
            open
            onClose={() => setJoinOrder(null)}
            title="Join group order"
            footer={
              <Btn
                v="primary"
                onClick={async () => {
                  const remaining = joinOrder.targetServings - joinOrder.filledServings;
                  if (servings < 1 || servings > remaining) {
                    showToast("Choose an available number of servings");
                    return;
                  }
                  try {
                    await joinGroupOrder(joinOrder.id, servings);
                    showToast("Servings reserved — payment will be coordinated by your circle.");
                    setJoinOrder(null);
                    load();
                  } catch {
                    showToast("Could not join this group order");
                  }
                }}
              >
                Confirm servings
              </Btn>
            }
          >
            <Field
              label="Number of servings"
              type="number"
              min={1}
              max={Math.max(1, joinOrder.targetServings - joinOrder.filledServings)}
              value={servings}
              onChange={(e) => setServings(Number(e.target.value))}
            />
            <Fee
              label="Estimated total"
              value={fmt(servings * (Number(joinOrder.pricePerServing) + Number(joinOrder.deliveryFeePerServing || 0)))}
              total
            />
          </Modal>
        ) : null}
      </PublicShell>
    );
  }

  /* ── Circle list ── */
  return (
    <PublicShell>
      <PageHead
        title="Food Circles"
        desc="Save on delivery by organising group orders with your neighbourhood."
        actions={
          <Btn v="primary" icon="plus" onClick={() => (user ? setShowCreate(true) : navigate("/auth/sign-in"))}>
            Create circle
          </Btn>
        }
      />
      {loading ? (
        <Empty icon="people" title="Loading circles…" />
      ) : circles.length === 0 ? (
        <Empty icon="people" title="No circles yet" desc="Create the first food circle in your neighbourhood." />
      ) : (
        <div className="grid g3 m-one">
          {circles.map((c) => (
            <div className="panel stack" key={c.id}>
              <IconBox icon="people" />
              <h3>{c.name}</h3>
              <p>
                {c.neighborhood}, {c.city}
              </p>
              <div className="row between">
                <span>{c._count?.members ?? 0} members</span>
                <Pill label={`${c._count?.groupOrders ?? 0} active order${(c._count?.groupOrders ?? 0) === 1 ? "" : "s"}`} color="green" />
              </div>
              <div className="row">
                <Btn v="outline" onClick={() => navigate(`/community/circles/${c.id}`)}>
                  Open circle
                </Btn>
                <Btn v={c.isMember ? "ghost" : "primary"} onClick={() => toggleMembership(c)}>
                  {c.isMember ? "Leave" : "Join"}
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate ? (
        <CreateCircleModal
          onClose={() => setShowCreate(false)}
          onCreated={() => {
            setShowCreate(false);
            load();
          }}
        />
      ) : null}
    </PublicShell>
  );
}

function CreateCircleModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { showToast } = useToast();
  const [form, setForm] = useState({ name: "", neighborhood: "", city: "Lagos", state: "Lagos" });
  const [submitting, setSubmitting] = useState(false);
  return (
    <Modal
      open
      onClose={onClose}
      title="Create a Food Circle"
      footer={
        <Btn
          v="primary"
          disabled={submitting}
          onClick={async () => {
            if (!form.name.trim() || !form.neighborhood.trim()) {
              showToast("Enter circle name and neighbourhood");
              return;
            }
            setSubmitting(true);
            try {
              await createCircle(form);
              showToast("Circle created");
              onCreated();
            } catch {
              showToast("Could not create circle");
            } finally {
              setSubmitting(false);
            }
          }}
        >
          Create circle
        </Btn>
      }
    >
      <Field label="Circle name" placeholder="e.g. Opebi Food Club" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
      <Field label="Neighbourhood" placeholder="Your neighbourhood" value={form.neighborhood} onChange={(e) => setForm({ ...form, neighborhood: e.target.value })} />
      <Field label="City" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
      <Field label="State" value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} />
    </Modal>
  );
}

function StartGroupOrderModal({
  circleId,
  vendors,
  onClose,
  onCreated,
}: {
  circleId: string;
  vendors: CommunityVendor[];
  onClose: () => void;
  onCreated: () => void;
}) {
  const { showToast } = useToast();
  const fmt = useFmt();
  const [vendorId, setVendorId] = useState(vendors[0]?.id ?? "");
  const [meal, setMeal] = useState("");
  const [target, setTarget] = useState(20);
  const [price, setPrice] = useState(4200);
  const [delivery, setDelivery] = useState(2500);
  const [window_, setWindow] = useState("");
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const vendor = vendors.find((v) => v.id === vendorId) ?? vendors[0];

  return (
    <Modal
      open
      onClose={onClose}
      title="Start a group order"
      footer={
        <Btn
          v="primary"
          disabled={submitting}
          onClick={async () => {
            if (!meal.trim() || target <= 0 || price <= 0 || !window_.trim() || !address.trim() || !vendor) {
              showToast("Complete meal, servings, price and delivery details");
              return;
            }
            setSubmitting(true);
            try {
              await createGroupOrder(circleId, {
                vendorId: vendor.id,
                foodName: meal.trim(),
                cuisine: vendor.specialties[0] ?? "Other",
                targetServings: target,
                pricePerServing: price,
                totalDeliveryFee: delivery,
                deliveryWindow: window_.trim(),
                deliveryAddress: address.trim(),
              });
              showToast("Group order created");
              onCreated();
            } catch {
              showToast("Could not create group order");
            } finally {
              setSubmitting(false);
            }
          }}
        >
          Create group order
        </Btn>
      }
    >
      <SelectField
        label="Kitchen"
        options={vendors.map((v) => ({ value: v.id, label: v.kitchenName }))}
        value={vendorId}
        onChange={(e) => setVendorId(e.target.value)}
      />
      <Field label="Meal name" placeholder="e.g. Sunday jollof" value={meal} onChange={(e) => setMeal(e.target.value)} />
      <div className="grid g2">
        <Field label="Target servings" type="number" min={1} value={target} onChange={(e) => setTarget(Number(e.target.value))} />
        <Field label="Price per serving" type="number" min={1} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
      </div>
      <Field label="Delivery fee" type="number" min={0} value={delivery} onChange={(e) => setDelivery(Number(e.target.value))} />
      <Field label="Delivery window" placeholder="e.g. 23 Dec, 12–2 PM" value={window_} onChange={(e) => setWindow(e.target.value)} />
      <Field label="Delivery address" placeholder="Circle delivery address" value={address} onChange={(e) => setAddress(e.target.value)} />
      <Notice icon="people" title="Shared delivery" desc={`The delivery fee is split across servings — each member pays ${fmt(Math.ceil(delivery / Math.max(1, target)))} on top of the meal price.`} />
    </Modal>
  );
}
