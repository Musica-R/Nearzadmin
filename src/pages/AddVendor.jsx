import { useState, useEffect, useMemo } from "react";
import { Link } from "react-router-dom";
import {
  CheckCircle2,
  Check,
  X,
  Store,
  Sparkles,
  MapPin,
  ImagePlus,
  IndianRupee,
  User,
  Phone,
  Mail,
  MessageCircle,
  Tag,
  Briefcase,
  CalendarDays,
  Clock,
  Building2,
  Hash,
  Link2,
  Award,
  ListChecks,
  Menu,
  UploadCloud,
  Contact,
  Layers,
  GraduationCap,
  Users,
} from "lucide-react";
import api from "../api/client";
import { useAuth } from "../context/AuthContext";
import "../Style/AddVendor.css";

const TABS = [
  { key: "service", label: "Service Vendor", icon: Store },
  { key: "activity", label: "Activity Provider", icon: Sparkles },
  { key: "stall", label: "Nearby Stall", icon: MapPin },
  { key: "job", label: "Post a Job", icon: Briefcase },
  { key: "freelancer", label: "Student Entrepreneur", icon: GraduationCap },
];

// Student Entrepreneur (freelance work): POST to add a work (the list lives on the Student Entrepreneur page)
const API_BASE = "https://booking.mpdatahub.com/api";
const FREELANCER_WORKS_URL = `${API_BASE}/freelancer-works`;

// GET /freelancer-categories gives the live list (managed on the Freelancer Categories page);
// this list is only the fallback while it loads or if the request fails.
const FREELANCER_CATEGORIES_URL = `${API_BASE}/freelancer-categories`;
// A work now stores `category_id` (the API returns it with a `category` object), so each entry has an id.
const DEFAULT_WORK_CATEGORIES = [
  { id: 1, name: "Design & Posters" },
  { id: 2, name: "Website & App" },
  { id: 3, name: "Video & Photo" },
  { id: 4, name: "Writing" },
  { id: 5, name: "Marketing" },
  { id: 6, name: "Other" },
];

const todayISO = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local time

// Laravel-style answer -> readable error (first field error, else the message)
const readApiError = (data, status) => {
  const first = data?.errors ? Object.values(data.errors)?.[0]?.[0] : null;
  return first || data?.message || `Request failed (${status})`;
};

const postFreelancerWork = async (formData) => {
  const res = await fetch(FREELANCER_WORKS_URL, {
    method: "POST",
    headers: { Accept: "application/json" },
    body: formData,
  });
  const data = await res.json().catch(() => null);
  if (!res.ok || (data && data.status === false)) throw new Error(readApiError(data, res.status));
  return data;
};

const ACTIVITY_TYPES = ["Learning & Training", "Sports & Fitness"];

/* ---------------------------------------------------------------
   Which form(s) to show comes from the logged-in user's `type`
   (saved in localStorage as "thozhaa_user" / "lk_admin" at login),
   e.g. type: ["Home Services", "Activity"]
     Home Services -> Service Vendor form
     Activity      -> Activity Provider form
     jobs          -> Post a Job form
     nearbystall   -> Nearby Stall form
   Type names are matched loosely (case / spaces / symbols ignored).
=================================================================== */
const TYPE_TO_TAB = {
  homeservices: "service",
  activity: "activity",
  activities: "activity",
  learningtraining: "activity",
  sportsfitness: "activity",
  jobs: "job",
  job: "job",
  nearbystall: "stall",
  nearbystalls: "stall",
  nearstalls: "stall",
  stall: "stall",
  stalls: "stall",
};

// The type name sent to the backend for each form
const TAB_API_TYPE = {
  service: "Home Services",
  activity: "Activity",
  job: "jobs",
  stall: "nearbystall",
};

// user.type can be an array, a JSON string, or "A|B" / "A,B"
const normalizeTypes = (raw) => {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((t) => String(t).trim()).filter(Boolean);
  const text = String(raw).trim();
  if (text.startsWith("[")) {
    try {
      return normalizeTypes(JSON.parse(text));
    } catch {
      /* fall through to the plain split */
    }
  }
  return text
    .split(/[|,]/)
    .map((t) => t.trim())
    .filter(Boolean);
};

const readStoredUser = () => {
  try {
    return (
      JSON.parse(localStorage.getItem("thozhaa_user") || "null") ||
      JSON.parse(localStorage.getItem("lk_admin") || "null")
    );
  } catch {
    return null;
  }
};

// Logged-in user's id: prefer the live auth user, fall back to localStorage ("thozhaa_user")
const getUserId = (authUser) => {
  const u = authUser || readStoredUser();
  const id = u?.id ?? u?.user_id;
  return id != null && id !== "" ? id : null;
};

const tabKeysForTypes = (types) => {
  const keys = new Set();
  types.forEach((t) => {
    const key = TYPE_TO_TAB[String(t).toLowerCase().replace(/[^a-z0-9]/g, "")];
    if (key) keys.add(key);
  });
  return keys;
};

// No (known) type -> show every tab, so the page never ends up empty
// The Student Entrepreneur tab is always available, next to the tabs of the user's types
const tabsForTypes = (types) => {
  const keys = tabKeysForTypes(types);
  const tabs = TABS.filter((t) => t.key !== "freelancer" && keys.has(t.key));
  return tabs.length ? [...tabs, TABS.find((t) => t.key === "freelancer")] : TABS;
};

const HERO_COPY = {
  service: {
    title: "Add Service Vendor",
    sub: "Create a service vendor listing on behalf of a business.",
  },
  activity: {
    title: "Add Activity Provider",
    sub: "Create an activity / center listing.",
  },
  stall: {
    title: "Add Nearby Stall",
    sub: "Create a nearby stall listing.",
  },
  job: {
    title: "Add Job Listing",
    sub: "Create a job posting on behalf of a business.",
  },
  freelancer: {
    title: "Add Student Entrepreneur Work",
    sub: "Post a freelance work for student entrepreneurs. Posted works and their flow are on the Student Entrepreneur page.",
  },
};

const initialState = {
  type: "service",
  full_name: "",
  business_name: "",
  shop_center_name: "",
  shop_name: "",
  phone_number: "",
  whatsapp_number: "",
  category_id: "",
  subcategory_ids: [],
  subcategory_name: "",
  subcategory_custom_names: [],
  activity_type: "",
  activity_category_id: "",
  activity: "",
  experience: "",
  price: "",
  availability_type: "all_days",
  working_from: "09:00",
  working_to: "18:00",
  address_line1: "",
  address_line2: "",
  city_id: "",
  pincode: "",
  badge: "Verified",
  google_map_link: "",
  profile_photo: null,
  shop_photo: null,
  shop_photo2: null,
  shop_photo3: null,

  // Job fields
  company_name: "",
  job_title: "",
  job_email: "",
  job_mobile: "",
  job_logo: null,
  job_description: "",
  job_type: "",
  experience_min: "",
  experience_max: "",
  salary_min: "",
  salary_max: "",
  salary_type: "",
  location: "",
  work_mode: "",
  skills: "",
  qualification: "",
  vacancies: "",
  application_deadline: "",
  gender: "",
  shift: "",
  benefits: "",
  responsibilities: "",
  requirements: "",

  // Student Entrepreneur (freelance work)
  work_title: "",
  work_category: "1", // freelancer category id
  work_description: "",
  amount: "",
  deadline: "",
  work_image: null,
};

/* ---------------- Small building blocks ---------------- */

const Field = ({ icon: Icon, children }) => (
  <div className="av-field">
    <Icon size={15} className="av-field-icon" />
    {children}
  </div>
);

const SectionHeader = ({ index, icon: Icon, title, hint }) => (
  <div className="av-section-head">
    <span className="av-section-num">{index}</span>
    <span className="av-section-icon">
      <Icon size={15} />
    </span>
    <div>
      <p className="av-section-title">{title}</p>
      {hint && <p className="av-section-hint">{hint}</p>}
    </div>
  </div>
);

const FileField = ({ label, name, file, onChange, required, small }) => (
  <label className={`av-file-field ${small ? "av-file-field-sm" : ""}`}>
    <span className="av-label-text">
      {label} {required && <span className="req">*</span>}
    </span>
    <div className={`av-file-drop ${file ? "has-file" : ""}`}>
      <span className="av-file-drop-icon">
        {file ? <CheckCircle2 size={16} /> : <UploadCloud size={16} />}
      </span>
      <span className="av-file-drop-text">
        {file ? file.name : "Tap to upload — PNG or JPG"}
      </span>
      <input
        type="file"
        name={name}
        accept="image/jpeg,image/png,image/jpg"
        onChange={onChange}
        required={required}
      />
    </div>
  </label>
);

export default function AddVendor({ onMenu }) {
  // Logged-in user (id + type) — from AuthContext, falling back to localStorage
  const { admin } = useAuth();
  const currentUser = admin || readStoredUser();

  const allowedTypes = useMemo(() => normalizeTypes(currentUser?.type), [currentUser]);
  const visibleTabs = useMemo(() => tabsForTypes(allowedTypes), [allowedTypes]);

  const [form, setForm] = useState(() => ({ ...initialState, type: visibleTabs[0].key }));
  const [categories, setCategories] = useState([]);
  const [workCategories, setWorkCategories] = useState(DEFAULT_WORK_CATEGORIES);
  const [cities, setCities] = useState([]);
  const [activityCategories, setActivityCategories] = useState([]);
  const [activityCategoriesLoading, setActivityCategoriesLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    api
      .allCategories()
      .then((res) => setCategories(Array.isArray(res?.data) ? res.data : res || []))
      .catch(() => setCategories([]));
    api
      .cities()
      .then((res) => setCities(Array.isArray(res?.data) ? res.data : res || []))
      .catch(() => setCities([]));

    // Student Entrepreneur work categories (active ones only)
    const token = localStorage.getItem("lk_token");
    fetch(FREELANCER_CATEGORIES_URL, {
      headers: { Accept: "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    })
      .then((r) => r.json())
      .then((body) => {
        const list = Array.isArray(body?.data) ? body.data : Array.isArray(body?.data?.data) ? body.data.data : [];
        const items = list
          .filter((c) => String(c.status).toLowerCase() === "active" && c.name && c.id != null)
          .map((c) => ({ id: c.id, name: String(c.name) }));
        if (items.length) {
          setWorkCategories(items);
          setForm((prev) =>
            items.some((c) => String(c.id) === String(prev.work_category))
              ? prev
              : { ...prev, work_category: String(items[0].id) }
          );
        }
      })
      .catch(() => {});
  }, []);

  // If the allowed tabs change (e.g. user switched), make sure the active tab is valid
  useEffect(() => {
    if (!visibleTabs.some((t) => t.key === form.type)) {
      setForm((prev) => ({ ...initialState, type: visibleTabs[0].key, city_id: prev.city_id }));
    }
  }, [visibleTabs, form.type]);

  const homeServiceCategories = categories.filter((c) => c.type === "Home Services");

  const resetAll = () => {
    setForm({ ...initialState, type: visibleTabs[0].key });
    setActivityCategories([]);
    setSuccess(false);
    setError(null);
  };

  const handleTypeChange = (type) => {
    setForm((prev) => ({ ...initialState, type, city_id: prev.city_id }));
    setActivityCategories([]);
    setSuccess(false);
    setError(null);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === "category_id") {
      setForm((prev) => ({ ...prev, category_id: value, subcategory_ids: [] }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubcategoryToggle = (id) => {
    setForm((prev) => ({
      ...prev,
      subcategory_ids: prev.subcategory_ids.includes(id)
        ? prev.subcategory_ids.filter((i) => i !== id)
        : [...prev.subcategory_ids, id],
    }));
  };

  const handleAddCustomSubcategory = () => {
    const name = form.subcategory_name.trim();
    if (!name) return;
    setForm((prev) => ({
      ...prev,
      subcategory_custom_names: prev.subcategory_custom_names.includes(name)
        ? prev.subcategory_custom_names
        : [...prev.subcategory_custom_names, name],
      subcategory_name: "",
    }));
  };

  const handleCustomSubcategoryKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      handleAddCustomSubcategory();
    }
  };

  const handleRemoveCustomSubcategory = (name) => {
    setForm((prev) => ({
      ...prev,
      subcategory_custom_names: prev.subcategory_custom_names.filter((n) => n !== name),
    }));
  };

  const handleActivityTypeChange = (e) => {
    const type = e.target.value;
    setForm((prev) => ({ ...prev, activity_type: type, activity_category_id: "", activity: "" }));
    setActivityCategories([]);
    if (!type) return;
    setActivityCategoriesLoading(true);
    api
      .categoriesByType(type)
      .then((res) => setActivityCategories(Array.isArray(res?.data) ? res.data : res || []))
      .catch(() => setActivityCategories([]))
      .finally(() => setActivityCategoriesLoading(false));
  };

  const handleActivityCategoryChange = (e) => {
    const id = e.target.value;
    const selected = activityCategories.find((c) => String(c.id) === String(id));
    setForm((prev) => ({
      ...prev,
      activity_category_id: id,
      activity: selected ? selected.name : "",
    }));
  };

  const handleFileChange = (e) => {
    const { name, files } = e.target;
    setForm((prev) => ({ ...prev, [name]: files?.[0] || null }));
  };

  const buildFormData = () => {
    const fd = new FormData();

    // Logged-in user's id (from localStorage) goes with ALL four forms
    // (service / activity / stall / job), plus the type of the form being submitted.
    fd.append("user_id", getUserId(admin));

    // POST /freelancer-works has no `type` / `role` field, so it only gets its own fields below.
    if (form.type !== "freelancer") {
      fd.append("type", TAB_API_TYPE[form.type]);

      // Admin-created listings are always tagged role="admin" (backend accepts vendor|admin).
      fd.append("role", "admin");
    }

    if (form.type === "freelancer") {
      fd.append("work_title", form.work_title);
      // the API now keeps the category by id; the name is sent too so older backends still accept it
      fd.append("category_id", form.work_category);
      fd.append("category", workCategories.find((c) => String(c.id) === String(form.work_category))?.name || "");
      if (form.company_name) fd.append("company_name", form.company_name);
      fd.append("description", form.work_description);
      fd.append("amount", form.amount);
      fd.append("deadline", form.deadline);
      fd.append("whatsapp_number", form.whatsapp_number);
      if (form.work_image) fd.append("profile_image", form.work_image);
    }

    if (form.type === "service") {
      fd.append("full_name", form.full_name);
      fd.append("business_name", form.business_name);
      fd.append("phone_number", form.phone_number);
      fd.append("whatsapp_number", form.whatsapp_number);
      fd.append("category_id", form.category_id);
      form.subcategory_ids.forEach((id) => fd.append("subcategory_id[]", id));
      form.subcategory_custom_names.forEach((name) => fd.append("subcategory_name[]", name));
      fd.append("experience", form.experience);
      fd.append("price", form.price);
      fd.append("availability_type", form.availability_type);
      fd.append("working_from", `${form.working_from}:00`);
      fd.append("working_to", `${form.working_to}:00`);
      fd.append("address_line1", form.address_line1);
      fd.append("address_line2", form.address_line2);
      fd.append("city_id", form.city_id);
      fd.append("pincode", form.pincode);
      fd.append("google_map_link", form.google_map_link);
      if (form.profile_photo) fd.append("profile_photo", form.profile_photo);
    }

    if (form.type === "activity") {
      fd.append("full_name", form.full_name);
      fd.append("shop_center_name", form.shop_center_name);
      fd.append("phone_number", form.phone_number);
      fd.append("whatsapp_number", form.whatsapp_number);
      fd.append("category_id", form.activity_category_id);
      fd.append("experience", form.experience);
      fd.append("price", form.price);
      fd.append("availability_type", form.availability_type);
      fd.append("working_from", form.working_from);
      fd.append("working_to", form.working_to);
      fd.append("address_line1", form.address_line1);
      fd.append("address_line2", form.address_line2);
      fd.append("city_id", form.city_id);
      fd.append("pincode", form.pincode);
      fd.append("google_map_link", form.google_map_link);
      if (form.profile_photo) fd.append("profile_photo", form.profile_photo);
    }

    if (form.type === "stall") {
      fd.append("shop_name", form.shop_name);
      fd.append("phone_number", form.phone_number);
      fd.append("whatsapp_number", form.whatsapp_number);
      fd.append("badge", form.badge);
      fd.append("price", form.price);
      fd.append("address_line1", form.address_line1);
      fd.append("address_line2", form.address_line2);
      fd.append("city_id", form.city_id);
      fd.append("pincode", form.pincode);
      fd.append("google_map_link", form.google_map_link);
      fd.append("working_from", form.working_from);
      fd.append("working_to", form.working_to);
      if (form.shop_photo) fd.append("shop_photo", form.shop_photo);
      if (form.shop_photo2) fd.append("shop_photo2", form.shop_photo2);
      if (form.shop_photo3) fd.append("shop_photo3", form.shop_photo3);
    }

    if (form.type === "job") {
      fd.append("company_name", form.company_name);
      fd.append("job_title", form.job_title);
      fd.append("email", form.job_email);
      fd.append("mobile", form.job_mobile);
      if (form.job_logo) fd.append("logo", form.job_logo);
      fd.append("job_description", form.job_description);
      fd.append("job_type", form.job_type);
      if (form.experience_min !== "") fd.append("experience_min", form.experience_min);
      if (form.experience_max !== "") fd.append("experience_max", form.experience_max);
      if (form.salary_min !== "") fd.append("salary_min", form.salary_min);
      if (form.salary_max !== "") fd.append("salary_max", form.salary_max);
      fd.append("salary_type", form.salary_type);
      fd.append("location", form.location);
      fd.append("city_id", form.city_id);
      fd.append("work_mode", form.work_mode);
      fd.append("skills", form.skills);
      fd.append("qualification", form.qualification);
      if (form.vacancies !== "") fd.append("vacancies", form.vacancies);
      if (form.application_deadline) fd.append("application_deadline", form.application_deadline);
      fd.append("gender", form.gender);
      fd.append("shift", form.shift);
      fd.append("benefits", form.benefits);
      fd.append("responsibilities", form.responsibilities);
      fd.append("requirements", form.requirements);
      fd.append("google_map_link", form.google_map_link);
    }

    return fd;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (getUserId(admin) == null) {
      setError("Could not find your user id. Please log out and log in again.");
      return;
    }

    setLoading(true);
    try {
      if (form.type === "freelancer") {
        await postFreelancerWork(buildFormData());
      } else {
        await api.registerVendor(form.type, buildFormData());
      }
      setSuccess(true);
    } catch (err) {
      setError(err.message || "Registration failed");
    } finally {
      setLoading(false);
    }
  };

  const hero = HERO_COPY[form.type];
  const selectedCategory = homeServiceCategories.find(
    (c) => String(c.id) === String(form.category_id)
  );
  const isJob = form.type === "job";
  const isStall = form.type === "stall";
  const isFreelancer = form.type === "freelancer";

  return (
    <div className="av-page">
      <div className="av-topbar">
        {onMenu && (
          <button type="button" className="av-menu-btn" onClick={onMenu} aria-label="Open menu">
            <Menu size={20} />
          </button>
        )}
        <div>
          <h1 className="av-title">{hero.title}</h1>
          <p className="av-subtitle text-muted">{hero.sub}</p>
        </div>
      </div>

      {visibleTabs.length > 1 && (
        <div className="av-tabs" role="tablist">
          {visibleTabs.map(({ key, label, icon: Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={form.type === key}
              className={`av-tab ${form.type === key ? "active" : ""}`}
              onClick={() => handleTypeChange(key)}
            >
              <Icon size={16} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      )}

      {success ? (
        <div className="av-card av-success">
          <div className="av-success-icon">
            <CheckCircle2 size={34} />
          </div>
          <h3>{isJob ? "Job posted" : isFreelancer ? "Work posted" : "Listing created"}</h3>
          <p className="text-muted">
            {isJob
              ? "The job listing has been added successfully."
              : isFreelancer
              ? "The work has been added and is now open to student entrepreneurs."
              : "The listing has been added successfully."}
          </p>
          <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
            {isFreelancer && (
              <Link to="/student-entrepreneur" className="btn btn-ghost" style={{ textDecoration: "none" }}>
                View posted works
              </Link>
            )}
            <button type="button" className="btn btn-primary" onClick={resetAll}>
              Add another
            </button>
          </div>
        </div>
      ) : (
        <form className="av-card av-form" onSubmit={handleSubmit}>
          <div className="av-form-body">
            {isFreelancer ? (
              <>
                {/* -------- 01 Work details -------- */}
                <section className="av-section">
                  <SectionHeader
                    index="01"
                    icon={Briefcase}
                    title="Work details"
                    hint="What the student entrepreneur has to do"
                  />
                  <div className="av-grid">
                    <label className="av-span-2">
                      <span className="av-label-text">
                        Work Title <span className="req">*</span>
                      </span>
                      <Field icon={Briefcase}>
                        <input
                          name="work_title"
                          value={form.work_title}
                          onChange={handleChange}
                          required
                          maxLength={255}
                          placeholder="e.g. Diwali Poster Design"
                        />
                      </Field>
                    </label>

                    <label>
                      <span className="av-label-text">
                        Category <span className="req">*</span>
                      </span>
                      <Field icon={Tag}>
                        <select name="work_category" value={form.work_category} onChange={handleChange} required>
                          {workCategories.map((c) => (
                            <option key={c.id} value={String(c.id)}>
                              {c.name}
                            </option>
                          ))}
                        </select>
                      </Field>
                    </label>

                    <label>
                      <span className="av-label-text">Company Name</span>
                      <Field icon={Building2}>
                        <input
                          name="company_name"
                          value={form.company_name}
                          onChange={handleChange}
                          maxLength={255}
                          placeholder="e.g. ABC Jewellery Shop"
                        />
                      </Field>
                    </label>

                    <label className="av-span-2">
                      <span className="av-label-text">
                        Description <span className="req">*</span>
                      </span>
                      <textarea
                        className="av-textarea"
                        name="work_description"
                        value={form.work_description}
                        onChange={handleChange}
                        required
                        rows={4}
                        placeholder="Tell the freelancer exactly what you need: size, language, style, files you will share…"
                      />
                    </label>
                  </div>
                </section>

                {/* -------- 02 Amount, deadline & contact -------- */}
                <section className="av-section">
                  <SectionHeader
                    index="02"
                    icon={IndianRupee}
                    title="Amount, deadline & contact"
                    hint="Payment, due date and how to reach the owner"
                  />
                  <div className="av-grid">
                    <label>
                      <span className="av-label-text">
                        Amount (₹) <span className="req">*</span>
                      </span>
                      <Field icon={IndianRupee}>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          name="amount"
                          value={form.amount}
                          onChange={handleChange}
                          required
                          placeholder="e.g. 1000"
                        />
                      </Field>
                    </label>

                    <label>
                      <span className="av-label-text">
                        Deadline <span className="req">*</span>
                      </span>
                      <Field icon={CalendarDays}>
                        <input
                          type="date"
                          name="deadline"
                          min={todayISO()}
                          value={form.deadline}
                          onChange={handleChange}
                          required
                        />
                      </Field>
                    </label>

                    <label className="av-span-2">
                      <span className="av-label-text">
                        WhatsApp Number <span className="req">*</span>
                      </span>
                      <Field icon={MessageCircle}>
                        <input
                          name="whatsapp_number"
                          value={form.whatsapp_number}
                          onChange={handleChange}
                          required
                          maxLength={20}
                          inputMode="tel"
                          placeholder="e.g. 9876543210"
                        />
                      </Field>
                    </label>
                  </div>
                </section>

                {/* -------- 03 Image -------- */}
                <section className="av-section av-section-last">
                  <SectionHeader
                    index="03"
                    icon={ImagePlus}
                    title="Image"
                    hint="Optional company logo or work image"
                  />
                  <div className="av-grid">
                    <div className="av-span-2">
                      <FileField
                        label="Company Logo / Image (optional)"
                        name="work_image"
                        file={form.work_image}
                        onChange={handleFileChange}
                      />
                    </div>
                  </div>
                </section>
              </>
            ) : (
              <>
            {/* -------- 01 Basic details -------- */}
            <section className="av-section">
              <SectionHeader
                index="01"
                icon={Contact}
                title="Basic details"
                hint={
                  isJob
                    ? "Who applicants will see and contact"
                    : "Who the customer will be contacting"
                }
              />
              <div className="av-grid">
                {!isJob && !isStall && (
                  <label>
                    <span className="av-label-text">
                      Full Name <span className="req">*</span>
                    </span>
                    <Field icon={User}>
                      <input
                        name="full_name"
                        value={form.full_name}
                        onChange={handleChange}
                        required
                        placeholder="e.g. Kavin"
                      />
                    </Field>
                  </label>
                )}

                {!isJob && (
                  <label>
                    <span className="av-label-text">
                      Phone Number <span className="req">*</span>
                    </span>
                    <Field icon={Phone}>
                      <input
                        name="phone_number"
                        value={form.phone_number}
                        onChange={handleChange}
                        required
                        placeholder="9876543210"
                        inputMode="numeric"
                      />
                    </Field>
                  </label>
                )}

                {form.type === "service" && (
                  <label>
                    <span className="av-label-text">Business Name</span>
                    <Field icon={Store}>
                      <input
                        name="business_name"
                        value={form.business_name}
                        onChange={handleChange}
                        placeholder="e.g. Kavin Electronics"
                      />
                    </Field>
                  </label>
                )}

                {form.type === "activity" && (
                  <label>
                    <span className="av-label-text">Shop / Center Name</span>
                    <Field icon={Store}>
                      <input
                        name="shop_center_name"
                        value={form.shop_center_name}
                        onChange={handleChange}
                        placeholder="e.g. Sunrise Play Zone"
                      />
                    </Field>
                  </label>
                )}

                {isStall && (
                  <label>
                    <span className="av-label-text">
                      Shop Name <span className="req">*</span>
                    </span>
                    <Field icon={Store}>
                      <input
                        name="shop_name"
                        value={form.shop_name}
                        onChange={handleChange}
                        required
                        placeholder="e.g. Amma's Snacks Corner"
                      />
                    </Field>
                  </label>
                )}

                {!isJob && (
                  <label>
                    <span className="av-label-text">WhatsApp Number</span>
                    <Field icon={MessageCircle}>
                      <input
                        name="whatsapp_number"
                        value={form.whatsapp_number}
                        onChange={handleChange}
                        placeholder="9876543210"
                        inputMode="numeric"
                      />
                    </Field>
                  </label>
                )}

                {isJob && (
                  <>
                    <label>
                      <span className="av-label-text">
                        Company Name <span className="req">*</span>
                      </span>
                      <Field icon={Building2}>
                        <input
                          name="company_name"
                          value={form.company_name}
                          onChange={handleChange}
                          required
                          placeholder="e.g. Kavin Electronics"
                        />
                      </Field>
                    </label>
                    <label>
                      <span className="av-label-text">
                        Job Title <span className="req">*</span>
                      </span>
                      <Field icon={Briefcase}>
                        <input
                          name="job_title"
                          value={form.job_title}
                          onChange={handleChange}
                          required
                          placeholder="e.g. Sales Executive"
                        />
                      </Field>
                    </label>
                    <label>
                      <span className="av-label-text">Email</span>
                      <Field icon={Mail}>
                        <input
                          type="email"
                          name="job_email"
                          value={form.job_email}
                          onChange={handleChange}
                          placeholder="e.g. hr@company.com"
                        />
                      </Field>
                    </label>
                    <label>
                      <span className="av-label-text">Mobile Number</span>
                      <Field icon={Phone}>
                        <input
                          name="job_mobile"
                          value={form.job_mobile}
                          onChange={handleChange}
                          placeholder="9876543210"
                          inputMode="numeric"
                        />
                      </Field>
                    </label>
                  </>
                )}
              </div>
            </section>

            {/* -------- 02 Category / classification -------- */}
            {!isJob && (
              <section className="av-section">
                <SectionHeader
                  index="02"
                  icon={Layers}
                  title={
                    form.type === "service"
                      ? "Category"
                      : form.type === "activity"
                      ? "Activity"
                      : "Badge"
                  }
                  hint={
                    form.type === "service"
                      ? "What this vendor offers, and any specialities"
                      : form.type === "activity"
                      ? "The type and specific activity offered"
                      : "How this stall appears to shoppers"
                  }
                />
                <div className="av-grid">
                  {form.type === "service" && (
                    <>
                      <label>
                        <span className="av-label-text">
                          Category <span className="req">*</span>
                        </span>
                        <Field icon={Tag}>
                          <select name="category_id" value={form.category_id} onChange={handleChange} required>
                            <option value="">Select category</option>
                            {homeServiceCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </label>

                      <label className="av-span-2">
                        <span className="av-label-text">Sub-category</span>
                        {!form.category_id && <p className="av-hint">Select a category first</p>}
                        {selectedCategory?.sub_categories?.length > 0 && (
                          <div className="av-subcat-rows">
                            {selectedCategory.sub_categories.map((sub) => {
                              const active = form.subcategory_ids.includes(sub.id);
                              return (
                                <label key={sub.id} className={`av-subcat-row ${active ? "active" : ""}`}>
                                  <input
                                    type="checkbox"
                                    checked={active}
                                    onChange={() => handleSubcategoryToggle(sub.id)}
                                  />
                                  <span className="av-subcat-tick">{active && <Check size={12} />}</span>
                                  <span className="av-subcat-row-label">{sub.name}</span>
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </label>

                      <label className="av-span-2">
                        <span className="av-label-text">Sub-category not listed? Type it here</span>
                        <Field icon={Tag}>
                          <input
                            name="subcategory_name"
                            value={form.subcategory_name}
                            onChange={handleChange}
                            onKeyDown={handleCustomSubcategoryKeyDown}
                            placeholder="e.g. Aquarium Cleaning — press Enter to add"
                          />
                          <button type="button" className="av-tag-add-btn" onClick={handleAddCustomSubcategory}>
                            Add
                          </button>
                        </Field>
                        {form.subcategory_custom_names.length > 0 && (
                          <div className="av-tag-list">
                            {form.subcategory_custom_names.map((name) => (
                              <span key={name} className="av-tag">
                                {name}
                                <button
                                  type="button"
                                  onClick={() => handleRemoveCustomSubcategory(name)}
                                  aria-label={`Remove ${name}`}
                                >
                                  <X size={12} />
                                </button>
                              </span>
                            ))}
                          </div>
                        )}
                      </label>
                    </>
                  )}

                  {form.type === "activity" && (
                    <>
                      <label>
                        <span className="av-label-text">
                          Activity Type <span className="req">*</span>
                        </span>
                        <Field icon={Sparkles}>
                          <select name="activity_type" value={form.activity_type} onChange={handleActivityTypeChange} required>
                            <option value="">Select activity type</option>
                            {ACTIVITY_TYPES.map((t) => (
                              <option key={t} value={t}>
                                {t}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </label>
                      <label>
                        <span className="av-label-text">
                          Activity <span className="req">*</span>
                        </span>
                        <Field icon={ListChecks}>
                          <select
                            name="activity_category_id"
                            value={form.activity_category_id}
                            onChange={handleActivityCategoryChange}
                            required
                            disabled={!form.activity_type || activityCategoriesLoading}
                          >
                            <option value="">
                              {!form.activity_type
                                ? "Select activity type first"
                                : activityCategoriesLoading
                                ? "Loading..."
                                : "Select activity"}
                            </option>
                            {activityCategories.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </label>
                    </>
                  )}

                  {isStall && (
                    <label>
                      <span className="av-label-text">Badge</span>
                      <Field icon={Award}>
                        <select name="badge" value={form.badge} onChange={handleChange}>
                          <option value="Verified">Verified</option>
                          <option value="Popular">Popular</option>
                          <option value="New">New</option>
                        </select>
                      </Field>
                    </label>
                  )}
                </div>
              </section>
            )}

            {/* -------- Job details -------- */}
            {isJob && (
              <section className="av-section">
                <SectionHeader
                  index="02"
                  icon={Briefcase}
                  title="Job details"
                  hint="Role type, experience, salary and other requirements"
                />
                <div className="av-grid">
                  <label>
                    <span className="av-label-text">
                      Job Type <span className="req">*</span>
                    </span>
                    <Field icon={Tag}>
                      <select name="job_type" value={form.job_type} onChange={handleChange} required>
                        <option value="">Select job type</option>
                        <option value="Full-time">Full-time</option>
                        <option value="Part-time">Part-time</option>
                        <option value="Internship">Internship</option>
                        <option value="Contract">Contract</option>
                        <option value="Freelance">Freelance</option>
                      </select>
                    </Field>
                  </label>
                  <label>
                    <span className="av-label-text">Work Mode</span>
                    <Field icon={MapPin}>
                      <select name="work_mode" value={form.work_mode} onChange={handleChange}>
                        <option value="">Select work mode</option>
                        <option value="On-site">On-site</option>
                        <option value="Remote">Remote</option>
                        <option value="Hybrid">Hybrid</option>
                      </select>
                    </Field>
                  </label>

                  <label>
                    <span className="av-label-text">Experience Min (years)</span>
                    <Field icon={Briefcase}>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        name="experience_min"
                        value={form.experience_min}
                        onChange={handleChange}
                        placeholder="e.g. 1"
                      />
                    </Field>
                  </label>
                  <label>
                    <span className="av-label-text">Experience Max (years)</span>
                    <Field icon={Briefcase}>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        name="experience_max"
                        value={form.experience_max}
                        onChange={handleChange}
                        placeholder="e.g. 5"
                      />
                    </Field>
                  </label>

                  <label>
                    <span className="av-label-text">Salary Min</span>
                    <Field icon={IndianRupee}>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        name="salary_min"
                        value={form.salary_min}
                        onChange={handleChange}
                        placeholder="e.g. 15000"
                      />
                    </Field>
                  </label>
                  <label>
                    <span className="av-label-text">Salary Max</span>
                    <Field icon={IndianRupee}>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        name="salary_max"
                        value={form.salary_max}
                        onChange={handleChange}
                        placeholder="e.g. 25000"
                      />
                    </Field>
                  </label>

                  <label>
                    <span className="av-label-text">Salary Type</span>
                    <Field icon={IndianRupee}>
                      <select name="salary_type" value={form.salary_type} onChange={handleChange}>
                        <option value="">Select salary type</option>
                        <option value="Monthly">Monthly</option>
                        <option value="Yearly">Yearly</option>
                        <option value="Hourly">Hourly</option>
                        <option value="Negotiable">Negotiable</option>
                      </select>
                    </Field>
                  </label>
                  <label>
                    <span className="av-label-text">Qualification</span>
                    <Field icon={GraduationCap}>
                      <input
                        name="qualification"
                        value={form.qualification}
                        onChange={handleChange}
                        placeholder="e.g. Any Degree"
                      />
                    </Field>
                  </label>

                  <label>
                    <span className="av-label-text">Skills</span>
                    <Field icon={Tag}>
                      <input
                        name="skills"
                        value={form.skills}
                        onChange={handleChange}
                        placeholder="e.g. Communication, MS Excel"
                      />
                    </Field>
                  </label>
                  <label>
                    <span className="av-label-text">Vacancies</span>
                    <Field icon={Users}>
                      <input
                        type="number"
                        min="1"
                        step="1"
                        name="vacancies"
                        value={form.vacancies}
                        onChange={handleChange}
                        placeholder="e.g. 2"
                      />
                    </Field>
                  </label>

                  <label>
                    <span className="av-label-text">Application Deadline</span>
                    <Field icon={CalendarDays}>
                      <input
                        type="date"
                        name="application_deadline"
                        value={form.application_deadline}
                        onChange={handleChange}
                      />
                    </Field>
                  </label>
                  <label>
                    <span className="av-label-text">Gender Preference</span>
                    <Field icon={User}>
                      <select name="gender" value={form.gender} onChange={handleChange}>
                        <option value="">Any</option>
                        <option value="Male">Male</option>
                        <option value="Female">Female</option>
                      </select>
                    </Field>
                  </label>

                  <label>
                    <span className="av-label-text">Shift</span>
                    <Field icon={Clock}>
                      <select name="shift" value={form.shift} onChange={handleChange}>
                        <option value="">Select shift</option>
                        <option value="Day">Day</option>
                        <option value="Night">Night</option>
                        <option value="Rotational">Rotational</option>
                      </select>
                    </Field>
                  </label>
                </div>
              </section>
            )}

            {/* -------- 03 Pricing, experience & availability / Job description -------- */}
            {!isJob ? (
              <section className="av-section">
                <SectionHeader
                  index="03"
                  icon={CalendarDays}
                  title="Pricing & availability"
                  hint="Starting price and when customers can reach them"
                />
                <div className="av-grid">
                  {!isStall && (
                    <label>
                      <span className="av-label-text">Experience</span>
                      <Field icon={Briefcase}>
                        <input
                          name="experience"
                          value={form.experience}
                          onChange={handleChange}
                          placeholder={form.type === "service" ? "e.g. 5 Years" : "e.g. 3 Years"}
                        />
                      </Field>
                    </label>
                  )}
                  <label>
                    <span className="av-label-text">
                      Price (starting from) <span className="req">*</span>
                    </span>
                    <Field icon={IndianRupee}>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        name="price"
                        value={form.price}
                        onChange={handleChange}
                        required
                        placeholder={isStall ? "e.g. 49" : "e.g. 299"}
                      />
                    </Field>
                  </label>

                  {!isStall && (
                    <label>
                      <span className="av-label-text">Availability</span>
                      <Field icon={CalendarDays}>
                        <select name="availability_type" value={form.availability_type} onChange={handleChange}>
                          <option value="all_days">All Days</option>
                          <option value="weekdays">Weekdays Only</option>
                          <option value="weekends">Weekends Only</option>
                        </select>
                      </Field>
                    </label>
                  )}

                  <label>
                    <span className="av-label-text">Working From</span>
                    <Field icon={Clock}>
                      <input type="time" name="working_from" value={form.working_from} onChange={handleChange} />
                    </Field>
                  </label>
                  <label>
                    <span className="av-label-text">Working To</span>
                    <Field icon={Clock}>
                      <input type="time" name="working_to" value={form.working_to} onChange={handleChange} />
                    </Field>
                  </label>
                </div>
              </section>
            ) : (
              <section className="av-section">
                <SectionHeader
                  index="03"
                  icon={ListChecks}
                  title="Description & requirements"
                  hint="Role details, benefits and what the candidate needs"
                />
                <div className="av-grid">
                  <label className="av-span-2">
                    <span className="av-label-text">
                      Job Description <span className="req">*</span>
                    </span>
                    <textarea
                      className="av-textarea"
                      name="job_description"
                      value={form.job_description}
                      onChange={handleChange}
                      required
                      rows={4}
                      placeholder="Describe the role, day-to-day tasks, etc."
                    />
                  </label>
                  <label className="av-span-2">
                    <span className="av-label-text">Benefits</span>
                    <textarea
                      className="av-textarea"
                      name="benefits"
                      value={form.benefits}
                      onChange={handleChange}
                      rows={3}
                      placeholder="e.g. PF, Health Insurance, Incentives"
                    />
                  </label>
                  <label className="av-span-2">
                    <span className="av-label-text">Responsibilities</span>
                    <textarea
                      className="av-textarea"
                      name="responsibilities"
                      value={form.responsibilities}
                      onChange={handleChange}
                      rows={3}
                      placeholder="Key responsibilities for this role"
                    />
                  </label>
                  <label className="av-span-2">
                    <span className="av-label-text">Requirements</span>
                    <textarea
                      className="av-textarea"
                      name="requirements"
                      value={form.requirements}
                      onChange={handleChange}
                      rows={3}
                      placeholder="Must-have requirements for applicants"
                    />
                  </label>
                </div>
              </section>
            )}

            {/* -------- 04 Location -------- */}
            <section className="av-section">
              <SectionHeader
                index="04"
                icon={MapPin}
                title="Location"
                hint={
                  isJob
                    ? "Where the role is based"
                    : "Where customers will find or visit this listing"
                }
              />
              <div className="av-grid">
                <label className="av-span-2">
                  <span className="av-label-text">
                    {isJob ? "Location" : "Address Line"} <span className="req">*</span>
                  </span>
                  <Field icon={MapPin}>
                    <input
                      name={isJob ? "location" : "address_line1"}
                      value={isJob ? form.location : form.address_line1}
                      onChange={handleChange}
                      required
                      placeholder={isJob ? "e.g. Anna Nagar, Chennai" : "Address"}
                    />
                  </Field>
                </label>

                <label>
                  <span className="av-label-text">
                    City <span className="req">*</span>
                  </span>
                  <Field icon={Building2}>
                    <select name="city_id" value={form.city_id} onChange={handleChange} required>
                      <option value="">Select city</option>
                      {cities.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                </label>

                {!isJob && (
                  <label>
                    <span className="av-label-text">
                      Pincode <span className="req">*</span>
                    </span>
                    <Field icon={Hash}>
                      <input
                        name="pincode"
                        value={form.pincode}
                        onChange={handleChange}
                        required
                        placeholder="637102"
                        inputMode="numeric"
                      />
                    </Field>
                  </label>
                )}

                <label className="av-span-2">
                  <span className="av-label-text">Google Map Link</span>
                  <Field icon={Link2}>
                    <input
                      name="google_map_link"
                      value={form.google_map_link}
                      onChange={handleChange}
                      placeholder="https://maps.google.com/..."
                    />
                  </Field>
                </label>
              </div>
            </section>

            {/* -------- 05 Media -------- */}
            <section className="av-section av-section-last">
              <SectionHeader
                index="05"
                icon={ImagePlus}
                title="Photos"
                hint={
                  isJob
                    ? "Optional company logo"
                    : isStall
                    ? "At least one clear photo of the stall"
                    : "Optional, but builds customer trust"
                }
              />
              <div className="av-grid">
                {!isStall && !isJob && (
                  <div className="av-span-2">
                    <FileField
                      label="Profile Photo (optional)"
                      name="profile_photo"
                      file={form.profile_photo}
                      onChange={handleFileChange}
                    />
                  </div>
                )}

                {isJob && (
                  <div className="av-span-2">
                    <FileField
                      label="Company Logo (optional)"
                      name="job_logo"
                      file={form.job_logo}
                      onChange={handleFileChange}
                    />
                  </div>
                )}

                {isStall && (
                  <>
                    <FileField
                      label="Shop Photo"
                      name="shop_photo"
                      file={form.shop_photo}
                      onChange={handleFileChange}
                      required
                      small
                    />
                    <FileField
                      label="Shop Photo 2 (optional)"
                      name="shop_photo2"
                      file={form.shop_photo2}
                      onChange={handleFileChange}
                      small
                    />
                    <div className="av-span-2">
                      <FileField
                        label="Shop Photo 3 (optional)"
                        name="shop_photo3"
                        file={form.shop_photo3}
                        onChange={handleFileChange}
                        small
                      />
                    </div>
                  </>
                )}
              </div>
            </section>
              </>
            )}

            {error && <p className="av-error">{error}</p>}

            <div className="av-actions">
              <button type="button" className="btn btn-ghost" onClick={resetAll} disabled={loading}>
                Reset
              </button>
              <button type="submit" className="btn btn-primary av-submit" disabled={loading}>
                {loading ? "Submitting…" : isJob ? "Post Job" : isFreelancer ? "Post Work" : "Create Listing"}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
}