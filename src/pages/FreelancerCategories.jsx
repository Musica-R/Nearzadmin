import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Pencil, Trash2, Tags, CheckCircle2, PauseCircle, Image as ImageIcon } from "lucide-react";
import Topbar from "../components/Topbar";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import { Loader, EmptyState, ErrorBanner, SearchInput, EntityCell } from "../components/Common";
// Same "lk-" classes as Job List / Student Entrepreneur, plus this page's own layout file
import "../Style/NearStalls.css";
import "../Style/Vendors.css";
import "../Style/FreelancerCategories.css";

/* ------------------------------------------------------------------ */
/* API                                                                 */
/*   GET  /freelancer-categories          list                         */
/*   POST /freelancer-categories          store                        */
/*   POST /freelancer-categories/{id}     update                       */
/*   GET  /freelancer-categories/{id}     delete (as given by backend) */
/* ------------------------------------------------------------------ */

const API_BASE = "https://booking.mpdatahub.com/api";
const MEDIA_BASE = "https://booking.mpdatahub.com/public/";
const CATEGORIES_PATH = "/freelancer-categories";
// The backend delete route is a GET. If it becomes DELETE later, change only this line.
const DELETE_METHOD = "GET";

const authHeaders = () => {
  const token = localStorage.getItem("lk_token");
  return { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) };
};

const request = async (path, options = {}) => {
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: { ...authHeaders(), ...(options.headers || {}) },
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || (data && data.status === false)) {
    const first = data?.errors ? Object.values(data.errors)?.[0]?.[0] : null;
    throw new Error(first || data?.message || `Request failed (${res.status})`);
  }
  return data;
};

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
  if (/^(https?:)?\/\//i.test(p) || p.startsWith("data:") || p.startsWith("blob:")) return p;
  return MEDIA_BASE + p.replace(/^\/+/, "").replace(/^public\//, "");
};

const toFormData = (obj) => {
  const fd = new FormData();
  Object.entries(obj).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "") fd.append(k, v);
  });
  return fd;
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const isActive = (c) => String(c.status).toLowerCase() === "active";

const formatDate = (d) => {
  if (!d) return "\u2014";
  try {
    return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return "\u2014";
  }
};

const FILTERS = [
  ["all", "All"],
  ["active", "Active"],
  ["inactive", "Inactive"],
];

const emptyForm = { id: null, name: "", status: "active", image: null, currentImage: "" };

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

// Active / Inactive switch
function ActiveSwitch({ active, busy, onToggle }) {
  return (
    <div className="fc-switch">
      <button
        type="button"
        role="switch"
        aria-checked={active}
        aria-label={active ? "Set inactive" : "Set active"}
        title={active ? "Click to make inactive" : "Click to make active"}
        onClick={onToggle}
        disabled={busy}
        className={`fc-switch__track ${active ? "on" : ""} ${busy ? "busy" : ""}`}
      >
        <span className="fc-switch__thumb" />
      </button>
      <span className={`fc-switch__label ${active ? "on" : ""}`}>
        {busy ? "Saving\u2026" : active ? "Active" : "Inactive"}
      </span>
    </div>
  );
}

function CategoryModal({ form, setForm, saving, error, onClose, onSubmit }) {
  const [preview, setPreview] = useState("");

  // local preview of the picked image
  useEffect(() => {
    if (!form?.image) {
      setPreview("");
      return undefined;
    }
    const url = URL.createObjectURL(form.image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [form?.image]);

  if (!form) return null;
  const shown = preview || mediaUrl(form.currentImage);

  return (
    <div className="lk-modal-overlay" onClick={() => !saving && onClose()}>
      <form className="lk-modal fc-modal" onClick={(e) => e.stopPropagation()} onSubmit={onSubmit}>
        <h3>{form.id ? "Edit category" : "Add category"}</h3>
        <p className="fc-modal__sub">Shown in the category list when a work is posted for student entrepreneurs.</p>

        {error && <div className="fc-modal__error">{error}</div>}

        <div className="lk-form">
          <label className="lk-form-group">
            <span className="lk-form-label">Category name</span>
            <input
              required
              autoFocus
              maxLength={80}
              className="lk-input"
              placeholder="e.g. Design & Posters"
              value={form.name}
              onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
            />
          </label>

          <label className="lk-form-group">
            <span className="lk-form-label">Status</span>
            <select
              className="lk-input lk-select"
              value={form.status}
              onChange={(e) => setForm((p) => ({ ...p, status: e.target.value }))}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          </label>

          <div className="lk-form-group">
            <span className="lk-form-label">
              Image <em>(optional{form.id ? ", leave blank to keep current" : ""})</em>
            </span>
            <div className="fc-image-row">
              <div className="fc-image-preview">
                {shown ? <img src={shown} alt="" /> : <ImageIcon size={20} />}
              </div>
              <input
                type="file"
                accept="image/*"
                className="lk-file-input"
                onChange={(e) => setForm((p) => ({ ...p, image: e.target.files[0] || null }))}
              />
            </div>
          </div>
        </div>

        <div className="lk-modal__actions">
          <button type="button" className="lk-btn ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="lk-btn primary" disabled={saving}>
            {saving ? "Saving\u2026" : form.id ? "Save changes" : "Add category"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

// embedded = shown as a tab inside the Categories page (no top bar / page wrapper of its own)
export default function FreelancerCategories({ onMenu, embedded = false, refreshKey = 0 }) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");

  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const [busyId, setBusyId] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async (isRefresh) => {
    isRefresh ? setRefreshing(true) : setLoading(true);
    setError("");
    try {
      setRows(listFrom(await request(CATEGORIES_PATH)));
    } catch (e) {
      setError(e.message || "Couldn't load the categories.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  // the Refresh button of the Categories page reloads this tab too
  useEffect(() => {
    if (refreshKey) load(true);
  }, [refreshKey, load]);

  // success message disappears by itself
  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const stats = useMemo(() => {
    const active = rows.filter(isActive).length;
    return { total: rows.length, active, inactive: rows.length - active };
  }, [rows]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((c) => {
        if (filter === "active" && !isActive(c)) return false;
        if (filter === "inactive" && isActive(c)) return false;
        return !q || String(c.name || "").toLowerCase().includes(q);
      })
      .sort((a, b) => Number(a.id) - Number(b.id));
  }, [rows, query, filter]);

  const openAdd = () => {
    setFormError("");
    setForm({ ...emptyForm });
  };

  const openEdit = (c) => {
    setFormError("");
    setForm({ id: c.id, name: c.name || "", status: isActive(c) ? "active" : "inactive", image: null, currentImage: c.image || "" });
  };

  const closeForm = () => {
    if (saving) return;
    setForm(null);
    setFormError("");
  };

  // POST /freelancer-categories  |  POST /freelancer-categories/{id}
  const saveCategory = async (e) => {
    e.preventDefault();
    if (!form) return;
    const name = form.name.trim();
    if (!name) {
      setFormError("Please enter the category name.");
      return;
    }
    if (rows.some((c) => c.id !== form.id && String(c.name).trim().toLowerCase() === name.toLowerCase())) {
      setFormError("A category with this name already exists.");
      return;
    }
    setSaving(true);
    setFormError("");
    try {
      const body = toFormData({ name, status: form.status, image: form.image });
      await request(form.id ? `${CATEGORIES_PATH}/${form.id}` : CATEGORIES_PATH, { method: "POST", body });
      setNotice(form.id ? "Category updated." : "Category added.");
      setForm(null);
      await load(true);
    } catch (err) {
      setFormError(err.message || "Couldn't save the category.");
    } finally {
      setSaving(false);
    }
  };

  // quick Active / Inactive switch on a row (POST /freelancer-categories/{id})
  const toggleStatus = async (c) => {
    const next = isActive(c) ? "inactive" : "active";
    setBusyId(c.id);
    setError("");
    try {
      await request(`${CATEGORIES_PATH}/${c.id}`, { method: "POST", body: toFormData({ name: c.name, status: next }) });
      setRows((prev) => prev.map((r) => (r.id === c.id ? { ...r, status: next } : r)));
    } catch (err) {
      setError(err.message || "Couldn't change the status.");
    } finally {
      setBusyId(null);
    }
  };

  const confirmDelete = async () => {
    if (!confirmTarget) return;
    setDeleting(true);
    setError("");
    try {
      await request(`${CATEGORIES_PATH}/${confirmTarget.id}`, { method: DELETE_METHOD });
      setRows((prev) => prev.filter((r) => r.id !== confirmTarget.id));
      setNotice("Category deleted.");
      setConfirmTarget(null);
    } catch (err) {
      setError(err.message || "Couldn't delete the category.");
      setConfirmTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const chips = (
    <div className="fc-chips">
      {FILTERS.map(([key, label]) => (
        <button
          key={key}
          type="button"
          className={`lk-chip ${filter === key ? "lk-chip--active" : ""}`}
          onClick={() => setFilter(key)}
        >
          {label}
        </button>
      ))}
    </div>
  );

  const list = loading ? (
    <Loader />
  ) : visible.length === 0 ? (
    <EmptyState message={rows.length ? "No categories match your search." : "No category has been added yet."} />
  ) : (
    <div className="lk-table-wrap fc-wrap">
      <table className="lk-table fc-table">
        <thead>
          <tr>
            <th className="fc-name">Category</th>
            <th>Active / Inactive</th>
            <th>Created</th>
            <th className="fc-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {visible.map((c) => (
            <tr key={c.id}>
              <td className="fc-name" data-label="Category">
                <EntityCell photo={mediaUrl(c.image)} name={c.name} sub={`ID #${c.id}`} />
              </td>
              <td data-label="Active / Inactive">
                <ActiveSwitch active={isActive(c)} busy={busyId === c.id} onToggle={() => toggleStatus(c)} />
              </td>
              <td data-label="Created">{formatDate(c.created_at)}</td>
              <td className="fc-right" data-label="Actions">
                <div className="lk-row-actions">
                  <button className="lk-icon-btn link" title="Edit" onClick={() => openEdit(c)}>
                    <Pencil size={15} />
                  </button>
                  <button className="lk-icon-btn" title="Delete" onClick={() => setConfirmTarget({ id: c.id, name: c.name })}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  const actions = (
    <div className="lk-panel__head-actions fc-head-actions">
      <SearchInput value={query} onChange={setQuery} placeholder="Search category" />
      <button type="button" className="lk-btn primary fc-add" onClick={openAdd}>
        <Plus size={15} /> Add category
      </button>
    </div>
  );

  const modals = (
    <>
      <CategoryModal form={form} setForm={setForm} saving={saving} error={formError} onClose={closeForm} onSubmit={saveCategory} />

      <ConfirmDeleteModal
        open={!!confirmTarget}
        title="Delete this category?"
        description={
          confirmTarget
            ? `"${confirmTarget.name}" will be permanently removed. Works already posted under it are not deleted.`
            : ""
        }
        busy={deleting}
        onCancel={() => !deleting && setConfirmTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  );

  // ---- inside the Categories page (tab) ----
  if (embedded) {
    return (
      <>
        {(error || notice) && (
          <div className="fc-embedded-msgs">
            <ErrorBanner message={error} />
            {notice && <div className="fc-notice">{notice}</div>}
          </div>
        )}
        <div className="fc-embedded-bar">
          <div className="fc-embedded-count">
            <strong>{stats.total}</strong> categories <span>&middot; {stats.active} active &middot; {stats.inactive} inactive</span>
          </div>
          {actions}
        </div>
        {chips}
        {list}
        {modals}
      </>
    );
  }

  // ---- stand-alone page ----
  return (
    <>
      <Topbar
        title="Freelancer Categories"
        subtitle="Categories for works posted by student entrepreneurs"
        onMenu={onMenu}
        onRefresh={() => load(true)}
        refreshing={refreshing}
      />

      <div className="lk-content">
        <ErrorBanner message={error} />
        {notice && <div className="fc-notice">{notice}</div>}

        <div className="lk-stats-grid fc-stats">
          <StatCard tone="violet" icon={<Tags size={20} />} label="Total Categories" value={stats.total} sub="All categories" />
          <StatCard tone="indigo" icon={<CheckCircle2 size={20} />} label="Active" value={stats.active} sub="Shown when posting a work" />
          <StatCard tone="rose" icon={<PauseCircle size={20} />} label="Inactive" value={stats.inactive} sub="Hidden from new works" />
        </div>

        <div className="lk-panel">
          <div className="lk-panel__head fc-head">
            <div>
              <h2>All categories</h2>
              <div className="lk-panel__head-sub">
                {visible.length} of {rows.length} shown
              </div>
            </div>
            {actions}
          </div>
          {chips}
          {list}
        </div>
      </div>

      {modals}
    </>
  );
}