import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import {
  GraduationCap,
  IndianRupee,
  CalendarDays,
  CheckCircle2,
  Clock,
  Eye,
  MessageCircle,
  Plus,
  Tag,
  User,
  X,
  Circle,
  BadgeCheck,
  Hourglass,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import Topbar from "../components/Topbar";
import { Loader, EmptyState, ErrorBanner, SearchInput, EntityCell } from "../components/Common";
// Same "lk-" classes as Job List / Near Stalls — no new stylesheet needed.
import "../Style/NearStalls.css";
import "../Style/Vendors.css";
// Responsive layout (desktop + mobile) for this page
import "../Style/StudentEntrepreneur.css";

/* ------------------------------------------------------------------ */
/* API  (GET all-works, GET the assignment of every work,              */
/*       POST change-work-status, freelancer-work update/delete)                                      */
/* ------------------------------------------------------------------ */

const API_BASE = "https://booking.mpdatahub.com/api";
const MEDIA_BASE = "https://booking.mpdatahub.com/public/";

const getJson = async (path, params) => {
  const url = new URL(`${API_BASE}${path}`);
  Object.entries(params || {}).forEach(([k, v]) => url.searchParams.set(k, v));
  const token = localStorage.getItem("lk_token");
  const res = await fetch(url, {
    headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || (data && data.status === false)) {
    const first = data?.errors ? Object.values(data.errors)?.[0]?.[0] : null;
    throw new Error(first || data?.message || `Request failed (${res.status})`);
  }
  return data;
};

const postJson = async (path, body) => {
  const token = localStorage.getItem("lk_token");
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || (data && data.status === false)) {
    const first = data?.errors ? Object.values(data.errors)?.[0]?.[0] : null;
    throw new Error(first || data?.message || `Request failed (${res.status})`);
  }
  return data;
};

// multipart POST (no Content-Type header: the browser adds the boundary itself)
const postForm = async (path, formData) => {
  const token = localStorage.getItem("lk_token");
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: formData,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || (data && data.status === false)) {
    const first = data?.errors ? Object.values(data.errors)?.[0]?.[0] : null;
    throw new Error(first || data?.message || `Request failed (${res.status})`);
  }
  return data;
};

const PER_PAGE = 10;

// { data: [...] } | { data: { data: [...] } } | [...]
const listFrom = (body) => {
  const d = body?.data ?? body;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.data)) return d.data;
  return [];
};

const mediaUrl = (path) => {
  if (!path) return "";
  const p = String(path);
  if (/^(https?:)?\/\//i.test(p) || p.startsWith("data:")) return p;
  return MEDIA_BASE + p.replace(/^\/+/, "").replace(/^public\//, "");
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

// The API gives each work a `category` object ({ id, name, ... }) next to `category_id`
const categoryName = (w) =>
  (typeof w?.category === "object" ? w?.category?.name : w?.category) || w?.category_name || "Uncategorized";

// who posted the work: "admin" | "vendor" | ...
const roleLabel = (w) => {
  const r = String(w?.role || "vendor").trim();
  return r.charAt(0).toUpperCase() + r.slice(1).toLowerCase();
};

const flag = (v) => v === true || v === 1 || v === "1" || v === "true";

const formatDate = (d) => {
  if (!d) return "\u2014";
  try {
    return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return "\u2014";
  }
};

const formatINR = (n) => `\u20b9${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}`;

// newest assignment row (highest id) of GET /freelancer-assignments
const latestRow = (body) => {
  const rows = listFrom(body);
  if (!rows.length) return null;
  return rows.reduce((a, b) => (Number(b?.id) >= Number(a?.id) ? b : a));
};

const toAssignment = (row, peopleById) => {
  if (!row) return null;
  const person = row.user || row.freelancer || {};
  const freelancerId = row.user_id ?? row.freelancer_id ?? person.id ?? null;
  const known = freelancerId != null ? peopleById.get(String(freelancerId)) : null;
  return {
    id: row.id ?? row.assignment_id ?? null,
    freelancerId: freelancerId != null ? String(freelancerId) : "",
    name:
      person.name ||
      row.freelancer_name ||
      known?.name ||
      (freelancerId != null ? `Freelancer #${freelancerId}` : "Freelancer"),
    phone: person.mobile_number || person.phone || known?.phone || "",
    assignedAt: row.created_at || null,
    taken: flag(row.taken),
    delivered: flag(row.delivered),
    paid: flag(row.paid),
    finished: flag(row.finished),
  };
};

/**
 * The flow of one work, in the order it happens:
 *   Posted -> Assigned -> Taken -> Delivered -> Paid -> Finished
 * `by` = who does that step.
 */
const flowSteps = (work) => {
  const a = work.assignment;
  return [
    { key: "posted", label: "Work posted", by: "Owner", hint: "The work is live for student entrepreneurs", done: true, at: work.created_at },
    { key: "assigned", label: "Freelancer assigned", by: "Owner", hint: a ? `${a.name} was chosen for this work` : "Owner has not picked a freelancer yet", done: !!a, at: a?.assignedAt },
    { key: "taken", label: "Work accepted", by: "Freelancer", hint: "Freelancer accepts the assigned work", done: !!a?.taken },
    { key: "delivered", label: "Work delivered", by: "Freelancer", hint: "Freelancer sends the final work to the owner", done: !!a?.delivered },
    { key: "paid", label: "Payment done", by: "Owner", hint: "Owner checks the delivery and pays the amount", done: !!a?.paid },
    { key: "finished", label: "Approved & finished", by: "Owner", hint: "Owner approves the work and closes it", done: !!a?.finished },
  ];
};

const STAGES = {
  closed: { label: "Closed", pill: "neutral" },
  open: { label: "Open", pill: "" },
  assigned: { label: "Assigned", pill: "" },
  in_progress: { label: "In progress", pill: "" },
  delivered: { label: "Delivered", pill: "" },
  paid: { label: "Paid", pill: "success" },
  finished: { label: "Finished", pill: "success" },
};

const stageOf = (work) => {
  if (["cancelled", "canceled", "closed"].includes(String(work.status || "").toLowerCase())) return "closed";
  const a = work.assignment;
  if (!a) return "open";
  if (a.finished) return "finished";
  if (a.paid) return "paid";
  if (a.delivered) return "delivered";
  if (a.taken) return "in_progress";
  return "assigned";
};

const doneCount = (work) => flowSteps(work).filter((s) => s.done).length;

// Two lists: every active work on one tab, every inactive work on the other
const TABS = [
  ["active", "Active"],
  ["inactive", "Inactive"],
];

const isInactiveWork = (w) => String(w.status || "").toLowerCase() === "inactive";

const SORTS = [
  { value: "recent", label: "Newest" },
  { value: "amount", label: "Amount: High to Low" },
  { value: "deadline", label: "Deadline: Soonest" },
];

/* ------------------------------------------------------------------ */
/* Small pieces                                                        */
/* ------------------------------------------------------------------ */

function StatCard({ icon, tone, value, label, sub }) {
  return (
    <div className={`lk-stat-cards lk-stat-cards--${tone}`}>
      <div className="lk-stat-cards__icon">{icon}</div>
      <div className="lk-stat-cards__body">
        <div className="lk-stat-cards__label">{label}</div>
        <div className="lk-stat-cards__value">{value}</div>
        <div className="lk-stat-cards__sub">{sub}</div>
      </div>
      <div className="lk-stat-cards__wave" aria-hidden="true" />
    </div>
  );
}

// 6 little bars: one per step of the flow
function MiniFlow({ work, loading }) {
  const steps = flowSteps(work);
  const done = steps.filter((s) => s.done).length;
  return (
    <div style={{ minWidth: 130 }} title={loading ? "Loading progress\u2026" : `${done} of ${steps.length} steps done`}>
      <div style={{ display: "flex", gap: 3 }}>
        {steps.map((s) => (
          <span
            key={s.key}
            style={{
              flex: 1,
              height: 6,
              borderRadius: 999,
              background: loading ? "var(--lk-border)" : s.done ? "var(--lk-primary)" : "var(--lk-border)",
              opacity: loading ? 0.6 : 1,
            }}
          />
        ))}
      </div>
      <span style={{ display: "block", marginTop: 4, fontSize: 11.5, color: "var(--lk-slate)" }}>
        {loading ? "Loading\u2026" : `${done}/${steps.length} steps`}
      </span>
    </div>
  );
}

// Active / Inactive switch (POST /freelancer/change-work-status)
function ActiveSwitch({ active, busy, onToggle }) {
  return (
    <div style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
      <button
        type="button"
        role="switch"
        aria-checked={active}
        aria-label={active ? "Set inactive" : "Set active"}
        title={active ? "Click to make inactive" : "Click to make active"}
        onClick={onToggle}
        disabled={busy}
        style={{
          position: "relative",
          width: 42,
          height: 24,
          border: "none",
          borderRadius: 999,
          padding: 0,
          cursor: busy ? "wait" : "pointer",
          background: active ? "#16a34a" : "#cbd5e1",
          opacity: busy ? 0.6 : 1,
          transition: "background .2s",
          flex: "none",
        }}
      >
        <span
          style={{
            position: "absolute",
            top: 3,
            left: active ? 21 : 3,
            width: 18,
            height: 18,
            borderRadius: "50%",
            background: "#fff",
            boxShadow: "0 1px 3px rgba(0,0,0,.3)",
            transition: "left .2s",
          }}
        />
      </button>
      <span style={{ fontSize: 12.5, fontWeight: 600, color: active ? "#15803d" : "#64748b", minWidth: 54 }}>
        {busy ? "Saving\u2026" : active ? "Active" : "Inactive"}
      </span>
    </div>
  );
}

function SortDropdown({ value, onChange }) {
  return (
    <label className="lk-sort">
      <span className="lk-sort__label">Sort by:</span>
      <span className="lk-sort__select-wrap">
        <select className="lk-sort__select" value={value} onChange={(e) => onChange(e.target.value)}>
          {SORTS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
        <span className="lk-sort__value">{SORTS.find((o) => o.value === value)?.label}</span>
      </span>
    </label>
  );
}

// The full flow of one work as a vertical timeline
function FlowTimeline({ work, loading }) {
  const steps = flowSteps(work);
  const currentIndex = steps.findIndex((s) => !s.done);

  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {steps.map((s, i) => {
        const current = !loading && i === currentIndex;
        const last = i === steps.length - 1;
        const color = s.done ? "var(--lk-primary)" : current ? "#e6a100" : "var(--lk-slate-light)";
        return (
          <li key={s.key} style={{ display: "flex", gap: 14, position: "relative", paddingBottom: last ? 0 : 18 }}>
            {!last && (
              <span
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: 13,
                  top: 28,
                  bottom: 0,
                  width: 2,
                  background: s.done && steps[i + 1].done ? "var(--lk-primary)" : "var(--lk-border)",
                }}
              />
            )}
            <span
              style={{
                width: 28,
                height: 28,
                flex: "none",
                display: "grid",
                placeItems: "center",
                borderRadius: "50%",
                color,
                background: s.done ? "var(--lk-primary-tint)" : "#fff",
                border: `2px solid ${color}`,
                zIndex: 1,
              }}
            >
              {s.done ? <CheckCircle2 size={15} /> : current ? <Hourglass size={14} /> : <Circle size={10} />}
            </span>

            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 14, color: s.done || current ? "var(--lk-ink)" : "var(--lk-slate)" }}>
                  {s.label}
                </strong>
                <span className="lk-pill neutral" style={{ fontSize: 11 }}>
                  by {s.by}
                </span>
                {current && (
                  <span className="lk-pill" style={{ fontSize: 11 }}>
                    Waiting
                  </span>
                )}
              </div>
              <p style={{ margin: "2px 0 0", fontSize: 12.5, color: "var(--lk-slate)" }}>{s.hint}</p>
              {s.done && s.at && (
                <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--lk-slate-light)" }}>{formatDate(s.at)}</p>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function WorkDetailModal({ work, loading, onClose }) {
  if (!work) return null;
  const stage = STAGES[stageOf(work)];
  const digits = String(work.whatsapp_number || "").replace(/\D/g, "");
  const waLink = digits ? `https://wa.me/${digits.length === 10 ? `91${digits}` : digits.replace(/^0+/, "")}` : "";
  const a = work.assignment;

  return (
    <div className="lk-modal-overlay" onClick={onClose}>
      <div className="lk-vdetail se-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <button className="lk-vdetail__close" onClick={onClose} title="Close">
          <X size={18} />
        </button>

        <div className="lk-vdetail__header">
          {work.profile_image ? (
            <img src={mediaUrl(work.profile_image)} alt="" className="lk-vdetail__photo" />
          ) : (
            <div className="lk-vdetail__photo lk-vdetail__photo--fallback">
              {(work.company_name || work.work_title || "?").charAt(0).toUpperCase()}
            </div>
          )}
          <div className="lk-vdetail__heading">
            <h2>{work.work_title}</h2>
            <p className="lk-vdetail__subname">{work.company_name || "No company name"}</p>
            <div className="lk-vdetail__badges">
              <span className="lk-pill">
                <Tag size={12} /> {categoryName(work)}
              </span>
              <span className={`lk-pill ${stage.pill}`}>
                <BadgeCheck size={12} /> {stage.label}
              </span>
            </div>
          </div>
        </div>

        <div className="lk-vdetail__grid">
          <div className="lk-vdetail__card">
            <span className="lk-vdetail__card-label">Amount</span>
            <span className="lk-vdetail__card-value">{formatINR(work.amount)}</span>
          </div>
          <div className="lk-vdetail__card">
            <span className="lk-vdetail__card-label">Deadline</span>
            <span className="lk-vdetail__card-value">{formatDate(work.deadline)}</span>
          </div>
          <div className="lk-vdetail__card">
            <span className="lk-vdetail__card-label">Posted by</span>
            <span className="lk-vdetail__card-value">{roleLabel(work)}</span>
            <span className="lk-vdetail__card-sub">User #{work.user_id}</span>
          </div>
          <div className="lk-vdetail__card">
            <span className="lk-vdetail__card-label">WhatsApp</span>
            {waLink ? (
              <a className="lk-vdetail__card-value link" href={waLink} target="_blank" rel="noreferrer">
                {work.whatsapp_number}
              </a>
            ) : (
              <span className="lk-vdetail__card-value">{"\u2014"}</span>
            )}
          </div>
        </div>

        <div className="lk-vdetail__section">
          <span className="lk-vdetail__section-label">Description</span>
          <p className="lk-vdetail__address" style={{ whiteSpace: "pre-wrap" }}>
            {work.description || "\u2014"}
          </p>
        </div>

        <div className="lk-vdetail__section">
          <span className="lk-vdetail__section-label">Assigned freelancer</span>
          {loading ? (
            <p className="lk-vdetail__address">Loading{"\u2026"}</p>
          ) : a ? (
            <div className="lk-cell-entity" style={{ marginTop: 6 }}>
              <div className="lk-thumb-fallback">{a.name.charAt(0).toUpperCase()}</div>
              <div>
                <strong>{a.name}</strong>
                <span>{a.phone || `User #${a.freelancerId}`}</span>
              </div>
            </div>
          ) : (
            <p className="lk-vdetail__address">No freelancer assigned yet.</p>
          )}
        </div>

        <div className="lk-vdetail__section">
          <span className="lk-vdetail__section-label">Work flow</span>
          <div style={{ marginTop: 12 }}>
            <FlowTimeline work={work} loading={loading} />
          </div>
        </div>
      </div>
    </div>
  );
}

// values of the edit form, taken from the work
const toForm = (w) => ({
  work_title: w.work_title || "",
  category_id: String(w.category_id ?? w.category?.id ?? ""),
  company_name: w.company_name || "",
  description: w.description || "",
  amount: String(w.amount ?? ""),
  deadline: String(w.deadline || "").slice(0, 10),
  whatsapp_number: w.whatsapp_number || "",
});

// local date as YYYY-MM-DD
const todayISO = () => {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
};

const modalStyle = { width: "min(560px, calc(100vw - 24px))", maxWidth: "none", maxHeight: "92vh", overflowY: "auto", textAlign: "left", boxSizing: "border-box" };
const fieldStyle = { display: "flex", flexDirection: "column", gap: 6, marginBottom: 12, fontSize: 13, fontWeight: 600 };
const inputStyle = { width: "100%", boxSizing: "border-box" };

// POST /freelancer-work/update
function EditWorkModal({ work, onClose, onSaved }) {
  const [form, setForm] = useState(() => toForm(work));
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  const [categories, setCategories] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    getJson("/freelancer-categories")
      .then((body) => setCategories(listFrom(body)))
      .catch(() => setError("Couldn't load the categories."));
  }, []);

  useEffect(() => {
    if (!image) return setPreview("");
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  // keep the work's own category selectable even if it is missing from the list
  const options = categories.filter(
    (c) => String(c.status || "active").toLowerCase() === "active" || String(c.id) === form.category_id
  );
  if (form.category_id && !options.some((c) => String(c.id) === form.category_id)) {
    options.unshift({ id: form.category_id, name: categoryName(work) });
  }

  const change = (e) => setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));

  const pickImage = (e) => {
    const file = e.target.files?.[0] || null;
    if (file && (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2048 * 1024)) {
      setError("Image must be JPG, PNG or WEBP and not larger than 2 MB.");
      e.target.value = "";
      return;
    }
    setError("");
    setImage(file);
  };

  const submit = async (e) => {
    e.preventDefault();
    setError("");

    // send only what was changed, so an old deadline doesn't block other edits
    const original = toForm(work);
    const body = new FormData();
    body.append("id", work.id);
    let changed = false;
    Object.entries(form).forEach(([key, value]) => {
      if (value === original[key]) return;
      body.append(key, value.trim());
      changed = true;
    });
    if (image) {
      body.append("profile_image", image);
      changed = true;
    }
    if (!changed) return onClose();

    setSaving(true);
    try {
      await postForm("/freelancer-work/update", body);
      onSaved();
    } catch (err) {
      setError(err.message || "Couldn't update the work.");
      setSaving(false);
    }
  };

  const field = (label, name, props = {}) => (
    <label style={fieldStyle}>
      {label}
      <input className="lk-input" style={inputStyle} name={name} value={form[name]} onChange={change} {...props} />
    </label>
  );

  const photo = preview || mediaUrl(work.profile_image);

  return (
    <div className="lk-modal-overlay" onClick={() => !saving && onClose()}>
      <form className="lk-modal" style={modalStyle} onClick={(e) => e.stopPropagation()} onSubmit={submit}>
        <h3 style={{ marginBottom: 14 }}>Edit work</h3>
        <ErrorBanner message={error} />

        {field("Work title", "work_title", { required: true, maxLength: 255 })}

        <label style={fieldStyle}>
          Category
          <select className="lk-input lk-select" style={inputStyle} name="category_id" value={form.category_id} onChange={change} required>
            <option value="">Select category</option>
            {options.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>

        {field("Company name", "company_name", { maxLength: 255 })}

        <label style={fieldStyle}>
          Description
          <textarea className="lk-input" style={{ ...inputStyle, height: "auto", resize: "vertical" }} name="description" rows={4} value={form.description} onChange={change} required />
        </label>

        {field("Amount (\u20b9)", "amount", { type: "number", min: 1, step: "any", required: true })}
        {field("Deadline", "deadline", {
          type: "date",
          required: true,
          min: form.deadline === toForm(work).deadline ? undefined : todayISO(),
        })}
        {field("WhatsApp number", "whatsapp_number", { type: "tel", required: true, maxLength: 20 })}

        <label style={fieldStyle}>
          Image (JPG, PNG or WEBP, max 2 MB)
          {photo && <img src={photo} alt="" style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 10 }} />}
          <input type="file" accept="image/jpeg,image/png,image/webp" onChange={pickImage} />
        </label>

        <div className="lk-modal__actions">
          <button type="button" className="lk-btn ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="lk-btn primary" disabled={saving}>
            {saving ? "Saving\u2026" : "Save changes"}
          </button>
        </div>
      </form>
    </div>
  );
}

// POST /freelancer-work/delete  { id }
function DeleteWorkModal({ work, onClose, onDeleted }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setDeleting(true);
    setError("");
    try {
      await postJson("/freelancer-work/delete", { id: work.id });
      onDeleted(work.id);
    } catch (err) {
      setError(err.message || "Couldn't delete the work.");
      setDeleting(false);
    }
  };

  return (
    <div className="lk-modal-overlay" onClick={() => !deleting && onClose()}>
      <div className="lk-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3>Delete this work?</h3>
        <p>
          "{work.work_title}" will be permanently deleted.
          {work.assignment ? ` It is assigned to ${work.assignment.name}.` : ""}
        </p>
        <ErrorBanner message={error} />
        <div className="lk-modal__actions">
          <button type="button" className="lk-btn ghost" onClick={onClose} disabled={deleting}>
            Cancel
          </button>
          <button type="button" className="lk-btn danger" onClick={remove} disabled={deleting}>
            {deleting ? "Deleting\u2026" : "Delete"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export default function StudentEntrepreneur({ onMenu }) {
  const [works, setWorks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [flowLoading, setFlowLoading] = useState(false);
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("active");
  const [sortBy, setSortBy] = useState("recent");
  const [viewId, setViewId] = useState(null);
  const [pages, setPages] = useState({ open: 1, finished: 1 });
  const [busyId, setBusyId] = useState(null);
  const [editWork, setEditWork] = useState(null);
  const [deleteWork, setDeleteWork] = useState(null);

  const load = useCallback(async (isRefresh) => {
    isRefresh ? setRefreshing(true) : setLoading(true);
    setError("");
    try {
      // 1) GET /freelancer/all-works
      const list = listFrom(await getJson("/freelancer/all-works")).map((w) => ({ ...w, assignment: null }));
      setWorks(list);
      setLoading(false);

      // 2) the flow of every work: GET /freelancer-assignments?freelancer_work_id=<id>
      setFlowLoading(true);
      const people = new Map();
      try {
        listFrom(await getJson("/freelancer")).forEach((p) =>
          people.set(String(p.id ?? p.user_id), { name: p.name || p.full_name, phone: p.mobile_number || p.phone || "" })
        );
      } catch {
        /* names are optional */
      }
      const results = await Promise.allSettled(
        list.map((w) => getJson("/freelancer-assignments", { freelancer_work_id: w.id }))
      );
      setWorks(
        list.map((w, i) => {
          const r = results[i];
          return r.status === "fulfilled" ? { ...w, assignment: toAssignment(latestRow(r.value), people) } : w;
        })
      );
    } catch (e) {
      setError(e.message || "Couldn't load the works.");
    } finally {
      setLoading(false);
      setRefreshing(false);
      setFlowLoading(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  // POST /freelancer/change-work-status  { work_id, status: "active" | "inactive" }
  const toggleStatus = async (work) => {
    const next = String(work.status).toLowerCase() === "active" ? "inactive" : "active";
    setBusyId(work.id);
    setError("");
    try {
      await postJson("/freelancer/change-work-status", { work_id: work.id, status: next });
      setWorks((prev) => prev.map((w) => (w.id === work.id ? { ...w, status: next } : w)));
    } catch (e) {
      setError(e.message || "Couldn't change the work status.");
    } finally {
      setBusyId(null);
    }
  };

  const stats = useMemo(() => {
    const stages = works.map(stageOf);
    return {
      total: works.length,
      open: stages.filter((s) => s === "open").length,
      running: stages.filter((s) => ["assigned", "in_progress", "delivered", "paid"].includes(s)).length,
      finished: stages.filter((s) => s === "finished").length,
      value: works.reduce((sum, w) => sum + (Number(w.amount) || 0), 0),
    };
  }, [works]);

  const tabCounts = useMemo(() => {
    const inactive = works.filter(isInactiveWork).length;
    return { active: works.length - inactive, inactive };
  }, [works]);

  // works of the selected tab (Active / Inactive) after search + sort
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    const arr = works.filter((w) => {
      if (tab === "inactive" ? !isInactiveWork(w) : isInactiveWork(w)) return false;
      if (!q) return true;
      return [w.work_title, w.company_name, categoryName(w), roleLabel(w), w.description, w.assignment?.name].some((t) =>
        String(t || "").toLowerCase().includes(q)
      );
    });
    if (sortBy === "amount") arr.sort((a, b) => Number(b.amount) - Number(a.amount));
    else if (sortBy === "deadline")
      arr.sort((a, b) => new Date(a.deadline || "9999-12-31") - new Date(b.deadline || "9999-12-31"));
    else arr.sort((a, b) => Number(b.id) - Number(a.id));
    return arr;
  }, [works, query, tab, sortBy]);

  // inside each tab: works still running (open / in progress) and works that are finished
  const openList = useMemo(() => visible.filter((w) => stageOf(w) !== "finished"), [visible]);
  const finishedList = useMemo(() => visible.filter((w) => stageOf(w) === "finished"), [visible]);

  // back to page 1 whenever the tab, search or sort changes
  useEffect(() => {
    setPages({ open: 1, finished: 1 });
  }, [query, tab, sortBy]);

  const viewWork = works.find((w) => w.id === viewId) || null;

  // the works table (the same columns for both sections)
  const renderTable = (rows) => (
    <div className="lk-table-wrap se-wrap">
              <table className="lk-table se-table">
                <thead>
                  <tr>
                    <th className="shop-column se-work">Work</th>
                    <th>Category</th>
                    <th>Posted by</th>
                    <th>Amount</th>
                    <th>Deadline</th>
                    <th>Freelancer</th>
                    <th>Progress</th>
                    <th>Stage</th>
                    <th>Active / Inactive</th>
                    <th className="se-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((w) => {
                    const stage = STAGES[stageOf(w)];
                    return (
                      <tr key={w.id}>
                        <td className="se-work" data-label="Work">
                          <EntityCell
                            photo={mediaUrl(w.profile_image)}
                            name={w.work_title}
                            sub={w.company_name || `Posted ${formatDate(w.created_at)}`}
                          />
                        </td>
                        <td data-label="Category">
                          <span className="lk-pill neutral">{categoryName(w)}</span>
                        </td>
                        <td data-label="Posted by">
                          <span className="se-role">
                            <span className={`lk-pill ${String(w.role).toLowerCase() === "admin" ? "" : "neutral"}`}>
                              {roleLabel(w)}
                            </span>
                            <span className="se-role__id">User #{w.user_id}</span>
                          </span>
                        </td>
                        <td data-label="Amount">
                          <span className="se-cell" style={{ fontWeight: 600 }}>
                            <IndianRupee size={12} style={{ marginRight: 2 }} />
                            {Number(w.amount || 0).toLocaleString("en-IN", { maximumFractionDigits: 0 })}
                          </span>
                        </td>
                        <td data-label="Deadline">
                          <span className="se-cell">
                            <CalendarDays size={13} /> {formatDate(w.deadline)}
                          </span>
                        </td>
                        <td data-label="Freelancer">
                          {flowLoading && !w.assignment ? (
                            "\u2026"
                          ) : w.assignment ? (
                            <span className="se-cell">
                              <User size={13} /> {w.assignment.name}
                            </span>
                          ) : (
                            <span style={{ color: "var(--lk-slate-light)" }}>Not assigned</span>
                          )}
                        </td>
                        <td data-label="Progress">
                          <MiniFlow work={w} loading={flowLoading && !w.assignment} />
                        </td>
                        <td data-label="Stage">
                          <span className={`lk-pill ${stage.pill}`}>{stage.label}</span>
                        </td>
                        <td data-label="Active / Inactive">
                          <ActiveSwitch
                            active={String(w.status).toLowerCase() === "active"}
                            busy={busyId === w.id}
                            onToggle={() => toggleStatus(w)}
                          />
                        </td>
                        <td className="se-right" data-label="Actions">
                          <div className="lk-row-actions">
                            <button className="lk-icon-btn link" title="View work & flow" onClick={() => setViewId(w.id)}>
                              <Eye size={15} />
                            </button>
                            <button
                              className="lk-icon-btn link"
                              title="Edit work"
                              onClick={() => setEditWork(w)}
                              disabled={flowLoading}
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              className="lk-icon-btn link"
                              title="Delete work"
                              style={{ color: "#dc2626" }}
                              onClick={() => setDeleteWork(w)}
                              disabled={flowLoading}
                            >
                              <Trash2 size={15} />
                            </button>
                            {w.whatsapp_number && (
                              <a
                                className="lk-icon-btn link"
                                title="WhatsApp the owner"
                                href={`https://wa.me/${String(w.whatsapp_number).replace(/\D/g, "").replace(/^(\d{10})$/, "91$1")}`}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <MessageCircle size={15} />
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
    </div>
  );

  // one section = heading + table + its own pagination (10 works per page)
  const renderSection = (key, title, hint, list) => {
    const total = list.length;
    const lastPage = Math.max(1, Math.ceil(total / PER_PAGE));
    const currentPage = Math.min(pages[key] || 1, lastPage);
    const rows = list.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
    const rangeFrom = total === 0 ? 0 : (currentPage - 1) * PER_PAGE + 1;
    const rangeTo = Math.min(currentPage * PER_PAGE, total);
    const goTo = (n) => setPages((prev) => ({ ...prev, [key]: n }));

    return (
      <section className="se-section" key={key}>
        <div className="se-section__head">
          <h3>
            {title} <span className="se-section__count">{total}</span>
          </h3>
          <p>{hint}</p>
        </div>

        {total === 0 ? (
          <EmptyState
            message={
              works.length === 0
                ? "No work has been posted yet."
                : query
                ? "No works match your search."
                : `No ${key} works in the ${tab} list.`
            }
          />
        ) : (
          renderTable(rows)
        )}

        {total > 0 && (
          <div className="lk-pagination se-pagination">
            <span className="lk-pagination__showing">
              Showing {rangeFrom} to {rangeTo} of {total} works
            </span>
            <div className="lk-pagination__controls">
              <button className="lk-pagination__arrow" onClick={() => goTo(currentPage - 1)} disabled={currentPage <= 1 || refreshing}>
                <ChevronLeft size={16} />
              </button>
              <span className="lk-pagination__pagebtn">{currentPage}</span>
              <button
                className="lk-pagination__arrow"
                onClick={() => goTo(currentPage + 1)}
                disabled={currentPage >= lastPage || refreshing}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>
    );
  };

  return (
    <>
      <Topbar
        title="Student Entrepreneur"
        subtitle="Freelance works posted for students and their progress"
        onMenu={onMenu}
        onRefresh={() => load(true)}
        refreshing={refreshing}
      />

      <div className="lk-content">
        <ErrorBanner message={error} />

        <div className="lk-stats-grid se-stats">
          <StatCard tone="violet" icon={<GraduationCap size={20} />} label="Total Works" value={stats.total} sub="All posted works" />
          <StatCard tone="indigo" icon={<Clock size={20} />} label="Open Works" value={stats.open} sub="Waiting for a freelancer" />
          <StatCard tone="rose" icon={<Hourglass size={20} />} label="In Progress" value={stats.running} sub="Assigned to a freelancer" />
          <StatCard tone="violet" icon={<CheckCircle2 size={20} />} label="Finished" value={stats.finished} sub={`${formatINR(stats.value)} total value`} />
        </div>

        <div className="lk-panel">
          <div className="lk-panel__head se-head">
            <div>
              <h2>All works</h2>
              <div className="lk-panel__head-sub">
                {visible.length} {tab} works &middot; {works.length} in total
                {flowLoading ? " \u00b7 loading progress\u2026" : ""}
              </div>
            </div>
            <div className="lk-panel__head-actions se-head-actions">
              <SearchInput value={query} onChange={setQuery} placeholder={"Search work, company, freelancer\u2026"} />
              <SortDropdown value={sortBy} onChange={setSortBy} />
              <Link to="/vendors/add" className="lk-btn primary se-add">
                <Plus size={15} /> Add work
              </Link>
            </div>
          </div>

          <div className="se-tabs" role="tablist">
            {TABS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`se-tab ${tab === key ? "se-tab--active" : ""}`}
                onClick={() => setTab(key)}
              >
                {label}
                <span className="se-tab__count">{tabCounts[key]}</span>
              </button>
            ))}
          </div>

          {loading ? (
            <Loader />
          ) : (
            <>
              {renderSection("open", "Open works", "Waiting for a freelancer or still in progress", openList)}
              {renderSection("finished", "Finished works", "Approved and closed by the owner", finishedList)}
            </>
          )}
        </div>
      </div>

      <WorkDetailModal work={viewWork} loading={flowLoading && !viewWork?.assignment} onClose={() => setViewId(null)} />

      {editWork && (
        <EditWorkModal
          work={editWork}
          onClose={() => setEditWork(null)}
          onSaved={() => {
            setEditWork(null);
            load(true);
          }}
        />
      )}

      {deleteWork && (
        <DeleteWorkModal
          work={deleteWork}
          onClose={() => setDeleteWork(null)}
          onDeleted={(id) => {
            setWorks((prev) => prev.filter((w) => w.id !== id));
            setDeleteWork(null);
          }}
        />
      )}
    </>
  );
}