// Shared helpers for the landlord pages: axios instance, formatters and the
// route a backend activity link maps to.
import axios from "axios";

// Single source of truth for the API root (VITE_BASE_URL, else dev/prod default).
export const API_BASE =
	import.meta.env.VITE_BASE_URL ??
	(import.meta.env.MODE === "development"
		? "http://localhost:3000"
		: "https://api.seekapp.uk");

// Gmail / Outlook connections. Providers the API reports as unavailable still show "Coming soon".
export const EMAIL_CONNECTORS_ENABLED = true;

export const api = axios.create({ baseURL: API_BASE, withCredentials: true });

// The access token lasts 15 minutes: on the first 401 refresh it once (shared
// across parallel requests) and replay the request.
let refreshing = null;
// Also used by the generated fetch client (main.tsx). A refused refresh means the session is
// gone: UserContext listens for "seek:session-expired" and signs out locally.
export const refreshSession = () =>
	(refreshing ??= axios
		.post(`${API_BASE}/auth/refresh`, {}, { withCredentials: true })
		.catch(async err => {
			if (![401, 403].includes(err.response?.status)) throw err;
			// Another tab may have rotated the token first: if the cookie is valid, the session is alive.
			try {
				await axios.get(`${API_BASE}/auth/currentUser`, { withCredentials: true });
				return;
			} catch (e) {
				if ([401, 403].includes(e.response?.status)) window.dispatchEvent(new Event("seek:session-expired"));
				throw err;
			}
		})
		.finally(() => (refreshing = null)));
const refreshOn401 = async error => {
	const { config, response } = error;
	if (response?.status !== 401 || !config || config._retry || config.url?.includes("/auth/")) throw error;
	config._retry = true;
	try {
		await refreshSession();
	} catch {
		throw error;
	}
	return api(config);
};
// Also cover the pages that still call axios directly (absolute URLs keep working on replay).
api.interceptors.response.use(undefined, refreshOn401);
axios.interceptors.response.use(undefined, refreshOn401);

// Deposit rules per nation; mirrors SeekBackend tenancies/compliance.ts.
// shortcut: working days skip weekends only, not bank holidays (same as the backend).
export const depositRules = (nation, monthlyPence, tenancy) => {
	const scot = nation === "SCOTLAND";
	const ni = nation === "NORTHERN_IRELAND";
	const wales = nation === "WALES";
	// England: 6 weeks when the whole home's annual rent is £50,000 or more. monthlyPence is one tenant's share for a tenancy, the whole home's rent for a listing.
	const home = tenancy ? monthlyPence * Math.max(1, (tenancy.tenants?.length ?? 0) + (tenancy.pendingTenants?.length ?? 0)) : monthlyPence;
	const weeks = home * 12 >= 5_000_000 ? 6 : 5;
	let protectBy = null;
	if (scot && tenancy?.startDate) {
		protectBy = new Date(tenancy.startDate);
		for (let left = 30; left > 0; ) {
			protectBy.setDate(protectBy.getDate() + 1);
			if (protectBy.getDay() % 6) left--;
		}
	} else if (!scot && tenancy?.depositReceivedAt) protectBy = new Date(new Date(tenancy.depositReceivedAt).getTime() + (ni ? 28 : 30) * 86400000);
	return {
		capPence: wales ? Infinity : scot ? monthlyPence * 2 : ni ? monthlyPence : Math.floor(((monthlyPence * 12) / 52) * weeks),
		capName: wales ? "no legal maximum" : scot ? "two months' rent" : ni ? "one month's rent" : weeks === 6 ? "6 weeks' rent" : "5 weeks' rent",
		capShort: wales ? "no legal maximum" : scot ? "two months" : ni ? "one month" : weeks === 6 ? "six weeks" : "five weeks",
		window: scot ? "30 working days of the tenancy starting" : ni ? "28 days of receiving the deposit" : "30 days of receiving the deposit",
		protectBy
	};
};

// Money is stored in integer pence.
export const gbp = pence => {
	const value = (pence ?? 0) / 100;
	return new Intl.NumberFormat("en-GB", {
		style: "currency",
		currency: "GBP",
		minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
		maximumFractionDigits: 2
	}).format(value);
};

export const fmtDate = (iso, opts = { day: "numeric", month: "short", year: "numeric" }) =>
	iso ? new Date(iso).toLocaleDateString("en-GB", opts) : "";

export const fmtDay = (iso) => fmtDate(iso, { day: "numeric", month: "short" });

export const fmtDateTime = (iso) =>
	iso
		? new Date(iso).toLocaleString("en-GB", {
				day: "numeric",
				month: "short",
				hour: "2-digit",
				minute: "2-digit",
				timeZone: "Europe/London"
			})
		: "";

// "YYYY-MM-DD" of a date in London; compares as a string (the backend's "overdue" is due before today, London).
export const londonDay = (d = new Date()) => new Date(d).toLocaleDateString("en-CA", { timeZone: "Europe/London" });

// Rent still to pay that was due before today (London): can be flagged late or claimed as paid.
export const isOverdue = p => p.kind === "RENT" && !["PAID", "CANCELLED"].includes(p.status) && londonDay(p.dueDate) < londonDay();

// datetime-local has no zone: read it as a Europe/London wall-clock time, whatever the browser zone.
const londonFmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" });
const londonWall = d => {
	const p = Object.fromEntries(londonFmt.formatToParts(d).map(x => [x.type, +x.value]));
	return new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute));
};
export const londonToIso = local => {
	const guess = new Date(local + "Z");
	const first = new Date(guess - (londonWall(guess) - guess));
	return new Date(guess - (londonWall(first) - first)).toISOString();
};

export const monthLabel = (ym) => {
	const [y, m] = ym.split("-").map(Number);
	return new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
};

export const shiftMonth = (ym, delta) => {
	const [y, m] = ym.split("-").map(Number);
	const d = new Date(y, m - 1 + delta, 1);
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export const currentMonth = () => {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
};

export const errMessage = (err, fallback = "Something went wrong. Please try again.") => {
	const m = err?.response?.data?.message;
	if (Array.isArray(m)) return m.join(", ");
	return m || HTTP_MESSAGES[err?.response?.status] || fallback;
};
const HTTP_MESSAGES = {
	400: "That request wasn't valid. Check the details and try again.",
	403: "You don't have permission to do that (is your email verified?).",
	404: "We couldn't find that. It may have been withdrawn or already handled.",
	409: "That conflicts with your current state (for example, you're already on a team)."
};

export const daysUntil = (iso) =>
	iso ? Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000) : null;

export const timeAgo = (iso) => {
	const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60_000));
	if (mins < 1) return "just now";
	if (mins < 60) return `${mins} min ago`;
	const h = Math.round(mins / 60);
	if (h < 24) return `${h} h ago`;
	return fmtDay(iso);
};

// Backend activity links look like /landlord/applications/:id. Map them to
// the routes that exist in this app.
export const activityRoute = (kind, link = "") => {
	// The backend already links to routes of this app (e.g. /application?listing=..&id=..).
	if (/^\/(application|applicants|rent|contracts|inbox|repairs)(\?|\/|$)/.test(link)) return link;
	if (kind === "REPAIR") return "/repairs";
	if (kind === "APPLICATION") return "/applicants";
	if (kind === "PAYMENT") return "/rent";
	if (link.includes("contract") || link.includes("tenanc")) return "/contracts";
	return "/dashboard";
};

export const DEPOSIT_SCHEMES = [
	{ label: "DPS", value: "DPS" },
	{ label: "TDS", value: "TDS" },
	{ label: "mydeposits", value: "MYDEPOSITS" },
	{ label: "SafeDeposits Scotland", value: "SAFEDEPOSITS_SCOTLAND" },
	{ label: "Letting Protection Service Scotland", value: "LPS_SCOTLAND" },
	{ label: "mydeposits Scotland", value: "MYDEPOSITS_SCOTLAND" },
	{ label: "TDS Northern Ireland", value: "TDS_NORTHERN_IRELAND" },
	{ label: "mydeposits Northern Ireland", value: "MYDEPOSITS_NORTHERN_IRELAND" },
	{ label: "Letting Protection Service Northern Ireland", value: "LPS_NORTHERN_IRELAND" }
];
// Same split as the backend's schemesForNation.
export const schemesFor = nation => DEPOSIT_SCHEMES.filter(s => (s.value.endsWith("_SCOTLAND") ? "SCOTLAND" : s.value.endsWith("_NORTHERN_IRELAND") ? "NORTHERN_IRELAND" : "") === (nation === "SCOTLAND" || nation === "NORTHERN_IRELAND" ? nation : ""));

export const greeting = () => {
	const h = new Date().getHours();
	return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
};

// Starts an empty draft listing and returns its id (the wizard opens on it).
export const createDraftListing = async () => (await api.post("/listings/draft", {})).data;

// Reminds late tenants (POST /payments/landlord/remind-late). `rows` are
// /payments/landlord rows. Resolves to how many were reminded and skipped
// (reminded in the last 24 hours, or no Seek thread).
export const remindLate = async rows => {
	const { data } = await api.post("/payments/landlord/remind-late", { payments: rows.map(r => r.payment) });
	return { sent: data.reminded, skipped: data.skipped };
};

// Compliance items that need a tradesperson: where to find one (external).
export const engineerLink = kind =>
	kind === "EICR"
		? { label: "Book EICR engineer", href: "https://www.niceic.com/find-a-contractor" }
		: kind === "GAS_SAFETY"
			? { label: "Book Gas Safe engineer", href: "https://www.gassaferegister.co.uk/find-an-engineer/" }
			: null;

// Stored links can come from another user or a synced email: only web links
// open (http just for local dev). Returns null for anything else (javascript:, data:).
export const safeUrl = url => {
	let u;
	try { u = new URL(url, window.location.origin); } catch { return null; }
	const ok = u.protocol === "https:" || (u.protocol === "http:" && ["localhost", "127.0.0.1"].includes(u.hostname));
	return ok ? u.href : null;
};

export const openUrl = url => {
	const href = safeUrl(url);
	if (!href) throw new Error("This link can't be opened.");
	window.open(href, "_blank", "noopener");
};

// Private files are opened through a short-lived signed URL (GET /upload/access).
// The tab is opened inside the click (Safari blocks pop-ups opened after an
// await), then pointed at the URL. Rejects on failure: callers show the error.
export const openAttachment = async file => {
	if (!file.key) {
		if (file.url) openUrl(file.url);
		return;
	}
	const w = window.open("", "_blank");
	try {
		const { data } = await api.get("/upload/access", { params: { key: file.key } });
		if (w) {
			w.opener = null;
			w.location.href = data;
		}
	} catch (err) {
		w?.close();
		throw err;
	}
};

// Student-side: same, but a failure shows an alert instead of rejecting.
export const openFile = file => openAttachment(file).catch(e => window.alert(errMessage(e, "We couldn't open this document.")));

// Nation guessed from the postcode area; null when unknown or ambiguous (Wales).
const SCOTTISH_AREAS = new Set("AB DD DG EH FK G HS IV KA KW KY ML PA PH ZE TD".split(" "));
export function nationFromPostcode(postcode) {
	const t = String(postcode || "").toUpperCase().trim();
	const outward = /\s/.test(t) ? t.split(/\s+/)[0] : t.slice(0, -3); // incode is the last 3 chars
	const area = (outward.match(/^[A-Z]{1,2}/) || [""])[0];
	if (area === "BT") return "NORTHERN_IRELAND";
	if (outward === "TD12" || outward === "TD15") return null; // English side of the border
	return SCOTTISH_AREAS.has(area) ? "SCOTLAND" : null;
}

// Same public link the mobile app shares (seek-mobile/components/links.tsx).
export const listingLink = (id) => `https://www.seekapp.uk/link/location/${id}/details`;

/** Opens the share sheet when there is one, otherwise copies the link. Resolves "copied" when it copied. */
export async function shareListing(id, title) {
	const url = listingLink(id);
	if (navigator.share) {
		try {
			await navigator.share({ title: title?.trim() || "Seek property listing", url });
		} catch {
			/* sheet dismissed */
		}
		return "shared";
	}
	await navigator.clipboard.writeText(url);
	return "copied";
}
