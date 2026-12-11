import React, { useCallback, useContext, useRef, useState } from "react";
import { Tag } from "primereact/tag";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import axios from "axios";
import ListingsContext from "../context/ListingsContext.jsx";
import UserContext from "../context/UserContext.jsx";
import { confirmDialog, ConfirmDialog } from "primereact/confirmdialog";
import { Toast } from "primereact/toast";

import { Chip, ErrorState, btnGhost } from "../components/sk.jsx";
import ImportListings from "../components/ImportListings.jsx";
import { API_BASE, api, currentMonth, daysUntil, errMessage, fmtDate, shareListing } from "../lib/landlord.js";

// Steps in the Add property wizard (Basics to Review).
const WIZARD_STEPS = 5;

const NATION = { WALES: "Wales", SCOTLAND: "Scotland", NORTHERN_IRELAND: "Northern Ireland" };

// Gas safety, EICR and EPC: a warning chip when due within 60 days or overdue.
function certChip(label, expiry) {
	if (!expiry) return null;
	const days = daysUntil(expiry);
	if (days <= 60) {
		return (
			<Chip key={label} tone="warn">
				{days < 0 ? `${label} expired` : `${label} due in ${days} ${days === 1 ? "day" : "days"}`}
			</Chip>
		);
	}
	return (
		<Chip key={label} tone="muted">
			{label} to {fmtDate(expiry, { month: "short", year: "numeric" })}
		</Chip>
	);
}

// Everything a landlord wants to see on a property at a glance, from the
// listing plus its applications, tenancies and this month's rent.
function usePropertyFacts(prop, tenancies, payRows, canSeeApplicants, tenanciesFailed, paymentsFailed) {
	const live = !prop.isDraft && prop.isVerified;
	const apps = useQuery({
		queryKey: ["listing-applications", prop._id],
		enabled: live && canSeeApplicants,
		queryFn: async () => (await api.get(`/application/listing/${prop._id}`)).data
	});
	const sent = (apps.data ?? []).filter(a => ["SENT", "VIEWED", "OFFERED"].includes(a.stage));
	const qualified = sent.filter(a => a.qualified).length;
	// Match by listing id; the title fallback is for rows from a backend that does not send `listing` yet.
	const rows = payRows.filter(r => r.listing ? r.listing === String(prop._id) : r.property && (r.property === prop.propertyTitle || r.property === prop.streetAddress));
	const paidPct = rows.length && !paymentsFailed ? Math.round((rows.filter(r => r.status === "PAID").length / rows.length) * 100) : null;
	const ends = tenancies
		.filter(t => t.listing?._id === prop._id && t.status === "ACTIVE" && t.endDate)
		.map(t => t.endDate)
		.sort()[0];
	const letNow = tenancies
		.filter(t => t.listing?._id === prop._id && t.status === "ACTIVE")
		.reduce((n, t) => n + (t.tenants?.length ?? 0), 0);
	// The API refuses to delete a listing with any tenancy (ended ones too) or an accepted/signed application.
	const hasHistory = tenancies.some(t => t.listing?._id === prop._id) || (apps.data ?? []).some(a => ["ACCEPTED", "SIGNED"].includes(a.stage));
	const isLet = live && prop.numOfPeople > 0 && letNow >= prop.numOfPeople;

	// A disabled (gated) query is not an error: isError stays false.
	const failed = tenanciesFailed || apps.isError;
	return { isLet, hasHistory, letNow, applied: sent.length, qualified, paidPct, ends, failed };
}

// One property card.
function PropertyCard({ prop, index, tenancies, payRows, onOpen, onDelete, onShare, navigate, canEdit, canSeeApplicants, canSeeTenancies, tenanciesFailed, paymentsFailed }) {
	const f = usePropertyFacts(prop, tenancies, payRows, canSeeApplicants, tenanciesFailed, paymentsFailed);
	const perRoom = prop.monthlyRent && prop.numOfPeople ? Math.round(prop.monthlyRent / prop.numOfPeople) : null;
	const place = [prop.cityTown, (prop.postcodeZIP || "").split(" ")[0]].filter(Boolean).join(" ");
	const sub = [place, prop.bedroomsCount ? `${prop.bedroomsCount} bed` : null, NATION[prop.nation]].filter(Boolean).join(" · ");
	const plans = prop.paymentPlans ?? [];
	const status = prop.isDraft
		? { tone: "warning", label: `Draft · step ${Math.min((prop.draftStep ?? 0) + 1, WIZARD_STEPS)} of ${WIZARD_STEPS}` }
		: !prop.isVerified
			? prop.moderationStatus === "NEEDS_CHANGES"
				? { tone: "danger", label: "Needs changes" }
				: { tone: "warning", label: "Being checked" }
			: f.isLet
				? { tone: "info", label: `Let · ${f.letNow} of ${prop.numOfPeople}` }
				: prop.availableUntil && new Date(prop.availableUntil) < new Date()
					? { tone: "warning", label: "Hidden · available-until date has passed — edit the dates to relist" }
					: { tone: "success", label: canSeeTenancies ? "Taking applications" : "Live" };
	const btnPrimary =
		"flex h-10 flex-1 cursor-pointer items-center justify-center rounded-[10px] border-none bg-sk-accent px-3.5 text-[13px] font-semibold text-sk-on-accent";
	const btnGhost =
		"flex h-10 cursor-pointer items-center justify-center rounded-[10px] border border-sk-border2 bg-transparent px-3.5 text-[13px] font-semibold text-sk-text";
	const edit = () => {
		onOpen(prop);
		navigate(`/add-listing/${prop._id}`);
	};

	const remove = canEdit && !f.isLet && !f.hasHistory && (
		<button
			type="button"
			aria-label="Remove listing"
			className={`${btnGhost} !border-sk-danger-border !text-sk-danger`}
			onClick={() => onDelete(prop)}
		>
			<i className="pi pi-trash" />
		</button>
	);

	return (
		<motion.article
			initial={{ opacity: 0, y: 20 }}
			animate={{ opacity: 1, y: 0 }}
			transition={{ duration: 0.4, delay: Math.min(index, 8) * 0.05 }}
			className="flex flex-col overflow-hidden rounded-2xl border border-sk-border bg-sk-card"
		>
			<div className="relative h-[150px] bg-sk-card2">
				{prop.photos?.[0] ? (
					<img loading="lazy" src={prop.photos[0]} alt="" className="h-full w-full object-cover" />
				) : (
					<div className="flex h-full items-center justify-center text-[13px] text-sk-muted">No photos yet</div>
				)}
				<div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
					<Tag value={status.label} severity={status.tone} className="rounded-full px-3 py-1 text-xs font-medium" />
				</div>
			</div>
			<div className="flex flex-1 flex-col gap-2.5 p-4">
				<div className="flex items-baseline justify-between gap-2">
					<h2 className="font-display text-[17px] font-semibold">
						{prop.propertyTitle || <i>No listing title</i>}
					</h2>
					<span className="whitespace-nowrap text-sm font-semibold">
						{perRoom ? `£${perRoom.toLocaleString("en-GB")}` : "—"}
						{perRoom ? <span className="text-xs font-normal text-sk-muted"> pcm/room</span> : null}
					</span>
				</div>
				<span className="text-[13px] text-sk-muted">
					{sub || prop.streetAddress || <i>No street address</i>}
				</span>
				{prop.isDraft ? (
					<span className="text-[13px] text-sk-text2">
						Add photos and requirements to publish.
					</span>
				) : !prop.isVerified && prop.moderationReasons?.length ? (
					<ul className="m-0 flex list-disc flex-col gap-1 pl-4 text-[13px] text-sk-danger">
						{prop.moderationReasons.map(reason => <li key={reason}>{reason}</li>)}
					</ul>
				) : (
					<>
						<div className="flex flex-wrap gap-1.5">
							{certChip("Gas safety", prop.gasSafetyExpiry)}
							{certChip("EICR", prop.eicrExpiry)}
							{prop.epcRating && <Chip tone="muted">EPC {prop.epcRating}</Chip>}
							{(prop.hmoLicenceExpiry || prop.licenceNumber) && <Chip tone="muted">HMO licence</Chip>}
							{prop.nation === "WALES" && <Chip tone="muted">Rent Smart Wales</Chip>}
							{plans.includes("SIX_MONTHS") && <Chip tone="accent">Half-year on</Chip>}
							{plans.includes("YEARLY") && <Chip tone="accent">Full year on</Chip>}
						</div>
						{f.failed ? (
							<span className="text-[13px] text-sk-text2">Couldn't load status</span>
						) : f.isLet ? (
							<span className="text-[13px] text-sk-text2">
								{f.ends ? `Contract ends ${fmtDate(f.ends)}` : "Periodic contract"}
								{f.paidPct != null ? ` · Rent ${f.paidPct}% paid` : ""}
							</span>
						) : canSeeApplicants ? (
							<span className="text-[13px] text-sk-text2">
								{f.applied} {f.applied === 1 ? "household" : "households"} applied
								{f.applied ? ` · ${f.qualified} qualified` : ""}
								{prop.views ? ` · ${prop.views} views` : ""}
							</span>
						) : null}
					</>
				)}
				<div className="mt-auto flex gap-2 pt-2">
					{prop.isDraft ? (
						<>
							{canEdit && <button type="button" className={btnPrimary} onClick={edit}>Continue listing</button>}
							{canEdit && <button
								type="button"
								aria-label="Delete draft"
								className={`${btnGhost} !border-sk-danger-border !text-sk-danger`}
								onClick={() => onDelete(prop)}
							>
								<i className="pi pi-trash" />
							</button>}
						</>
					) : prop.moderationStatus === "NEEDS_CHANGES" ? (
						<>
							{canEdit && <button type="button" className={btnPrimary} onClick={edit}>Fix listing</button>}
							{remove}
						</>
					) : !prop.isVerified ? (
						<>
						<button
							type="button"
							className={btnPrimary}
							onClick={() => {
								onOpen(prop);
								navigate(`/view-listing/${prop._id}`);
							}}
						>
							View listing
						</button>
						{remove}
						</>
					) : (
						<>
							{(f.isLet || canSeeApplicants) && <button
								type="button"
								className={btnPrimary}
								onClick={() => navigate(f.isLet ? "/contracts" : `/applicants/${prop._id}`)}
							>
								{f.isLet ? "Contract and deposit" : "View applicants"}
							</button>}
							{canEdit && <button type="button" className={btnGhost} onClick={edit}>Edit</button>}
							{!f.isLet && <button type="button" aria-label="Copy listing link" className={btnGhost} onClick={() => onShare(prop)}><i className="pi pi-link" /></button>}
							{remove}
						</>
					)}
				</div>
			</div>
		</motion.article>
	);
}

export default function Listings() {
	const navigate = useNavigate();
	const { listings, setListings, setCurrentListing, loadError, reload } = useContext(ListingsContext);
	const toast = useRef(null);
	const copyLink = async (prop) => {
		try {
			const r = await shareListing(prop._id, prop.propertyTitle);
			if (r === "copied") toast.current?.show({ severity: "success", summary: "Link copied", life: 3000 });
		} catch {
			toast.current?.show({ severity: "error", summary: "Couldn't copy the link", life: 4000 });
		}
	};
	const { user } = useContext(UserContext);
	const canEditListings = !user?.teamOf || user.teamOf.scopes?.includes("LISTINGS");
	const canSeeTenancies = !user?.teamOf || user.teamOf.scopes?.includes("TENANCIES");
	const canSeeApplicants = !user?.teamOf || user.teamOf.scopes?.some(s => s === "APPLICATIONS" || s === "VIEWINGS_INBOX");
	const tenanciesQ = useQuery({
		queryKey: ["landlord-tenancies"],
		queryFn: async () => (await api.get("/tenancies/landlord")).data,
		enabled: canSeeTenancies
	});
	const paymentsQ = useQuery({
		queryKey: ["landlord-payments", currentMonth()],
		queryFn: async () => (await api.get("/payments/landlord", { params: { month: currentMonth() } })).data,
		enabled: !user?.teamOf // /payments/* is owner-only
	});
	const tenancies = tenanciesQ.data ?? [];
	const payRows = paymentsQ.data?.rows ?? [];
	// A property is let when its tenants fill every room.
	const isLetNow = p =>
		!p.isDraft &&
		p.isVerified &&
		p.numOfPeople > 0 &&
		tenancies
			.filter(t => t.listing?._id === p._id && t.status === "ACTIVE")
			.reduce((n, t) => n + (t.tenants?.length ?? 0), 0) >= p.numOfPeople;

	const handleDelete = async id => {
		try {
			await axios.delete(`${API_BASE}/listings/${id}`, {
				withCredentials: true
			});
			setListings(prev => prev.filter(l => l._id !== id));
			toast.current?.show({
				severity: "success",
				summary: "Listing removed",
				detail: "Your listing has been successfully removed.",
				life: 4000
			});
		} catch (err) {
			console.error("Delete failed:", err);
			toast.current?.show({
				severity: "error",
				summary: "Deletion Failed",
				detail: errMessage(err, "Unable to delete your listing. Please try again."),
				life: 4000
			});
		}
	};

	const confirmDelete = prop => {
		confirmDialog({
			message: prop.isDraft
				? "Delete this draft?"
				: "Remove this listing? It disappears from search and any open applications are closed. This can't be undone.",
			header: prop.isDraft ? "Delete draft" : "Remove listing",
			icon: "pi pi-exclamation-triangle",
			acceptLabel: prop.isDraft ? "Yes, delete" : "Yes, remove",
			rejectLabel: "Cancel",
			acceptClassName: "p-button-danger",
			draggable: false,
			accept: () => handleDelete(prop._id)
		});
	};

	const [importing, setImporting] = useState(false);
	const closeImport = useCallback(() => setImporting(false), []);
	const [creating, setCreating] = useState(false);
	const addListing = async () => {
		if (creating) return;
		setCreating(true);
		try {
			const res = await axios.post(
				`${API_BASE}/listings/draft`,
				{},
				{ withCredentials: true }
			);
			navigate(`/add-listing/${res.data}`);
		} catch (err) {
			toast.current?.show({
				severity: "error",
				summary: "Couldn't add property",
				detail: errMessage(err, "Unable to start a new property. Please try again."),
				life: 4000
			});
		} finally {
			setCreating(false);
		}
	};

	const FILTERS = [
		["all", "All", () => true],
		// Without the TENANCIES scope we can't tell let homes apart.
		...(canSeeTenancies ? [["live", "Taking applications", p => p.isVerified && !isLetNow(p)], ["let", "Let", p => isLetNow(p)]] : []),
		["review", "Needs changes or being checked", p => !p.isDraft && !p.isVerified],
		["draft", "Drafts", p => p.isDraft]
	];
	const [filter, setFilter] = useState("all");
	const [query, setQuery] = useState("");
	const shown = listings.filter(p => {
		const f = FILTERS.find(x => x[0] === filter)[2];
		const q = query.trim().toLowerCase();
		const hay = `${p.propertyTitle ?? ""} ${p.streetAddress ?? ""} ${p.postcodeZIP ?? ""}`.toLowerCase();
		return f(p) && (!q || hay.includes(q));
	});

	return (
		<div className="flex flex-col gap-6 p-4 md:p-8">
			<Toast ref={toast} position="bottom-right" />
			<ConfirmDialog />
			{importing && <ImportListings onClose={closeImport} onImported={reload} />}
			{loadError && <ErrorState error={loadError} onRetry={reload} />}
			<div className="flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-col gap-1">
					<span className="text-sm text-sk-muted">
						{listings.length} {listings.length === 1 ? "property" : "properties"} ·{" "}
						{listings.reduce((n, p) => n + (p.numOfPeople || 0), 0)} rooms
					</span>
					<h1 className="font-display text-2xl font-semibold md:text-[30px]">Properties</h1>
				</div>
				<div className="flex flex-wrap gap-2.5">
					<label htmlFor="property-search" className="sr-only">Search properties</label>
					<input
						id="property-search"
						value={query}
						onChange={e => setQuery(e.target.value)}
						placeholder="Search address or postcode"
						className="h-11 w-full rounded-xl border border-sk-border2 bg-sk-card px-3.5 text-sm text-sk-text sm:w-[260px]"
					/>
					{canEditListings && <button type="button" onClick={() => setImporting(true)} className={btnGhost}>
						Import listings
					</button>}
					{canEditListings && <button
						type="button"
						onClick={addListing}
						disabled={creating}
						className="inline-flex h-11 cursor-pointer items-center rounded-xl border-none bg-sk-accent px-4 text-sm font-semibold text-sk-on-accent"
					>
						+ Add property
					</button>}
				</div>
			</div>

			<div role="tablist" aria-label="Filter" className="flex flex-wrap gap-2 text-[13px]">
				{FILTERS.map(([key, label, fn]) => (
					<button
						key={key}
						type="button"
						role="tab"
						aria-selected={filter === key}
						onClick={() => setFilter(key)}
						className={`h-11 cursor-pointer rounded-full px-3.5 ${
							filter === key
								? "border-none bg-sk-accent font-semibold text-sk-on-accent"
								: "border border-sk-border2 bg-transparent text-sk-text"
						}`}
					>
						{label} {listings.filter(fn).length}
					</button>
				))}
			</div>

			<div className="grid gap-5" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(300px, 100%), 1fr))" }}>
				{shown.map((prop, i) => (
					<PropertyCard
						key={prop._id ?? i}
						prop={prop}
						index={i}
						tenancies={tenancies}
						canSeeTenancies={canSeeTenancies}
						payRows={payRows}
						onOpen={setCurrentListing}
						onDelete={confirmDelete}
						onShare={copyLink}
						navigate={navigate}
						canEdit={canEditListings}
						canSeeApplicants={canSeeApplicants}
						tenanciesFailed={tenanciesQ.isError}
						paymentsFailed={paymentsQ.isError}
					/>
				))}
				{canEditListings && <button
					type="button"
					onClick={addListing}
					disabled={creating}
					className="flex min-h-[200px] cursor-pointer flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-sk-border2 bg-sk-card p-5 text-sk-text"
				>
					<span className="font-display text-[17px] font-semibold">Add a property</span>
					<span className="text-[13px] text-sk-muted">Start a draft, finish it later.</span>
				</button>}
			</div>
		</div>
	);
}
