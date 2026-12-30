import { useCallback, useEffect, useMemo, useState } from "react";
import {
  LifeBuoy,
  Clock,
  CheckCircle2,
  Eye,
  MessageCircle,
  Phone,
  Mail,
  User,
  Briefcase,
  CalendarDays,
  X,
  ChevronLeft,
  ChevronRight,
  Trash2,
} from "lucide-react";
import Topbar from "../components/Topbar";
import { Loader, EmptyState, ErrorBanner, SearchInput, EntityCell } from "../components/Common";
// Same "lk-" classes as Job List / Student Entrepreneur, plus this page's own layout file
import "../Style/NearStalls.css";
import "../Style/Vendors.css";
import "../Style/FreelancerIssues.css";

/* ------------------------------------------------------------------ */
/* API   GET /ticket/list    (issues raised on freelancer works)       */
/*       POST /tickets/delete { ticket_id }                            */
/* ------------------------------------------------------------------ */

const API_BASE = "https://booking.mpdatahub.com/api";
const PER_PAGE = 10;

const getJson = async (path) => {
  const token = localStorage.getItem("lk_token");
  const res = await fetch(`${API_BASE}${path}`, {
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

// { data: [...] } | { data: { data: [...] } } | [...]
const listFrom = (body) => {
  const d = body?.data ?? body;
  if (Array.isArray(d)) return d;
  if (Array.isArray(d?.data)) return d.data;
  return [];
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const formatDate = (d) => {
  if (!d) return "\u2014";
  try {
    return new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
  } catch {
    return "\u2014";
  }
};

const formatDateTime = (d) => {
  if (!d) return "\u2014";
  try {
    return new Date(d).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "\u2014";
  }
};

const capitalize = (v) => {
  const t = String(v || "").trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1).toLowerCase() : "\u2014";
};

const waLink = (num) => {
  const digits = String(num || "").replace(/\D/g, "");
  if (!digits) return "";
  return `https://wa.me/${digits.length === 10 ? `91${digits}` : digits.replace(/^0+/, "")}`;
};

// "[Work #4: Edit 2 Instagram reels] I have a problem" -> { workId, workTitle, message }
const parseIssue = (text) => {
  const raw = String(text || "").trim();
  const m = raw.match(/^\[Work\s*#?(\d+)\s*:?\s*([^\]]*)\]\s*([\s\S]*)$/i);
  if (!m) return { workId: null, workTitle: "", message: raw };
  return { workId: m[1], workTitle: m[2].trim(), message: m[3].trim() };
};

const statusTone = (status) => {
  const s = String(status || "").toLowerCase();
  if (["resolved", "closed", "completed", "done", "solved"].includes(s)) return "done";
  if (["pending", "open", "new"].includes(s)) return "pending";
  if (["in_progress", "in progress", "processing", "working"].includes(s)) return "progress";
  return "other";
};

const statusLabel = (status) => capitalize(String(status || "pending").replace(/_/g, " "));

const normalize = (t) => {
  const issue = parseIssue(t.description);
  return {
    ...t,
    issue,
    raisedBy: t.user_details || {},
    freelancer: t.freelancer_details || {},
  };
};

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

function StatusPill({ status }) {
  return <span className={`fi-status fi-status--${statusTone(status)}`}>{statusLabel(status)}</span>;
}

function PersonCard({ title, person, icon }) {
  const wa = waLink(person.mobile_number);
  return (
    <div className="fi-person">
      <span className="lk-vdetail__section-label">{title}</span>
      <div className="fi-person__body">
        <div className="lk-thumb-fallback">{String(person.name || "?").charAt(0).toUpperCase()}</div>
        <div className="fi-person__info">
          <strong>
            {person.name || "\u2014"} {person.role && <span className="lk-pill neutral">{capitalize(person.role)}</span>}
          </strong>
          {person.email && (
            <a href={`mailto:${person.email}`}>
              <Mail size={12} /> {person.email}
            </a>
          )}
          {person.mobile_number && (
            <a href={`tel:${person.mobile_number}`}>
              <Phone size={12} /> {person.mobile_number}
            </a>
          )}
        </div>
        {wa && (
          <a className="lk-icon-btn link" href={wa} target="_blank" rel="noreferrer" title={`WhatsApp ${person.name || ""}`}>
            <MessageCircle size={15} />
          </a>
        )}
      </div>
      <span className="fi-person__icon" aria-hidden="true">
        {icon}
      </span>
    </div>
  );
}

function IssueModal({ ticket, onClose }) {
  if (!ticket) return null;
  const { issue } = ticket;
  return (
    <div className="lk-modal-overlay" onClick={onClose}>
      <div className="lk-vdetail fi-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <button className="lk-vdetail__close" onClick={onClose} title="Close">
          <X size={18} />
        </button>

        <div className="lk-vdetail__header">
          <div className="lk-vdetail__photo lk-vdetail__photo--fallback">
            <LifeBuoy size={26} />
          </div>
          <div className="lk-vdetail__heading">
            <h2>Issue #{ticket.id}</h2>
            <p className="lk-vdetail__subname">{ticket.name || "No subject"}</p>
            <div className="lk-vdetail__badges">
              <StatusPill status={ticket.status} />
            </div>
          </div>
        </div>

        <div className="lk-vdetail__grid">
          <div className="lk-vdetail__card">
            <span className="lk-vdetail__card-label">Raised on</span>
            <span className="lk-vdetail__card-value">{formatDateTime(ticket.created_at)}</span>
          </div>
          <div className="lk-vdetail__card">
            <span className="lk-vdetail__card-label">Last updated</span>
            <span className="lk-vdetail__card-value">{formatDateTime(ticket.updated_at)}</span>
          </div>
          <div className="lk-vdetail__card">
            <span className="lk-vdetail__card-label">Work</span>
            <span className="lk-vdetail__card-value">{issue.workId ? `#${issue.workId}` : "\u2014"}</span>
            {issue.workTitle && <span className="lk-vdetail__card-sub">{issue.workTitle}</span>}
          </div>
          <div className="lk-vdetail__card">
            <span className="lk-vdetail__card-label">Status</span>
            <span className="lk-vdetail__card-value">{statusLabel(ticket.status)}</span>
          </div>
        </div>

        <div className="lk-vdetail__section">
          <span className="lk-vdetail__section-label">Issue</span>
          <p className="lk-vdetail__address" style={{ whiteSpace: "pre-wrap" }}>
            {issue.message || "\u2014"}
          </p>
        </div>

        <div className="lk-vdetail__section">
          <PersonCard title="Raised by" person={ticket.raisedBy} icon={<User size={14} />} />
        </div>
        <div className="lk-vdetail__section">
          <PersonCard title="Freelancer" person={ticket.freelancer} icon={<Briefcase size={14} />} />
        </div>
      </div>
    </div>
  );
}

// POST /tickets/delete  { ticket_id }
function DeleteModal({ ticket, onClose, onDeleted }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const remove = async () => {
    setDeleting(true);
    setError("");
    try {
      await postJson("/tickets/delete", { ticket_id: Number(ticket.id) });
      onDeleted(ticket.id);
    } catch (e) {
      setError(e.message || "Couldn't delete the issue.");
      setDeleting(false);
    }
  };

  return (
    <div className="lk-modal-overlay" onClick={() => !deleting && onClose()}>
      <div className="lk-modal" role="dialog" aria-modal="true" onClick={(e) => e.stopPropagation()}>
        <h3>Delete issue #{ticket.id}?</h3>
        <p>The issue raised by {ticket.raisedBy.name || "this user"} will be permanently deleted.</p>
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

export default function FreelancerIssues({ onMenu }) {
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [viewId, setViewId] = useState(null);
  const [deleteTicket, setDeleteTicket] = useState(null);

  const load = useCallback(async (isRefresh) => {
    isRefresh ? setRefreshing(true) : setLoading(true);
    setError("");
    try {
      setTickets(listFrom(await getJson("/ticket/list")).map(normalize));
    } catch (e) {
      setError(e.message || "Couldn't load the freelancer issues.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load(false);
  }, [load]);

  const stats = useMemo(() => {
    const tones = tickets.map((t) => statusTone(t.status));
    return {
      total: tickets.length,
      pending: tones.filter((t) => t === "pending").length,
      progress: tones.filter((t) => t === "progress").length,
      done: tones.filter((t) => t === "done").length,
    };
  }, [tickets]);

  // filter chips: All + every status that exists
  const filters = useMemo(() => {
    const seen = [];
    tickets.forEach((t) => {
      const s = String(t.status || "pending").toLowerCase();
      if (!seen.includes(s)) seen.push(s);
    });
    return [["all", "All"], ...seen.map((s) => [s, statusLabel(s)])];
  }, [tickets]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return tickets
      .filter((t) => {
        if (filter !== "all" && String(t.status || "pending").toLowerCase() !== filter) return false;
        if (!q) return true;
        return [
          t.id,
          t.name,
          t.issue.message,
          t.issue.workTitle,
          t.issue.workId,
          t.raisedBy.name,
          t.raisedBy.email,
          t.raisedBy.mobile_number,
          t.freelancer.name,
          t.freelancer.email,
          t.freelancer.mobile_number,
        ].some((v) => String(v ?? "").toLowerCase().includes(q));
      })
      .sort((a, b) => Number(b.id) - Number(a.id));
  }, [tickets, query, filter]);

  // back to page 1 when the search or filter changes
  useEffect(() => {
    setPage(1);
  }, [query, filter]);

  const total = visible.length;
  const lastPage = Math.max(1, Math.ceil(total / PER_PAGE));
  const currentPage = Math.min(page, lastPage);
  const pageRows = visible.slice((currentPage - 1) * PER_PAGE, currentPage * PER_PAGE);
  const rangeFrom = total === 0 ? 0 : (currentPage - 1) * PER_PAGE + 1;
  const rangeTo = Math.min(currentPage * PER_PAGE, total);

  const viewTicket = tickets.find((t) => t.id === viewId) || null;

  return (
    <>
      <Topbar
        title="Freelancer Issues"
        subtitle="Problems raised by users on freelancer works"
        onMenu={onMenu}
        onRefresh={() => load(true)}
        refreshing={refreshing}
      />

      <div className="lk-content">
        <ErrorBanner message={error} />

        <div className="lk-stats-grid fi-stats">
          <StatCard tone="violet" icon={<LifeBuoy size={20} />} label="Total Issues" value={stats.total} sub="All raised issues" />
          <StatCard tone="indigo" icon={<Clock size={20} />} label="Pending" value={stats.pending} sub="Waiting for action" />
          <StatCard tone="rose" icon={<Briefcase size={20} />} label="In Progress" value={stats.progress} sub="Being handled" />
          <StatCard tone="violet" icon={<CheckCircle2 size={20} />} label="Resolved" value={stats.done} sub="Closed issues" />
        </div>

        <div className="lk-panel">
          <div className="lk-panel__head fi-head">
            <div>
              <h2>All issues</h2>
              <div className="lk-panel__head-sub">
                {total} of {tickets.length} shown
              </div>
            </div>
            <div className="lk-panel__head-actions fi-head-actions">
              <SearchInput value={query} onChange={setQuery} placeholder={"Search issue, user, freelancer\u2026"} />
            </div>
          </div>

          <div className="fi-chips">
            {filters.map(([key, label]) => (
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

          {loading ? (
            <Loader />
          ) : total === 0 ? (
            <EmptyState message={tickets.length ? "No issues match your search." : "No issue has been raised yet."} />
          ) : (
            <div className="lk-table-wrap fi-wrap">
              <table className="lk-table fi-table">
                <thead>
                  <tr>
                    <th>Issue</th>
                    <th className="fi-text">Problem</th>
                    <th>Raised by</th>
                    <th>Freelancer</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th className="fi-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {pageRows.map((t) => {
                    const wa = waLink(t.raisedBy.mobile_number);
                    return (
                      <tr key={t.id}>
                        <td data-label="Issue">
                          <span className="fi-ticket">
                            <strong>#{t.id}</strong>
                            <span>{t.name || "No subject"}</span>
                          </span>
                        </td>
                        <td className="fi-text" data-label="Problem">
                          <div className="fi-problem">
                            {t.issue.workId && (
                              <span className="lk-pill neutral fi-work">
                                Work #{t.issue.workId}
                                {t.issue.workTitle ? ` \u00b7 ${t.issue.workTitle}` : ""}
                              </span>
                            )}
                            <p>{t.issue.message || "\u2014"}</p>
                          </div>
                        </td>
                        <td data-label="Raised by">
                          <EntityCell
                            name={t.raisedBy.name || "\u2014"}
                            sub={t.raisedBy.mobile_number || t.raisedBy.email || ""}
                          />
                        </td>
                        <td data-label="Freelancer">
                          <EntityCell
                            name={t.freelancer.name || "\u2014"}
                            sub={t.freelancer.mobile_number || t.freelancer.email || ""}
                          />
                        </td>
                        <td data-label="Date">
                          <span className="fi-cell">
                            <CalendarDays size={13} /> {formatDate(t.created_at)}
                          </span>
                        </td>
                        <td data-label="Status">
                          <StatusPill status={t.status} />
                        </td>
                        <td className="fi-right" data-label="Actions">
                          <div className="lk-row-actions">
                            <button className="lk-icon-btn link" title="View issue" onClick={() => setViewId(t.id)}>
                              <Eye size={15} />
                            </button>
                            <button
                              className="lk-icon-btn link"
                              title="Delete issue"
                              style={{ color: "#dc2626" }}
                              onClick={() => setDeleteTicket(t)}
                            >
                              <Trash2 size={15} />
                            </button>
                            {wa && (
                              <a className="lk-icon-btn link" title="WhatsApp the user" href={wa} target="_blank" rel="noreferrer">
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
          )}

          {!loading && (
            <div className="lk-pagination fi-pagination">
              <span className="lk-pagination__showing">
                Showing {rangeFrom} to {rangeTo} of {total} issues
              </span>
              <div className="lk-pagination__controls">
                <button
                  className="lk-pagination__arrow"
                  onClick={() => setPage(currentPage - 1)}
                  disabled={currentPage <= 1 || refreshing}
                >
                  <ChevronLeft size={16} />
                </button>
                <span className="lk-pagination__pagebtn">{currentPage}</span>
                <button
                  className="lk-pagination__arrow"
                  onClick={() => setPage(currentPage + 1)}
                  disabled={currentPage >= lastPage || refreshing}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <IssueModal ticket={viewTicket} onClose={() => setViewId(null)} />

      {deleteTicket && (
        <DeleteModal
          ticket={deleteTicket}
          onClose={() => setDeleteTicket(null)}
          onDeleted={(id) => {
            setTickets((prev) => prev.filter((t) => t.id !== id));
            setDeleteTicket(null);
          }}
        />
      )}
    </>
  );
}