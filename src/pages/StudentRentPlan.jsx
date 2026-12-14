import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, Chip, ErrorState, Loading, Page, PageHeader, btnGhost, btnPrimary, btnSmGhost, textareaField } from "../components/sk.jsx";
import { uploadRepairPhoto } from "../components/RepairPhotos.jsx";
import { AdviceCard, Modal, Notice, PayNowButton } from "../components/StudentBits.jsx";
import { api, errMessage, fmtDate, gbp, isOverdue } from "../lib/landlord.js";
import { PLAN_LABEL, useMyTenancy, useTenancyQs } from "../lib/student.js";

const OPTIONS = [
	{ value: "MONTHLY", months: 1, hint: "Pay each month" },
	{ value: "SIX_MONTHS", months: 6, hint: "Two payments a year" },
	{ value: "YEARLY", months: 12, hint: "One payment a year" }
];
const STATUS = {
	PAID: { text: "Paid", tone: "text-sk-ok" },
	SCHEDULED: { text: "Scheduled", tone: "text-sk-text2" },
	PENDING: { text: "Processing", tone: "text-sk-text2" },
	LATE: { text: "Overdue", tone: "text-sk-warn" },
	FAILED: { text: "Failed", tone: "text-sk-warn" }
};

const PROOF_ACCEPT = "application/pdf,image/jpeg,image/png,image/webp";
const fmtSortCode = (c) => c.replace(/(\d\d)(?=\d)/g, "$1-");

// One bank detail with a copy button.
function CopyRow({ label, value, copy = value }) {
	const [copied, setCopied] = useState(false);
	return (
		<div className="flex items-center justify-between gap-3 border-b border-sk-hair pb-2 last:border-none last:pb-0">
			<span className="flex min-w-0 flex-col">
				<span className="text-[12.5px] text-sk-muted">{label}</span>
				<span className="break-all font-mono text-sm font-semibold">{value}</span>
			</span>
			<button
				type="button"
				aria-label={`Copy ${label.toLowerCase()}`}
				onClick={() => navigator.clipboard?.writeText(copy).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); }, () => {})}
				className={`${btnSmGhost} shrink-0`}
			>
				<span aria-live="polite">{copied ? "Copied" : "Copy"}</span>
			</button>
		</div>
	);
}

// "I've paid": a note and an optional proof file (uploaded privately), sent as a dispute.
function DisputeModal({ payment, onClose, onDone }) {
	const [note, setNote] = useState("");
	const [file, setFile] = useState(null);
	const [error, setError] = useState("");
	const send = useMutation({
		mutationFn: async () => {
			const proofKey = file ? await uploadRepairPhoto(file) : undefined;
			await api.post(`/payments/${payment._id}/dispute`, { note: note.trim(), proofKey });
		},
		onSuccess: onDone,
		onError: (e) => setError(errMessage(e, e.message || "We couldn't send this."))
	});
	const pick = (f) => {
		setError("");
		if (f && f.size > 15 * 1024 * 1024) return setError("Files can be up to 15 MB.");
		if (f && !PROOF_ACCEPT.split(",").includes(f.type)) return setError("Use a PDF or a photo (JPEG, PNG or WebP).");
		setFile(f ?? null);
	};
	return (
		<Modal title="I've paid" onClose={onClose}>
			<form className="flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); if (note.trim()) send.mutate(); }}>
				<span className="text-sm text-sk-text2">{gbp(payment.amount)} due {fmtDate(payment.dueDate)}. Your landlord and Seek will check it.</span>
				<label className="flex flex-col gap-1 text-[13px] font-semibold">
					What did you pay, and when?
					<textarea value={note} onChange={(e) => setNote(e.target.value)} required maxLength={1000} rows={4} placeholder="e.g. Paid £650 by bank transfer on 2 Dec, reference SEEK-A1B2C3" className={`${textareaField} font-normal`} />
				</label>
				<label className="flex flex-col gap-1 text-[13px] font-semibold">
					Proof (optional)
					<input type="file" accept={PROOF_ACCEPT} onChange={(e) => pick(e.target.files?.[0])} className="text-sm font-normal" />
					<span className="text-[12.5px] font-normal text-sk-muted">A screenshot or PDF of the transfer. Only your landlord and Seek see it.</span>
				</label>
				{error && <span role="alert" className="text-[13px] text-sk-warn">{error}</span>}
				<button type="submit" disabled={send.isPending || !note.trim()} className={`${btnPrimary} self-start disabled:opacity-60`}>{send.isPending ? "Sending…" : "Send"}</button>
			</form>
		</Modal>
	);
}

const Toggle = ({ checked, onChange, children }) => (
	<label className="flex min-h-9 items-center gap-2.5 text-sm">
		<input type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="h-[18px] w-[18px] accent-[var(--sk-accent)]" />
		{children}
	</label>
);

export default function StudentRentPlan() {
	const qc = useQueryClient();
	const { tenancy, isLoading, isError, error, refetch } = useMyTenancy();
	const tq = useTenancyQs();
	const tid = tenancy?._id;
	const paidQ = useQuery({ queryKey: ["my-payments"], enabled: !!tid, queryFn: async () => (await api.get("/payments/mine")).data });
	const planQ = useQuery({ queryKey: ["rent-plan", tid], enabled: !!tid, queryFn: async () => (await api.get(`/payments/plan/${tid}`)).data });
	const [form, setForm] = useState(null);
	const [notice, setNotice] = useState(null);
	const [receipt, setReceipt] = useState(null);
	const [disputing, setDisputing] = useState(null);

	useEffect(() => {
		const p = planQ.data?.plan;
		if (planQ.data && !form)
			setForm({
				frequency: p?.frequency ?? "MONTHLY",
				autopay: p?.autopay ?? true,
				notifyEveryPayment: p?.notifyEveryPayment ?? true,
				remindDaysBefore: p?.remindDaysBefore ?? 3
			});
	}, [planQ.data, form]);

	const save = useMutation({
		mutationFn: (body) => api.put(`/payments/plan/${tid}`, body),
		onSuccess: () => {
			setNotice({ tone: "ok", text: "Rent plan saved." });
			qc.invalidateQueries({ queryKey: ["rent-plan", tid] });
			qc.invalidateQueries({ queryKey: ["my-payments"] });
		},
		onError: (e) => setNotice({ tone: "warn", text: errMessage(e, "We couldn't save your rent plan.") })
	});

	if (isLoading || (tid && planQ.isLoading)) return <Page><Loading label="Loading your rent plan" /></Page>;
	if (isError) return <Page><ErrorState error={error} onRetry={refetch} /></Page>;
	if (planQ.isError) return <Page><ErrorState error={planQ.error} onRetry={() => planQ.refetch()} /></Page>;
	if (!tenancy)
		return (
			<Page>
				<PageHeader eyebrow="My home" title="Rent plan" />
				<Card><span className="text-sm text-sk-text2">You'll set up rent once you have a tenancy.</span></Card>
			</Page>
		);

	const data = planQ.data;
	const allowed = data?.allowedFrequencies ?? ["MONTHLY"];
	const rent = data?.monthlyRent ?? tenancy.monthlyRent;
	const set = (patch) => setForm((f) => ({ ...f, ...patch }));
	const upcoming = data?.upcoming ?? [];
	const bank = data?.bankTransfer;
	const nextRef = upcoming.find((p) => p.kind === "RENT" && p.status !== "PAID" && p.reference)?.reference;
	// Switching to a plan paid ahead needs the tenant's explicit consent, recorded by the backend.
	const needsConsent = !!form && form.frequency !== "MONTHLY" && form.frequency !== (data?.plan?.frequency ?? "MONTHLY");
	const history = (paidQ.data ?? []).filter((p) => p.status === "PAID" && String(p.tenancy?._id ?? p.tenancy) === String(tid)).sort((a, b) => new Date(b.paidAt) - new Date(a.paidAt));
	// Arrears of another tenancy (e.g. one that has ended) stay payable: point to its rent page.
	const arrears = (paidQ.data ?? []).find((p) => p.tenancy && String(p.tenancy._id ?? p.tenancy) !== String(tid) && (["LATE", "FAILED"].includes(p.status) || (p.lateFlaggedAt && !p.lateResolvedAt && ["SCHEDULED", "PENDING"].includes(p.status))));
	const arrearsPlace = arrears?.tenancy?.listing?.propertyTitle || arrears?.tenancy?.listing?.streetAddress || "another home";

	return (
		<Page className="!gap-[22px]">
			<PageHeader eyebrow={<Link to={`/student/home${tq}`} className="text-sk-link no-underline">← My home</Link>} title="Rent plan" />
			<Notice notice={notice} />
			{arrears && (
				<div role="status" className="rounded-xl bg-sk-warn-bg p-3 text-sm text-sk-warn">
					You have unpaid rent of {gbp(arrears.amount)} for {arrearsPlace}.{" "}
					<Link to={`/student/home/rent?tenancy=${encodeURIComponent(String(arrears.tenancy._id ?? arrears.tenancy))}`} className="font-semibold text-sk-warn underline">Open its rent page</Link>
				</div>
			)}

			<div className="flex flex-wrap items-start gap-6">
				<div className="flex min-w-0 flex-[1.4_1_480px] flex-col gap-4">
					<Card title="How you pay">
						<span className="text-[13px] font-semibold text-sk-text2">Paying ahead is optional — you choose. Monthly is always available.</span>
						<fieldset className="m-0 flex flex-col gap-2.5 border-none p-0">
							<legend className="sr-only">Payment frequency</legend>
							{OPTIONS.map((o) => {
								const locked = !allowed.includes(o.value);
								const on = form?.frequency === o.value;
								return (
									<label
										key={o.value}
										className={`flex items-center gap-3 rounded-xl border-2 p-3.5 ${on ? "border-sk-accent bg-sk-tint" : "border-sk-border bg-sk-card"} ${locked ? "cursor-not-allowed opacity-55" : "cursor-pointer"}`}
									>
										<input type="radio" name="frequency" value={o.value} checked={on} disabled={locked} onChange={() => set({ frequency: o.value, consent: false })} className="h-[18px] w-[18px] accent-[var(--sk-accent)]" />
										<span className="flex flex-1 flex-col">
											<span className="text-sm font-semibold">{PLAN_LABEL[o.value]}</span>
											<span className="text-[12.5px] text-sk-muted">{locked ? "Not allowed for this home" : o.hint}</span>
										</span>
										<span className="font-display text-lg font-semibold">{gbp(rent * o.months)}</span>
									</label>
								);
							})}
						</fieldset>
						{needsConsent && (
							<label className="flex cursor-pointer items-start gap-2.5 rounded-xl bg-sk-card2 p-3 text-[13px] leading-snug text-sk-text">
								<input type="checkbox" checked={!!form.consent} onChange={(e) => set({ consent: e.target.checked })} className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--sk-accent)]" />
								{data.consentText}
							</label>
						)}
						{data?.restrictionReason && (
							<div className="rounded-xl bg-sk-card2 p-3 text-[13px] leading-snug text-sk-text2">
								<strong className="text-sk-text">Why only monthly? </strong>
								{data.restrictionReason}
							</div>
						)}
					</Card>

					{(bank || data?.bankTransferInstructions) && (
						<Card title="Pay by bank transfer" className="!gap-2.5">
							{bank && (
								<div className="flex flex-col gap-2">
									<CopyRow label="Account name" value={bank.accountName} />
									<CopyRow label="Sort code" value={fmtSortCode(bank.sortCode)} copy={bank.sortCode} />
									<CopyRow label="Account number" value={bank.accountNumber} />
									{nextRef && <CopyRow label="Reference for your next payment" value={nextRef} />}
								</div>
							)}
							{data?.bankTransferInstructions && <p className="m-0 whitespace-pre-wrap text-sm leading-normal text-sk-text2">{data.bankTransferInstructions}</p>}
							<span className="text-[12.5px] text-sk-muted">Seek does not process bank transfers. Use the reference so your landlord can match it; they mark it received once it arrives.</span>
						</Card>
					)}

					{form && (
						<Card title="Reminders and receipts" className="!gap-2.5">
							<div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Autopay">
								{[
									[true, "Autopay on the due date"],
									[false, "Remind me, I'll pay"]
								].map(([v, label]) => (
									<button
										key={label}
										type="button"
										role="radio"
										aria-checked={form.autopay === v}
										onClick={() => set({ autopay: v })}
										className={`h-[38px] cursor-pointer rounded-full px-3.5 text-[13px] ${form.autopay === v ? "border-none bg-sk-accent font-semibold text-sk-on-accent" : "border border-sk-border2 bg-transparent text-sk-text"}`}
									>
										{label}
									</button>
								))}
							</div>
							{form.autopay && !data?.autopayCardSaved && <span className="text-[12.5px] text-sk-warn">Autopay starts after you pay once by card. Until then, pay each rent yourself.</span>}
							<Toggle checked={form.notifyEveryPayment} onChange={(v) => set({ notifyEveryPayment: v })}>Notify me every payment</Toggle>
							<label className="flex min-h-9 items-center gap-2.5 text-sm">
								Remind me
								<input
									type="number"
									min={0}
									max={14}
									value={form.remindDaysBefore}
									onChange={(e) => set({ remindDaysBefore: Math.max(0, Math.min(14, Number(e.target.value) || 0)) })}
									className="h-9 w-16 rounded-[10px] border border-sk-border2 bg-sk-card px-2 text-sm text-sk-text"
								/>
								days before rent is due
							</label>
							<button type="button" onClick={() => save.mutate(form)} disabled={save.isPending || (needsConsent && !form.consent)} className={`${btnPrimary} self-start disabled:opacity-60`}>
								{save.isPending ? "Saving…" : data?.exists ? "Save changes" : "Confirm plan"}
							</button>
						</Card>
					)}
				</div>

				<aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
					<Card title="Upcoming payments" className="!gap-3">
						{upcoming.length === 0 && <span className="text-sm text-sk-text2">No payments scheduled yet. Confirm your plan to schedule them.</span>}
						{upcoming.map((p) => (
							<div key={p._id} className="flex flex-col gap-1.5 border-b border-sk-hair pb-3 last:border-none last:pb-0">
								<div className="flex items-center justify-between gap-2 text-sm">
									<span className="flex flex-col">
										<span className="font-semibold">{gbp(p.amount)}{p.kind === "DEPOSIT" && " · Deposit"}</span>
										<span className="text-[12.5px] text-sk-muted">
											Due {fmtDate(p.dueDate)}
											{p.coversMonths > 1 ? ` · covers ${p.coversMonths} months` : ""}
										</span>
										{p.holdingDepositCredit > 0 && <span className="text-[12.5px] text-sk-ok">Holding deposit {gbp(p.holdingDepositCredit)} applied to first rent</span>}
										{p.reference && p.status !== "PAID" && <span className="font-mono text-[12px] text-sk-muted">Ref {p.reference}</span>}
									</span>
									<span className={`text-[13px] font-semibold ${STATUS[p.status]?.tone ?? ""}`}>{STATUS[p.status]?.text ?? p.status}</span>
								</div>
								{p.lateFlaggedAt && !p.lateResolvedAt && p.dispute?.status !== "OPEN" && (
									<div role="status" className="rounded-lg bg-sk-warn-bg p-2.5 text-[13px] font-semibold text-sk-warn">Your landlord says this rent hasn't arrived.</div>
								)}
								{p.dispute?.status === "OPEN" && <div role="status" className="rounded-lg bg-sk-card2 p-2.5 text-[13px] text-sk-text2">You sent proof. Your landlord and Seek are checking it.</div>}
								{p.dispute?.status === "REJECTED" && p.status !== "PAID" && <div role="status" className="rounded-lg bg-sk-warn-bg p-2.5 text-[13px] text-sk-warn">Your landlord hasn't found the transfer.</div>}
								<div className="flex flex-wrap gap-2">
									{p.kind === "DEPOSIT" && data?.depositByCard === false ? (
										p.status !== "PAID" && <span className="text-[12.5px] text-sk-text2">Pay this by bank transfer. Your landlord confirms it when it arrives.</span>
									) : (
										<PayNowButton payment={p} className="h-9 self-start rounded-[10px] border border-sk-border2 bg-transparent px-3 text-[13px] font-semibold text-sk-text" />
									)}
									{p.kind !== "DEPOSIT" && (isOverdue(p) || (p.lateFlaggedAt && !p.lateResolvedAt)) && p.status !== "PENDING" && p.dispute?.status !== "OPEN" && (
										<button type="button" onClick={() => setDisputing(p)} className="h-9 cursor-pointer rounded-[10px] border border-sk-border2 bg-transparent px-3 text-[13px] font-semibold text-sk-text">I've paid — send proof</button>
									)}
								</div>
							</div>
						))}
						{data?.mode === "simulated" && <span className="text-[12px] text-sk-muted">Test mode: payments are simulated and no card is charged.</span>}
					</Card>
					{history.length > 0 && (
						<Card title="Payment history" className="!gap-3">
							<Link to={`/student/home/receipts${tq}`} className="text-[13px] font-semibold text-sk-link">All receipts →</Link>
							{history.map((p) => (
								<div key={p._id} className="flex items-center justify-between gap-2 border-b border-sk-hair pb-3 text-sm last:border-none last:pb-0">
									<span className="flex flex-col">
										<span className="font-semibold">{gbp(p.amount)}</span>
										<span className="text-[12.5px] text-sk-muted">{p.kind === "HOLDING_DEPOSIT" ? "Holding deposit" : p.kind === "DEPOSIT" ? "Deposit" : "Rent"} · paid {fmtDate(p.paidAt)}</span>
										{p.holdingDepositCredit > 0 && <span className="text-[12.5px] text-sk-ok">Holding deposit {gbp(p.holdingDepositCredit)} applied to first rent</span>}
									</span>
									<span className="flex items-center gap-2">
									{p.refundedAt && <Chip tone="muted">{p.refundedAmount > 0 && p.refundedAmount < p.amount ? `Partially refunded · ${gbp(p.refundedAmount)}` : "Refunded"}</Chip>}
									<button type="button" onClick={() => setReceipt(p)} className="cursor-pointer border-none bg-transparent p-0 text-[13px] font-semibold text-sk-link">Receipt</button>
								</span>
								</div>
							))}
						</Card>
					)}
					<AdviceCard topic="rent" tenancyId={tid} />
				</aside>
			</div>
			{disputing && (
				<DisputeModal
					payment={disputing}
					onClose={() => setDisputing(null)}
					onDone={() => {
						setDisputing(null);
						setNotice({ tone: "ok", text: "Sent. Your landlord and Seek will check it." });
						qc.invalidateQueries({ queryKey: ["rent-plan", tid] });
					}}
				/>
			)}
			{receipt && (
				<Modal title="Receipt" onClose={() => setReceipt(null)}>
					<style>{"@media print{body *{visibility:hidden}#receipt,#receipt *{visibility:visible}#receipt{position:fixed;inset:0;padding:24px;background:#fff;color:#000}}"}</style>
					<dl id="receipt" className="flex flex-col gap-2 text-sm">
						<div className="flex justify-between gap-3"><dt className="text-sk-muted">Amount paid</dt><dd className="font-semibold">{gbp(receipt.amount)}</dd></div>
						<div className="flex justify-between gap-3"><dt className="text-sk-muted">Paid on</dt><dd>{fmtDate(receipt.paidAt)}</dd></div>
						<div className="flex justify-between gap-3"><dt className="text-sk-muted">For</dt><dd>{receipt.kind === "HOLDING_DEPOSIT" ? "Holding deposit" : receipt.kind === "DEPOSIT" ? "Deposit" : "Rent"} · due {fmtDate(receipt.dueDate)}</dd></div>
						<div className="flex justify-between gap-3"><dt className="text-sk-muted">Reference</dt><dd className="break-all font-mono text-[12.5px]">{receipt._id}</dd></div>
					</dl>
					<button type="button" onClick={() => window.print()} className={`${btnGhost} self-start`}>Print</button>
				</Modal>
			)}
		</Page>
	);
}
