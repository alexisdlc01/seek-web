import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import UserContext from "../context/UserContext.jsx";
import { Card, Chip, ErrorState, Loading, Page, PageHeader, btnGhost, btnPrimary } from "../components/sk.jsx";
import { MAX_REPAIR_PHOTOS, PHOTO_ACCEPT, RepairPhotoThumbs, uploadRepairPhoto } from "../components/RepairPhotos.jsx";
import { AdviceCard, Modal, Notice, PayNowButton, useCheckoutReturn } from "../components/StudentBits.jsx";
import { DEPOSIT_SCHEMES, api, errMessage, fmtDate, fmtDay, gbp, greeting, londonDay as isoDay, londonToIso, openFile } from "../lib/landlord.js";
import { PLAN_LABEL, idOf, useMyApplications, useMyTenancy, useTenancyQs } from "../lib/student.js";
import DateField from "../components/DateField.jsx";

const DOC_LABEL = {
	TENANCY_AGREEMENT: "Tenancy agreement",
	DEPOSIT_CERTIFICATE: "Deposit certificate",
	GAS_SAFETY: "Gas safety",
	COUNCIL_TAX_EXEMPTION: "Council tax exemption",
	EPC: "EPC",
	EICR: "Electrical safety (EICR)",
	HOW_TO_RENT: "How to Rent guide"
};
const SOURCE_LABEL = { SEEK: "Added on Seek", EMAIL: "Received by email", UPLOAD: "Uploaded" };
const OPEN = ["SCHEDULED", "PENDING", "LATE", "FAILED"];
const STAGE = {
	NOT_SENT: { text: "Draft · not sent yet", tone: "text-sk-muted" },
	SENT: { text: "Sent · in the landlord's queue", tone: "text-sk-warn" },
	VIEWED: { text: "Viewing booked", tone: "text-sk-warn" },
	OFFERED: { text: "Offer made", tone: "text-sk-ok" },
	SIGNED: { text: "Signed", tone: "text-sk-ok" },
	ACCEPTED: { text: "Accepted", tone: "text-sk-ok" },
	REJECTED: { text: "Not successful", tone: "text-sk-muted" },
	WITHDRAWN: { text: "Withdrawn · you turned the offer down", tone: "text-sk-muted" }
};


const Check = ({ checked, onChange, disabled, children }) => (
	<label className="flex min-h-9 items-center gap-2.5 text-sm">
		<input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="h-[18px] w-[18px] accent-[var(--sk-accent)]" />
		{children}
	</label>
);

const FileIcon = () => (
	<div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[10px] bg-sk-tint text-sk-link">
		<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M7 3h7l5 5v13H7z" /><path d="M14 3v5h5" /></svg>
	</div>
);

function ReportRepairModal({ tenancyId, onClose }) {
	const qc = useQueryClient();
	const [title, setTitle] = useState("");
	const [description, setDescription] = useState("");
	const [photos, setPhotos] = useState([]);
	const previews = useMemo(() => photos.map((f) => URL.createObjectURL(f)), [photos]);
	useEffect(() => () => previews.forEach(URL.revokeObjectURL), [previews]);
	// Keys already uploaded for the current selection, so a retry after a failed submit doesn't re-upload.
	const uploaded = useRef(new Map());
	const create = useMutation({
		mutationFn: async () => {
			const photoKeys = await Promise.all(
				photos.map(async (f) => {
					if (!uploaded.current.has(f)) uploaded.current.set(f, await uploadRepairPhoto(f));
					return uploaded.current.get(f);
				})
			);
			return api.post("/repairs", { tenancy: tenancyId, title: title.trim(), description: description.trim() || undefined, photoKeys });
		},
		onSuccess: () => {
			uploaded.current = new Map();
			qc.invalidateQueries({ queryKey: ["repairs", tenancyId] });
			onClose();
		}
	});
	const field = "w-full rounded-[10px] border border-sk-border2 bg-sk-card px-3 py-2.5 text-sm text-sk-text outline-none focus:border-sk-accent";
	return (
		<Modal title="Report a problem" onClose={onClose}>
			<form
				className="flex flex-col gap-3"
				onSubmit={(e) => {
					e.preventDefault();
					if (title.trim()) create.mutate();
				}}
			>
				<label className="flex flex-col gap-1.5 text-sm font-semibold">
					What's wrong?
					<input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={120} placeholder="e.g. Boiler cutting out" className={field} />
				</label>
				<label className="flex flex-col gap-1.5 text-sm font-semibold">
					Details <span className="font-normal text-sk-muted">(optional)</span>
					<textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={4} maxLength={2000} placeholder="When it started, which room, good times for a visit" className={field} />
				</label>
				<label className="flex flex-col gap-1.5 text-sm font-semibold">
					Photos <span className="font-normal text-sk-muted">(optional, up to {MAX_REPAIR_PHOTOS})</span>
					<input type="file" accept={PHOTO_ACCEPT} multiple onChange={(e) => {
						uploaded.current = new Map();
						setPhotos(Array.from(e.target.files ?? []).slice(0, MAX_REPAIR_PHOTOS));
					}} className="text-sm font-normal" />
				</label>
				{photos.length > 0 && (
					<div className="flex flex-wrap gap-1.5">
						{photos.map((f, i) => <img key={previews[i]} src={previews[i]} alt={f.name} className="h-14 w-14 rounded-lg object-cover" />)}
					</div>
				)}
				<span className="text-[12.5px] text-sk-muted">Your landlord is told straight away. Gas leak or no heating in winter? Call them too.</span>
				{create.isError && <div role="alert" className="rounded-xl bg-sk-warn-bg p-3 text-sm text-sk-warn">{errMessage(create.error, "We couldn't send this report.")}</div>}
				<button type="submit" disabled={create.isPending || !title.trim()} className={`${btnPrimary} disabled:opacity-60`}>
					{create.isPending ? "Sending…" : "Send to landlord"}
				</button>
			</form>
		</Modal>
	);
}

const slotText = (iso) => new Date(iso).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

/** One application under "Next year": qualified status, viewing slot, offer and holding deposit. */
function ApplicationRow({ a, holding, setNotice }) {
	const qc = useQueryClient();
	const { user } = useContext(UserContext);
	const [picking, setPicking] = useState(false);
	const [proposed, setProposed] = useState("");
	const refresh = () => qc.invalidateQueries({ queryKey: ["my-applications"] });
	const fail = (fallback) => (e) => setNotice({ tone: "warn", text: errMessage(e, fallback) });
	const book = useMutation({
		mutationFn: (viewingAt) => api.patch(`/application/${a._id}/viewing`, { viewingAt }),
		onSuccess: () => {
			setPicking(false);
			setNotice({ tone: "ok", text: "Viewing booked." });
			refresh();
		},
		onError: fail("We couldn't book that viewing.")
	});
	const accept = useMutation({
		mutationFn: () => api.patch(`/application/${a._id}/accept-offer`),
		onSuccess: () => {
			setNotice({ tone: "ok", text: "Offer accepted. Your tenancy is being set up." });
			refresh();
			qc.invalidateQueries({ queryKey: ["student-tenancies"] });
		},
		onError: fail("We couldn't accept this offer.")
	});

	const [confirming, setConfirming] = useState(false);
	const drop = useMutation({
		mutationFn: () => api.patch(`/application/${a._id}/${action}`),
		onSuccess: () => {
			setConfirming(false);
			setNotice({ tone: "ok", text: action === "leave" ? "You left the group." : a.stage === "OFFERED" ? "You turned the offer down." : "Application deleted." });
			["my-applications", "shares", "student-tenancies"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
		},
		onError: (e) => {
			setConfirming(false);
			setNotice({ tone: "warn", text: errMessage(e, action === "leave" ? "We couldn't leave the group." : "We couldn't delete the application.") });
		}
	});

	const invite = useMutation({
		mutationFn: async () => (await api.post(`/application/${a._id}/invite`)).data,
		onSuccess: async (d) => {
			const link = `${window.location.origin}/student/join/${a._id}?invite=${encodeURIComponent(d.inviteToken)}`;
			try {
				await navigator.clipboard.writeText(link);
				setNotice({ tone: "ok", text: "Invite link copied. Send it to your housemates; it works for 7 days." });
			} catch {
				setNotice({ tone: "ok", text: `Send this link to your housemates: ${link}` });
			}
		},
		onError: fail("We couldn't create an invite link.")
	});

	const l = a.listing ?? {};
	// Prefer per-slot capacity; fall back to the plain list.
	const slots = (l.viewingSlotAvailability ?? (l.viewingSlots ?? []).map((at) => ({ at, remaining: null }))).filter((x) => new Date(x.at) > new Date());
	const people = a.members?.length ?? 1;
	// Same rules as the backend: delete (or withdraw an offer) for the owner, leave for a member while the household is still open. Team members act for the landlord, not as a household.
	const isOwner = idOf(a.owner) === user?._id;
	const action = user?.teamOf ? null : isOwner && ["NOT_SENT", "SENT", "VIEWED", "OFFERED"].includes(a.stage) ? "delete" : !isOwner && ["NOT_SENT", "SENT", "VIEWED"].includes(a.stage) ? "leave" : null;
	const needed = l.numOfPeople ?? 1;
	const qualified = a.qualified && ["SENT", "VIEWED"].includes(a.stage);
	const unpaidHolding = holding && holding.status !== "PAID";
	const deposit = holding?.amount ?? (a.holdingDeposit ? a.holdingDeposit * 100 : null);
	return (
		<div className="flex flex-col gap-1.5 border-b border-sk-hair pb-2.5 last:border-none last:pb-0">
			<span className="text-sm font-semibold">{l.propertyTitle ?? "Home"}</span>
			<span className={`text-[13px] ${a.tenancyEnded ? "text-sk-muted" : STAGE[a.stage]?.tone ?? "text-sk-muted"}`}>
				{a.tenancyEnded
					? "Tenancy ended"
					: qualified
						? `Qualified${a.queueSize > 1 ? ` · one of ${a.queueSize} qualified households` : ""}`
						: (STAGE[a.stage]?.text ?? a.stage)}
				{a.viewingAt ? ` · viewing ${slotText(a.viewingAt)}` : ""}
			</span>
			{["NOT_SENT", "SENT", "VIEWED"].includes(a.stage) && needed > 1 && (
				<span className="flex flex-wrap items-center gap-x-3 text-[13px] text-sk-text2">
					{people} of {needed} people
					{people < needed && idOf(a.owner) === user?._id && (
						<button type="button" onClick={() => invite.mutate()} disabled={invite.isPending} className="border-none bg-transparent p-0 text-[13px] font-semibold text-sk-link disabled:opacity-60">
							{invite.isPending ? "Creating link…" : "Invite housemates"}
						</button>
					)}
				</span>
			)}
			{["SENT", "VIEWED"].includes(a.stage) && !a.qualified && a.criteria?.some((c) => !c.passed) && (
				<span className="text-[12.5px] text-sk-warn">Not qualified yet: {a.criteria.filter((c) => !c.passed).map((c) => c.label).join(", ")}</span>
			)}
			{["SENT", "VIEWED"].includes(a.stage) && slots.length > 0 && (
				<>
					<button type="button" onClick={() => setPicking((v) => !v)} className="self-start border-none bg-transparent p-0 text-[13px] font-semibold text-sk-link">
						{a.viewingAt ? "Move viewing" : "Pick a viewing time"}
					</button>
					{picking && (
						<div className="flex flex-wrap gap-2">
							{slots.map(({ at, remaining }) => (
								<button key={at} type="button" disabled={book.isPending || remaining === 0} onClick={() => book.mutate(at)} className="h-9 cursor-pointer rounded-full border border-sk-border2 bg-transparent px-3 text-[13px] text-sk-text disabled:cursor-not-allowed disabled:opacity-60">
									{slotText(at)}
									{remaining === 0 ? " · Full" : remaining != null ? ` · ${remaining} ${remaining === 1 ? "place" : "places"} left` : ""}
								</button>
							))}
						</div>
					)}
				</>
			)}
			{["SENT", "VIEWED"].includes(a.stage) && slots.length === 0 && (
				<div className="flex flex-wrap items-center gap-2">
					<span className="text-[13px] font-semibold">{a.viewingAt ? "Propose another viewing time" : "Propose a viewing time"}</span>
					<DateField time value={proposed} onChange={setProposed} aria-label="Viewing date and time" className="h-9 w-52 text-[13px]" />
					<button type="button" disabled={book.isPending || !proposed || new Date(londonToIso(proposed)) <= new Date()} onClick={() => book.mutate(londonToIso(proposed))} className="h-9 cursor-pointer rounded-[10px] border border-sk-border2 bg-transparent px-3 text-[13px] font-semibold text-sk-text disabled:cursor-not-allowed disabled:opacity-60">
						{book.isPending ? "Sending…" : "Send"}
					</button>
				</div>
			)}
			{a.stage === "OFFERED" && (
				<div className="flex flex-col gap-1.5 rounded-xl bg-sk-card2 p-3">
					<span className="text-[13px] text-sk-text2">
						{a.offerExpiresAt ? `Accept by ${fmtDate(a.offerExpiresAt)}. ` : "Accept before the offer expires. "}
						{deposit != null ? `Holding deposit ${gbp(deposit)} counts towards your first rent.` : ""}
					</span>
					{unpaidHolding && (
						<div className="flex flex-wrap items-center gap-3">
							<span className="text-[13px] font-semibold">1. Pay the holding deposit</span>
							<PayNowButton payment={holding} label={`Pay holding deposit ${gbp(holding.amount)}`} className="h-9 rounded-[10px] border-none bg-sk-accent px-3 text-[13px] font-semibold text-sk-on-accent" />
						</div>
					)}
					{holding?.status === "PAID" && <span className="text-[13px] font-semibold text-sk-ok">Holding deposit paid</span>}
					<div className="flex flex-wrap items-center gap-3">
						{unpaidHolding && <span className="text-[13px] font-semibold">2. Accept the offer</span>}
						<button type="button" onClick={() => accept.mutate()} disabled={accept.isPending} className="h-9 cursor-pointer rounded-[10px] border border-sk-border2 bg-transparent px-3 text-[13px] font-semibold text-sk-text disabled:opacity-60">
							{accept.isPending ? "Accepting…" : "Accept offer"}
						</button>
					</div>
					{unpaidHolding && <span className="text-[12.5px] text-sk-muted">Pay first: accepting the offer cancels an unpaid holding deposit.</span>}
				</div>
			)}
			{action && (
				<button type="button" onClick={() => setConfirming(true)} className="self-start border-none bg-transparent p-0 text-[13px] font-semibold text-sk-danger">
					{action === "leave" ? "Leave group" : a.stage === "OFFERED" ? "Turn down the offer" : "Delete application"}
				</button>
			)}
			{confirming && (
				<Modal title={action === "leave" ? "Leave group?" : a.stage === "OFFERED" ? "Turn down the offer?" : "Delete application?"} onClose={() => setConfirming(false)}>
					<p className="text-sm text-sk-text2">
						{action === "leave" ? "You will be removed from this application and its conversation." : a.stage === "OFFERED" ? "The offer is withdrawn for your whole household. This can't be undone." : "Delete this application? This can't be undone."}
					</p>
					<div className="flex justify-end gap-2">
						<button type="button" onClick={() => setConfirming(false)} className={btnGhost}>Cancel</button>
						<button type="button" onClick={() => drop.mutate()} disabled={drop.isPending} className="h-10 cursor-pointer rounded-[10px] border-none bg-sk-danger px-4 text-sm font-semibold text-sk-on-accent disabled:opacity-60">
							{drop.isPending ? "Please wait…" : action === "leave" ? "Leave" : a.stage === "OFFERED" ? "Turn down" : "Delete"}
						</button>
					</div>
				</Modal>
			)}
		</div>
	);
}

function ApplicationsCard({ apps, loading, payments, setNotice, title }) {
	const holdingFor = (a) => payments.find((p) => p.kind === "HOLDING_DEPOSIT" && !p.refundDue && !p.refundFailed && !p.refundedAt && idOf(p.application) === a._id);
	return (
		<Card title={title} className="!gap-2.5">
			{loading && <Loading label="Loading applications" />}
			{!loading && apps.length === 0 && <span className="text-sm text-sk-text2">No applications yet.</span>}
			{apps.map((a) => (
				<ApplicationRow key={a._id} a={a} holding={holdingFor(a)} setNotice={setNotice} />
			))}
			<Link to="/student/find" className="pt-1 text-[13px] font-semibold text-sk-link">Find more homes →</Link>
		</Card>
	);
}

const LONDON_DAY = { day: "numeric", month: "short", year: "numeric", timeZone: "Europe/London" };
const londonDay = (d) => fmtDate(d, LONDON_DAY);
const NOTICE_HELP = { ENGLAND: "England: at least 2 months' notice, ending on a rent day.", SCOTLAND: "Scotland: at least 28 days' notice.", WALES: "Wales: at least 28 days' notice.", NORTHERN_IRELAND: "Northern Ireland: at least 28 days' notice." };

function NoticeModal({ tenancy, onClose }) {
	const qc = useQueryClient();
	const proposed = tenancy.noticeEndDate ? new Date(tenancy.noticeEndDate).toLocaleDateString("en-CA", { timeZone: "Europe/London" }) : "";
	const [date, setDate] = useState(proposed);
	const give = useMutation({
		mutationFn: () => api.post(`/tenancies/${tenancy._id}/notice`, { endDate: date }),
		onSuccess: () => {
			["student-tenancies", "rent-plan", "my-payments", "bills"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
			onClose();
		}
	});
	return (
		<Modal title="Give notice" onClose={onClose}>
			<form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (date) give.mutate(); }}>
				<label className="flex flex-col gap-1.5 text-sm font-semibold">
					Tenancy end date
					<DateField value={date} onChange={setDate} required disabled={!!proposed} className="h-11 w-full text-sm font-normal" />
					<span className="text-[12.5px] font-normal text-sk-muted">Your tenancy ends at midnight at the start of this day, so your last night is the night before.</span>
				</label>
				<span className="text-[12.5px] text-sk-muted">
					{NOTICE_HELP[tenancy.listing?.nation] ?? "Scotland, Wales and Northern Ireland: at least 28 days' notice. England: at least 2 months, ending on a rent day."} Every housemate must give notice for the same date.
				</span>
				{give.isError && <div role="alert" className="rounded-xl bg-sk-warn-bg p-3 text-sm text-sk-warn">{errMessage(give.error, "We couldn't give notice.")}</div>}
				<button type="submit" disabled={give.isPending || !date} className={`${btnPrimary} disabled:opacity-60`}>
					{give.isPending ? "Sending…" : proposed ? `Confirm notice for ${londonDay(tenancy.noticeEndDate)}` : "Give notice"}
				</button>
			</form>
		</Modal>
	);
}

/** The landlord's proposed end date: it only ends the tenancy once every tenant accepts it. */
function EndProposal({ tenancy, userId, onDeclined }) {
	const qc = useQueryClient();
	const refresh = () => ["student-tenancies", "rent-plan", "my-payments", "bills"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
	// Accepting is notice for exactly the landlord's date: the backend waives the notice period for it.
	const date = new Date(tenancy.endProposedDate).toLocaleDateString("en-CA", { timeZone: "Europe/London" });
	const accept = useMutation({ mutationFn: () => api.post(`/tenancies/${tenancy._id}/notice`, { endDate: date }), onSuccess: refresh });
	const decline = useMutation({ mutationFn: () => api.post(`/tenancies/${tenancy._id}/end/decline`), onSuccess: () => { onDeclined(); refresh(); } });
	const accepted = tenancy.endAcceptedBy ?? [];
	const mine = accepted.some((a) => idOf(a.tenant) === userId);
	const busy = accept.isPending || decline.isPending;
	const failed = accept.error ?? decline.error;
	return (
		<div className="flex flex-col gap-2 rounded-xl bg-sk-card2 p-3">
			<span className="text-sm font-semibold">Your landlord proposes to end your tenancy on {londonDay(tenancy.endProposedDate)}</span>
			<span className="text-[12.5px] text-sk-text2">
				If everyone in your household accepts, the tenancy ends for all of you at midnight at the start of that day, and rent after it is cancelled. Nothing changes unless you all accept. {accepted.length} of {tenancy.tenants?.length ?? 0} accepted.
			</span>
			{failed && <div role="alert" className="rounded-xl bg-sk-warn-bg p-3 text-sm text-sk-warn">{errMessage(failed, "We couldn't send your answer.")}</div>}
			{tenancy.listing?.nation === "SCOTLAND" && isoDay() < isoDay(tenancy.startDate) ? (
				<span className="text-[12.5px] text-sk-muted">You can answer once your tenancy has started.</span>
			) : mine ? (
				<span className="text-[12.5px] text-sk-muted">You accepted. Waiting for your housemates.</span>
			) : (
				<div className="flex flex-wrap gap-2">
					<button type="button" disabled={busy} onClick={() => accept.mutate()} className={`${btnPrimary} disabled:opacity-60`}>{accept.isPending ? "Sending…" : "Accept"}</button>
					<button type="button" disabled={busy} onClick={() => decline.mutate()} className={`${btnGhost} disabled:opacity-60`}>{decline.isPending ? "Sending…" : "Decline"}</button>
				</div>
			)}
		</div>
	);
}

export default function StudentHome() {
	const qc = useQueryClient();
	const { user } = useContext(UserContext);
	const { tenancy, data: myTenancies, isLoading, isError, error, refetch } = useMyTenancy();
	const tid = tenancy?._id;
	const [declinedEnd, setDeclinedEnd] = useState(false); // the refetch clears endProposedDate, so keep the confirmation here
	const tq = useTenancyQs();
	const invitedTo = (t) => t.status === "PENDING_ACCEPTANCE" && (t.pendingTenants ?? []).some((p) => idOf(p) === user?._id);
	// A follow-on tenancy (renewal) the user can still accept while another one is current.
	const followOn = tenancy?.status === "ACTIVE" ? (myTenancies ?? []).find((t) => t._id !== tid && invitedTo(t)) : null;
	const [reporting, setReporting] = useState(false);
	const [leaving, setLeaving] = useState(false);
	const [notice, setNotice] = useState(null);
	const returned = useCheckoutReturn();
	const ended = tenancy?.status === "ENDED";

	// An invited student is not a tenant yet: the bills and rent plan routes answer 403.
	const billsPending = tenancy?.status === "PENDING_ACCEPTANCE";
	const planQ = useQuery({ queryKey: ["rent-plan", tid], enabled: !!tid && !billsPending, queryFn: async () => (await api.get(`/payments/plan/${tid}`)).data });
	const paymentsQ = useQuery({ queryKey: ["my-payments"], queryFn: async () => (await api.get("/payments/mine")).data });
	const billsQ = useQuery({ queryKey: ["bills", tid], enabled: !!tid && !billsPending, queryFn: async () => (await api.get(`/bills/tenancy/${tid}`)).data });
	const contractsQ = useQuery({ queryKey: ["contracts", tid], enabled: !!tid && !billsPending, queryFn: async () => (await api.get(`/contracts/tenancy/${tid}`)).data });
	// Repairs routes check `tenants` only: an invited co-tenant gets 403.
	const isTenant = (tenancy?.tenants ?? []).some((t) => idOf(t) === user?._id);
	const repairsQ = useQuery({ queryKey: ["repairs", tid], enabled: !!tid && isTenant, staleTime: 5 * 60 * 1000, queryFn: async () => (await api.get(`/repairs/tenancy/${tid}`)).data });
	const appsQ = useMyApplications();

	const acceptTenancy = useMutation({
		mutationFn: (id = tid) => api.post(`/tenancies/${id}/accept`),
		onSuccess: () => {
			["student-tenancies", "rent-plan", "my-payments"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
			setNotice({ tone: "ok", text: "You've joined the tenancy. Rent starts once everyone has accepted." });
		},
		onError: (e) => setNotice({ tone: "warn", text: errMessage(e, "We couldn't accept this tenancy.") })
	});

	const declineTenancy = useMutation({
		mutationFn: (id = tid) => api.post(`/tenancies/${id}/decline`),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["student-tenancies"] });
			setNotice({ tone: "ok", text: "You declined. The tenancy is cancelled and your landlord has been told." });
		},
		onError: (e) => setNotice({ tone: "warn", text: errMessage(e, "We couldn't decline this tenancy.") })
	});
	const confirmDecline = (id) => window.confirm("Decline this tenancy? It is cancelled for everyone invited, and your landlord is told.") && declineTenancy.mutate(id);

	const [signing, setSigning] = useState(null);
	const sign = useMutation({
		mutationFn: (id) => api.post(`/contracts/${id}/sign`),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["contracts", tid] });
			setNotice({ tone: "ok", text: "Signed. Everyone in the house gets a copy." });
		},
		onError: (e) => setNotice({ tone: "warn", text: errMessage(e, "We couldn't sign this contract.") })
	});

	// Reminders and receipts live on the rent plan, the same record the Rent plan page edits.
	const planBody = planQ.data?.plan;
	const reminderDays = planBody?.remindDaysBefore ?? 3;
	const savePlan = useMutation({
		mutationFn: (patch) =>
			api.put(`/payments/plan/${tid}`, {
				frequency: planBody.frequency,
				autopay: planBody?.autopay,
				notifyEveryPayment: planBody?.notifyEveryPayment ?? true,
				remindDaysBefore: reminderDays,
				...patch
			}),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["rent-plan", tid] });
			qc.invalidateQueries({ queryKey: ["my-payments"] });
		},
		onError: (e) => setNotice({ tone: "warn", text: errMessage(e, "We couldn't save your notification settings.") })
	});

	if (isLoading) return <Page><Loading label="Loading your home" /></Page>;
	if (isError) return <Page><ErrorState error={error} onRetry={refetch} /></Page>;

	const first = user?.name?.split(" ")[0];
	if (!tenancy)
		return (
			<Page>
				<PageHeader eyebrow={`${greeting()}${first ? `, ${first}` : ""}`} title="My home" />
				<Notice notice={returned} />
				<Notice notice={notice} />
				<Card title="No tenancy yet">
					<p className="text-sm text-sk-text2">When a landlord accepts your household, your contract, rent, deposit and repairs all appear here.</p>
					<Link to="/student/find" className={`${btnPrimary} self-start`}>Find a home</Link>
				</Card>
				<ApplicationsCard apps={appsQ.data ?? []} loading={appsQ.isLoading} payments={paymentsQ.data ?? []} setNotice={setNotice} title="Your applications" />
			</Page>
		);

	const l = tenancy.listing ?? {};
	const landlord = tenancy.landlord ?? {};
	const plan = planQ.data;
	const mine = (paymentsQ.data ?? []).filter((p) => idOf(p.tenancy) === tid);
	const next = mine.find((p) => OPEN.includes(p.status)) ?? plan?.upcoming?.find((p) => OPEN.includes(p.status));
	const rentQ = [paymentsQ, planQ].find((q) => q.isError); // never derive rent status from a failed request
	const paidUp = !rentQ && !next && (ended || (!billsPending && !!plan)); // nothing open and the plan is loaded
	const lastPaid = [...mine].reverse().find((p) => p.status === "PAID");
	const bills = billsQ.data ?? [];
	const toPay = bills.filter((b) => !b.includedInRent && b.status !== "PAID" && !b.myPaid && b.myShare !== 0);
	const myBills = toPay.reduce((s, b) => s + (b.myShare ?? 0), 0);
	const contracts = (contractsQ.data ?? []).filter((c) => c.status !== "DRAFT");
	const withInventory = contracts.find((c) => c.inventory?.items?.length);
	const docs = tenancy.documents ?? [];
	const repairs = repairsQ.data ?? [];
	const nextYear = (appsQ.data ?? []).filter((a) => a._id !== idOf(tenancy.application));
	// Another live tenancy (e.g. next year's) the student can switch to via ?tenancy=<id>.
	const otherHome = (myTenancies ?? []).find((t) => t._id !== tid && t.status === "ACTIVE" && (!t.endDate || new Date(t.endDate).getTime() >= Date.now()));
	const otherL = otherHome?.listing ?? {};
	const signedByMe = (c) => (c.signatures ?? []).some((s) => idOf(s.user) === user?._id && s.signedAt);

	return (
		<Page className="!gap-[22px]">
			<PageHeader eyebrow={`${greeting()}${first ? `, ${first}` : ""}`} title={l.propertyTitle ?? l.streetAddress ?? "My home"}>
				<Link to="/student/inbox" className={btnGhost}>Message {landlord.name?.split(" ")[0] ?? "landlord"} (landlord)</Link>
			</PageHeader>

			<Notice notice={returned} />
			<Notice notice={notice} />
			{ended && <Notice notice={{ tone: "ok", text: `Your tenancy ended on ${londonDay(tenancy.endDate)}.` }} />}

			{tq && <Link to="/student/home" className="text-[13px] font-semibold text-sk-link no-underline">← Current home</Link>}
			{!tq && otherHome && (
				<Link to={`/student/home?tenancy=${otherHome._id}`} className="flex flex-col gap-1 rounded-2xl border border-sk-border bg-sk-card p-[18px] text-inherit no-underline">
					<span className="text-[13px] text-sk-muted">Next year's home</span>
					<span className="font-display text-[20px] font-semibold">{otherL.propertyTitle ?? otherL.streetAddress ?? "Your next home"}</span>
					<span className="text-[12.5px] text-sk-text2">From {fmtDay(otherHome.startDate)} · contract, rent plan and bills →</span>
				</Link>
			)}

			{followOn && (
				<Card title="Your landlord has set up your next tenancy" className="!gap-2.5">
					<span className="text-sm text-sk-text2">Starts {fmtDay(followOn.startDate)}. Accept to join it; rent for it starts once every tenant has accepted.</span>
					<div className="flex flex-wrap gap-2">
						<button type="button" onClick={() => acceptTenancy.mutate(followOn._id)} disabled={acceptTenancy.isPending || declineTenancy.isPending} className={`${btnPrimary} disabled:opacity-60`}>
							{acceptTenancy.isPending ? "Accepting…" : "Accept tenancy"}
						</button>
						<button type="button" onClick={() => confirmDecline(followOn._id)} disabled={acceptTenancy.isPending || declineTenancy.isPending} className={`${btnGhost} disabled:opacity-60`}>
							{declineTenancy.isPending ? "Declining…" : "Decline"}
						</button>
					</div>
				</Card>
			)}

			{tenancy.status === "PENDING_ACCEPTANCE" && (tenancy.pendingTenants ?? []).some((t) => idOf(t) === user?._id) && (
				<Card title="Your landlord has set up this tenancy" className="!gap-2.5">
					<span className="text-sm text-sk-text2">Accept to join it. Rent and the contract start once every tenant has accepted.</span>
					<div className="flex flex-wrap gap-2">
						<button type="button" onClick={() => acceptTenancy.mutate()} disabled={acceptTenancy.isPending || declineTenancy.isPending} className={`${btnPrimary} disabled:opacity-60`}>
							{acceptTenancy.isPending ? "Accepting…" : "Accept tenancy"}
						</button>
						<button type="button" onClick={() => confirmDecline(tid)} disabled={acceptTenancy.isPending || declineTenancy.isPending} className={`${btnGhost} disabled:opacity-60`}>
							{declineTenancy.isPending ? "Declining…" : "Decline"}
						</button>
					</div>
				</Card>
			)}

			<div className="grid gap-4" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
				<div className="flex flex-col gap-1.5 rounded-2xl bg-sk-card2 p-[18px]">
					<span className="text-[13px] text-sk-muted">{paidUp ? "Rent" : "Next rent"}{next ? ` · ${fmtDay(next.dueDate)}` : ""}</span>
					{rentQ ? <ErrorState error={rentQ.error} onRetry={() => rentQ.refetch()} /> : paidUp ? <span className="font-display text-[28px] font-semibold">All paid up</span> : <><span className="font-display text-[28px] font-semibold">{gbp(next?.amount ?? tenancy.monthlyRent)}</span>
					<span className={`text-[12.5px] ${next?.status === "LATE" || next?.status === "FAILED" ? "text-sk-warn" : "text-sk-ok"}`}>
						{plan?.plan ? `${PLAN_LABEL[plan.plan.frequency]} ${plan.plan.autopay ? (plan.autopayCardSaved ? "autopay on" : "· autopay starts after you pay once by card") : "· reminder before it's due"}` : "No rent plan yet"}
						{lastPaid ? ` · ${new Date(lastPaid.dueDate).toLocaleDateString("en-GB", { month: "long" })} paid` : ""}
						{next?.status === "LATE" ? " · overdue" : ""}
					</span></>}
					<div className="flex flex-wrap items-center gap-3 pt-1">
						{next && <PayNowButton payment={next} className="h-9 rounded-[10px] border-none bg-sk-accent px-3 text-[13px] font-semibold text-sk-on-accent" />}
						{!billsPending && !(ended && !next) && <Link to={`/student/home/rent${tq}`} className="text-[13px] font-semibold text-sk-link">Rent plan →</Link>}
						<Link to={`/student/home/receipts${tq}`} className="text-[13px] font-semibold text-sk-link">Receipts →</Link>
					</div>
				</div>
				<Link to={`/student/home/deposit${tq}`} className="flex flex-col gap-1.5 rounded-2xl border border-sk-border bg-sk-card p-[18px] text-inherit no-underline">
					<span className="text-[13px] text-sk-muted">Deposit</span>
					<span className="font-display text-[28px] font-semibold">{tenancy.depositAmount === 0 ? "No deposit" : gbp(tenancy.depositAmount)}</span>
					{tenancy.depositAmount !== 0 && <span className={`text-[12.5px] ${tenancy.depositProtectedAt ? "text-sk-ok" : "text-sk-warn"}`}>
						{tenancy.depositProtectedAt
							? `Protected with ${DEPOSIT_SCHEMES.find((s) => s.value === tenancy.depositScheme)?.label ?? "a scheme"}${docs.some((d) => d.type === "DEPOSIT_CERTIFICATE") ? " · certificate saved" : ""}`
							: "Not protected yet · see what to do"}
					</span>}
				</Link>
				{billsPending ? (
					<div className="flex flex-col gap-1.5 rounded-2xl border border-sk-border bg-sk-card p-[18px]">
						<span className="text-[13px] text-sk-muted">Your share of bills</span>
						<span className="text-[12.5px] text-sk-text2">Your household bills show here once you have a tenancy.</span>
					</div>
				) : (
				<Link to={`/student/home/bills${tq}`} className="flex flex-col gap-1.5 rounded-2xl border border-sk-border bg-sk-card p-[18px] text-inherit no-underline">
					<span className="text-[13px] text-sk-muted">Your share of bills</span>
					<span className="font-display text-[28px] font-semibold">{billsQ.isLoading ? "…" : billsQ.isError ? "Couldn't load" : gbp(myBills)}</span>
					{!billsQ.isError && <span className="text-[12.5px] text-sk-text2">
						{toPay.length ? `${toPay.length} to sort out · split ${tenancy.tenants?.length || l.numOfPeople || ""} ways` : l.billsIncluded ? "Bills included in rent" : "Nothing due right now"}
						{bills.some((b) => b.category === "COUNCIL_TAX" && b.includedInRent) || docs.some((d) => d.type === "COUNCIL_TAX_EXEMPTION") ? " · council tax exempt" : ""}
					</span>}
				</Link>
				)}
			</div>

			<div className="flex flex-wrap items-start gap-6">
				<div className="flex min-w-0 flex-[1.4_1_480px] flex-col gap-4">
					<Card title="Contract and documents">
						{contractsQ.isLoading && <Loading label="Loading contract" />}
						{contractsQ.isError && <ErrorState error={contractsQ.error} onRetry={() => contractsQ.refetch()} />}
						{contracts.map((c) => (
							<div key={c._id} className="flex items-center gap-3 border-b border-sk-hair pb-3">
								<FileIcon />
								<div className="flex min-w-0 flex-1 flex-col">
									<span className="truncate text-sm font-semibold">{c.title}</span>
									<span className="text-[12.5px] text-sk-muted">
										{c.status === "SIGNED"
											? `Signed by all ${c.signatures?.length ?? ""}`.trim()
											: `Sent ${fmtDate(c.sentAt)} · signed by ${(c.signatures ?? []).filter((s) => s.signedAt).length} of ${tenancy.tenants?.length ?? 0}`}
									</span>
								</div>
								{c.status === "SENT" && !signedByMe(c) && (signing === c._id ? (
									<div className="flex flex-col gap-2">
										<span className="text-[12.5px] text-sk-muted">Signing is your agreement to the terms in this document. Read it first.</span>
										<div className="flex gap-2">
											<button type="button" onClick={() => setSigning(null)} className="h-9 cursor-pointer rounded-[10px] border border-sk-border2 bg-transparent px-3 text-[13px] font-semibold text-sk-text">
												Cancel
											</button>
											<button type="button" onClick={() => { sign.mutate(c._id); setSigning(null); }} disabled={sign.isPending} className="h-9 cursor-pointer rounded-[10px] border-none bg-sk-accent px-3 text-[13px] font-semibold text-sk-on-accent disabled:opacity-60">
												Confirm and sign
											</button>
										</div>
									</div>
								) : (
									<button type="button" onClick={() => setSigning(c._id)} disabled={sign.isPending} className="h-9 cursor-pointer rounded-[10px] border-none bg-sk-accent px-3 text-[13px] font-semibold text-sk-on-accent disabled:opacity-60">
										Sign
									</button>
								))}
								{(c.url || c.key) && (
									<button type="button" onClick={() => openFile(c)} className="flex h-9 cursor-pointer items-center rounded-[10px] border border-sk-border2 bg-transparent px-3 text-[13px] font-semibold text-sk-text no-underline">
										Open
									</button>
								)}
							</div>
						))}
						{docs.map((d) => (
							<div key={d.key ?? d.url ?? d.type} className="flex items-center gap-3 border-b border-sk-hair pb-3 last:border-none last:pb-0">
								<FileIcon />
								<div className="flex min-w-0 flex-1 flex-col">
									<span className="truncate text-sm font-semibold">{d.title || DOC_LABEL[d.type] || d.type}</span>
									<span className="text-[12.5px] text-sk-muted">{SOURCE_LABEL[d.source] ?? "Saved"}{d.addedAt ? ` ${fmtDate(d.addedAt)}` : ""}</span>
									{d.type === "TENANCY_AGREEMENT" && d.confirmedByLandlord === false && <Chip tone="warn" className="mt-1 self-start">From email — awaiting landlord confirmation</Chip>}
								</div>
								{(d.url || d.key) && (
									<button type="button" onClick={() => openFile(d)} className="flex h-9 cursor-pointer items-center rounded-[10px] border border-sk-border2 bg-transparent px-3 text-[13px] font-semibold text-sk-text no-underline">
										Open
									</button>
								)}
							</div>
						))}
						{!contractsQ.isLoading && !contractsQ.isError && contracts.length === 0 && !docs.length && (
							<span className="text-sm text-sk-text2">No documents yet. Anything your landlord sends by email is filed here once your email is connected.</span>
						)}
						<AdviceCard topic="contract" tenancyId={tid} />
					</Card>

					{withInventory && (
						<Card title="Check-in inventory" className="!gap-2.5">
							{withInventory.inventory.items.map((i) => (
								<div key={`${i.room}-${i.item}`} className="flex justify-between gap-3 text-sm">
									<span className="text-sk-text2">{i.room} · {i.item}</span>
									<span className="font-semibold">{i.condition}</span>
								</div>
							))}
							<span className="text-[12.5px] text-sk-muted">Recorded {fmtDate(withInventory.inventory.recordedAt)}. Check it and tell your landlord about anything missing.</span>
						</Card>
					)}

					<Card className="!gap-2.5">
						<div className="flex items-center justify-between">
							<h2 className="font-display text-lg font-semibold">Repairs</h2>
							{!ended && isTenant && <button type="button" onClick={() => setReporting(true)} className="h-9 cursor-pointer rounded-[10px] border-none bg-sk-accent px-3 text-[13px] font-semibold text-sk-on-accent">Report a problem</button>}
						</div>
						{repairsQ.isLoading && <Loading label="Loading repairs" />}
						{repairsQ.isError && <ErrorState error={repairsQ.error} onRetry={() => repairsQ.refetch()} />}
						{isTenant && !repairsQ.isLoading && !repairsQ.isError && repairs.length === 0 && <span className="text-sm text-sk-text2">Nothing reported. If something breaks, report it here and your landlord is told straight away.</span>}
						{repairs.map((r) => (
							<div key={r._id} className="flex flex-col gap-1.5 text-sm">
							<div className="flex justify-between gap-2.5">
								<span>{r.title}</span>
								<span className={`shrink-0 font-semibold ${r.status === "FIXED" ? "text-sk-ok" : "text-sk-warn"}`}>
									{r.status === "FIXED"
										? `Fixed ${fmtDate(r.fixedAt ?? r.updatedAt)}`
										: r.status === "SCHEDULED" && r.scheduledFor
											? `Visit ${new Date(r.scheduledFor).toLocaleString("en-GB", { timeZone: "Europe/London", weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`
											: `Reported ${fmtDate(r.createdAt)}`}
								</span>
							</div>
							<RepairPhotoThumbs urls={r.photoUrls} />
							</div>
						))}
					</Card>
					{tenancy.status === "ACTIVE" && <Card className="!gap-2.5">
						<h2 className="font-display text-lg font-semibold">Moving out</h2>
						{tenancy.endProposedDate && !tenancy.endAgreedAt && <EndProposal tenancy={tenancy} userId={user?._id} onDeclined={() => setDeclinedEnd(true)} />}
						{declinedEnd && !tenancy.endProposedDate && <span className="text-[12.5px] text-sk-muted">You declined. Your landlord has been told and your tenancy continues as before.</span>}
						{tenancy.noticeGivenAt ? (
							<span className="text-sm text-sk-text2">Your tenancy ends on {londonDay(tenancy.endDate)}.</span>
						) : tenancy.noticeEndDate ? (
							<>
								<span className="text-sm text-sk-text2">Notice given for {londonDay(tenancy.noticeEndDate)}. {(tenancy.noticeFrom ?? []).length} of {tenancy.tenants?.length ?? 0} housemates have given notice.</span>
								{!(tenancy.noticeFrom ?? []).some((u) => idOf(u) === user?._id) && (
									<button type="button" onClick={() => setLeaving(true)} className={`${btnGhost} self-start`}>Confirm notice for {londonDay(tenancy.noticeEndDate)}</button>
								)}
							</>
						) : tenancy.periodic === false && l.nation === "NORTHERN_IRELAND" ? (
							<span className="text-sm text-sk-text2">Your fixed term ends on {londonDay(tenancy.endDate)}.</span>
						) : (
							tenancy.status === "ACTIVE" && (l.nation !== "SCOTLAND" || isoDay() >= isoDay(tenancy.startDate)) && <button type="button" onClick={() => setLeaving(true)} className={`${btnGhost} self-start`}>Give notice</button>
						)}
					</Card>}
				</div>

				<aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
					<ApplicationsCard apps={nextYear} loading={appsQ.isLoading} payments={paymentsQ.data ?? []} setNotice={setNotice} title="Next year" />
					{!billsPending && <section className="flex flex-col gap-2.5 rounded-2xl bg-sk-card2 p-5">
						<h2 className="font-display text-lg font-semibold">Payment notifications</h2>
						<Check
							checked={reminderDays > 0}
							disabled={!planBody || savePlan.isPending}
							onChange={(on) => savePlan.mutate({ remindDaysBefore: on ? 3 : 0 })}
						>
							{reminderDays > 0 ? `Remind me ${reminderDays} days before rent` : "Remind me before rent"}
						</Check>
						<Check checked={planBody?.notifyEveryPayment ?? true} disabled={!planBody || savePlan.isPending} onChange={(on) => savePlan.mutate({ notifyEveryPayment: on })}>
							Receipt every time I pay
						</Check>
					</section>}
				</aside>
			</div>

			{leaving && <NoticeModal tenancy={tenancy} onClose={() => setLeaving(false)} />}
			{reporting && <ReportRepairModal tenancyId={tid} onClose={() => setReporting(false)} />}
		</Page>
	);
}
