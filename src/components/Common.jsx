import { AlertTriangle, Inbox, Search } from "lucide-react";

export function StatCard({ icon: Icon, value, label }) {
  return (
    <div className="lk-stat-card">
      <div className="lk-stat-card__top">
        <div className="lk-stat-card__icon">
          <Icon size={17} />
        </div>
      </div>
      <div className="lk-stat-card__value">{value}</div>
      <div className="lk-stat-card__label">{label}</div>
    </div>
  );
}

export function Loader({ label = "Loading data\u2026" }) {
  return (
    <div className="lk-state">
      <div className="lk-spinner" />
      <strong>{label}</strong>
    </div>
  );
}

export function EmptyState({ title = "Nothing here yet", message }) {
  return (
    <div className="lk-state">
      <Inbox size={28} color="var(--lk-slate-light)" />
      <strong>{title}</strong>
      {message && <p>{message}</p>}
    </div>
  );
}

export function ErrorBanner({ message }) {
  if (!message) return null;
  return (
    <div className="lk-error-banner">
      <AlertTriangle size={16} />
      <span>{message}</span>
    </div>
  );
}

export function StatusBadge({ status }) {
  const active = Number(status) === 1;
  return (
    <span className={`lk-pill ${active ? "success" : "neutral"}`}>
      {active ? "Active" : "Pending review"}
    </span>
  );
}

export function SearchInput({ value, onChange, placeholder = "Search\u2026" }) {
  return (
    <div className="lk-search">
      <Search size={14} />
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
      />
    </div>
  );
}

export function EntityCell({ photo, name, sub, fallbackLetter }) {
  return (
    <div className="lk-cell-entity">
      {photo ? (
        <img src={photo} alt="" className="lk-thumb" onError={(e) => (e.target.style.visibility = "hidden")} />
      ) : (
        <div className="lk-thumb-fallback">{(fallbackLetter || name || "?").charAt(0).toUpperCase()}</div>
      )}
      <div>
        <strong>{name || "\u2014"}</strong>
        {sub && <span>{sub}</span>}
      </div>
    </div>
  );
}

export function StatusToggle({ active, busy, onChange }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={active}
      aria-label="Active status"
      title={active ? "Click to deactivate" : "Click to activate"}
      disabled={busy}
      onClick={onChange}
      style={{ display: "inline-flex", alignItems: "center", gap: 8, border: "none", background: "none", padding: 0, color: "inherit", cursor: busy ? "wait" : "pointer", opacity: busy ? 0.6 : 1 }}
    >
      <span style={{ position: "relative", width: 38, height: 22, borderRadius: 11, flexShrink: 0, background: active ? "#16a34a" : "#cbd5e1", transition: "background .2s" }}>
        <span style={{ position: "absolute", top: 3, left: active ? 19 : 3, width: 16, height: 16, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 3px rgba(0,0,0,.3)", transition: "left .2s" }} />
      </span>
      <span style={{ fontSize: 12, minWidth: 52, textAlign: "left" }}>{active ? "Active" : "Inactive"}</span>
    </button>
  );
}