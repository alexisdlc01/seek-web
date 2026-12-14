import { useContext, useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, Chip, Empty, ErrorState, Loading, Page, PageHeader, btnSmGhost, btnSmPrimary } from "../components/sk.jsx";
import { DEPOSIT_SCHEMES, schemesFor, api, engineerLink, errMessage, fmtDate, londonDay, londonToIso, depositRules, fmtDay, gbp, openAttachment } from "../lib/landlord.js";
import { tenanciesControllerBankTransferInstructionsMutation } from "../client/@tanstack/react-query.gen";
import { tenanciesControllerConfirmDocument, tenanciesControllerEnd } from "../client/sdk.gen";
import DateField from "../components/DateField.jsx";
import UserContext from "../context/UserContext.jsx";

const SCHEME_LABEL = Object.fromEntries(DEPOSIT_SCHEMES.map((s) => [s.value, s.label]));
const CONTRACT_TONE = { DRAFT: "muted", SENT: "warn", SIGNED: "ok" };
const CONTRACT_LABEL = { DRAFT: "Draft", SENT: "Waiting for signatures", SIGNED: "Signed" };
const SEVERITY_TEXT = { high: "text-sk-danger", medium: "text-sk-warn", low: "text-sk-text2" };

// Dates are stored as 00:00 London: read and send them as London calendar days, whatever the browser zone.
const toDateInput = (iso) => (iso ? londonDay(iso) : "");
const todayDateInput = () => londonDay();

const openDocument = doc => openAttachment(doc).catch(e => window.alert(errMessage(e, "We couldn't open this document.")));

function DepositForm({ tenancy, onDone }) {
	const qc = useQueryClient();
	const allowed = schemesFor(tenancy.listing?.nation);
	const [scheme, setScheme] = useState(allowed.some((s) => s.value === tenancy.depositScheme) ? tenancy.depositScheme : allowed[0].value);
	const [reference, setReference] = useState(tenancy.depositReference || "");
	const [protectedAt, setProtectedAt] = useState(toDateInput(tenancy.depositProtectedAt));
	const [receivedAt, setReceivedAt] = useState(toDateInput(tenancy.depositReceivedAt));
	const save = useMutation({
		mutationFn: () =>
			api.patch(`/tenancies/${tenancy._id}/deposit`, {
				depositScheme: scheme,
				depositReference: reference.trim(),
				...(protectedAt ? { depositProtectedAt: londonToIso(`${protectedAt}T00:00`) } : {}),
				...(receivedAt ? { depositReceivedAt: londonToIso(`${receivedAt}T00:00`) } : {})
			}),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["landlord-tenancies"] });
			qc.invalidateQueries({ queryKey: ["landlord-overview"] });
			onDone();
		}
	});
	const input = "h-10 rounded-[10px] border border-sk-border2 bg-sk-bg px-3 text-[13.5px] text-sk-text";
	return (
		<form
			className="flex flex-col gap-3 rounded-xl bg-sk-card2 p-3"
			onSubmit={(e) => {
				e.preventDefault();
				save.mutate();
			}}
		>
			<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
				<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
					Scheme
					<select value={scheme} onChange={(e) => setScheme(e.target.value)} className={input}>
						{allowed.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
					</select>
				</label>
				<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
					Reference
					<input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={60} required className={input} />
				</label>
				<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
					Received on
					<DateField value={receivedAt} onChange={setReceivedAt} className="h-10 text-[13.5px]" />
				</label>
				<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
					Protected on
					<DateField value={protectedAt} onChange={setProtectedAt} max={todayDateInput()} className="h-10 text-[13.5px]" />
					<span className="text-[12.5px] text-sk-muted">Leave empty until the scheme confirms protection.</span>
				</label>
			</div>
			{save.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(save.error)}</span>}
			<div className="flex gap-2">
				<button type="submit" className={btnSmPrimary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save deposit"}</button>
				<button type="button" className={btnSmGhost} onClick={onDone}>Cancel</button>
			</div>
		</form>
	);
}

function EnergyForm({ tenancy }) {
	const qc = useQueryClient();
	const [energy, setEnergy] = useState(tenancy.energyAllowance != null ? String(tenancy.energyAllowance / 100) : "");
	const save = useMutation({
		mutationFn: () => api.patch(`/tenancies/${tenancy._id}/energy-allowance`, { energyAllowance: energy === "" ? null : Math.round(Number(energy) * 100) }),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["landlord-tenancies"] })
	});
	return (
		<form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
			<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
				Energy allowance (£/month)
				<input type="number" min={0} step="0.01" value={energy} onChange={(e) => setEnergy(e.target.value)} className="h-10 rounded-[10px] border border-sk-border2 bg-sk-bg px-3 text-[13.5px] text-sk-text" />
			</label>
			<button type="submit" className={btnSmPrimary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save allowance"}</button>
			{save.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(save.error)}</span>}
		</form>
	);
}

function BankTransferForm({ tenancy }) {
	const qc = useQueryClient();
	const [instructions, setInstructions] = useState(tenancy.bankTransferInstructions ?? "");
	const [account, setAccount] = useState({
		accountName: tenancy.bankTransfer?.accountName ?? "",
		sortCode: tenancy.bankTransfer?.sortCode ?? "",
		accountNumber: tenancy.bankTransfer?.accountNumber ?? ""
	});
	const [invalid, setInvalid] = useState("");
	const save = useMutation({
		...tenanciesControllerBankTransferInstructionsMutation(),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["landlord-tenancies"] })
	});
	const [byCard, setByCard] = useState(tenancy.depositByCard !== false);
	const cardSetting = useMutation({
		mutationFn: (on) => api.patch(`/tenancies/${tenancy._id}/bank-transfer-instructions`, { depositByCard: on }),
		onMutate: (on) => setByCard(on),
		onError: (_e, on) => setByCard(!on),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["landlord-tenancies"] })
	});
	const { user } = useContext(UserContext);
	const setField = (k, v) => setAccount((a) => ({ ...a, [k]: v }));
	// Owner-only on the backend: team members never receive the details.
	if (user?.teamOf) {
		return (
			<div className="flex flex-col gap-1 text-[13px]">
				<span className="font-semibold">Bank transfer</span>
				<span className="text-[12.5px] text-sk-muted">Only the account owner can see and change the rent bank details.</span>
			</div>
		);
	}
	const input = "h-10 rounded-[10px] border border-sk-border2 bg-sk-bg px-3 text-[13.5px] text-sk-text";
	return (
		<form className="flex flex-col gap-2" onSubmit={(e) => {
			e.preventDefault();
			const accountName = account.accountName.trim();
			const sortCode = account.sortCode.replace(/[\s-]/g, "");
			const accountNumber = account.accountNumber.replace(/\s/g, "");
			const empty = !accountName && !sortCode && !accountNumber;
			const problem = empty ? "" : !accountName ? "Add the account name." : !/^\d{6}$/.test(sortCode) ? "The sort code needs 6 digits." : !/^\d{8}$/.test(accountNumber) ? "The account number needs 8 digits." : "";
			setInvalid(problem);
			if (problem) return;
			save.mutate({ path: { id: tenancy._id }, body: { bankTransferInstructions: instructions.trim(), bankTransfer: empty ? null : { accountName, sortCode, accountNumber } } });
		}}>
			<label className="flex min-h-11 cursor-pointer items-start gap-2.5 rounded-xl bg-sk-card2 p-3 text-[13px]">
				<input type="checkbox" checked={byCard} disabled={cardSetting.isPending} onChange={(e) => cardSetting.mutate(e.target.checked)} className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--sk-accent)]" />
				<span className="flex flex-col gap-0.5">
					<span className="font-semibold">Tenants can pay the deposit by card or Apple Pay</span>
					<span className="text-[12.5px] text-sk-text2">{byCard ? "Stripe's card fee comes out of your payout. Bank transfer stays available." : "Bank transfer only. Use Mark received on the Rent page once the money arrives."}</span>
				</span>
			</label>
			{cardSetting.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(cardSetting.error, "We couldn't save this setting.")}</span>}
			<span className="text-[13px] font-semibold">Bank transfer</span>
			<span className="text-[12.5px] text-sk-text2">Only your tenants see these details. Leave all three empty to remove them.</span>
			<div className="flex flex-wrap gap-2">
				<label className="flex min-w-[180px] flex-[2_1_180px] flex-col gap-1 text-[12.5px] text-sk-muted">
					Account name
					<input value={account.accountName} onChange={(e) => setField("accountName", e.target.value)} maxLength={140} autoComplete="off" className={input} />
				</label>
				<label className="flex min-w-[110px] flex-[1_1_110px] flex-col gap-1 text-[12.5px] text-sk-muted">
					Sort code
					<input value={account.sortCode} onChange={(e) => setField("sortCode", e.target.value)} inputMode="numeric" placeholder="12-34-56" maxLength={8} autoComplete="off" className={input} />
				</label>
				<label className="flex min-w-[130px] flex-[1_1_130px] flex-col gap-1 text-[12.5px] text-sk-muted">
					Account number
					<input value={account.accountNumber} onChange={(e) => setField("accountNumber", e.target.value)} inputMode="numeric" placeholder="12345678" maxLength={9} autoComplete="off" className={input} />
				</label>
			</div>
			<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
				Note for tenants (optional)
				<textarea
					value={instructions}
					onChange={(e) => setInstructions(e.target.value)}
					maxLength={1000}
					rows={3}
					placeholder="Anything else tenants should know about paying by bank transfer"
					className="w-full rounded-[10px] border border-sk-border2 bg-sk-bg px-3 py-2.5 text-[13.5px] text-sk-text"
				/>
			</label>
			<div className="flex flex-wrap items-center gap-2">
				<button type="submit" className={btnSmPrimary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save bank details"}</button>
				{invalid && <span role="alert" className="text-[12.5px] text-sk-warn">{invalid}</span>}
				{!invalid && save.isSuccess && <span role="status" className="text-[12.5px] text-sk-ok">Bank transfer details saved.</span>}
				{!invalid && save.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(save.error, "We couldn't save the bank details.")}</span>}
			</div>
		</form>
	);
}

const INVENTORY_START = { room: "", item: "", condition: "" };

function InventoryForm({ contract, onDone, readOnly }) {
	const qc = useQueryClient();
	const [rows, setRows] = useState(contract.inventory?.items?.length ? contract.inventory.items.map(({ room, item, condition, photoUrls }) => ({ room, item, condition, photoUrls })) : [{ ...INVENTORY_START }]);
	const save = useMutation({
		mutationFn: () => api.put(`/contracts/${contract._id}/inventory`, { items: rows.filter((r) => r.room.trim() && r.item.trim() && r.condition.trim()) }),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["landlord-contracts"] });
			onDone();
		}
	});
	const set = (i, k, v) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
	const input = "h-10 min-w-0 flex-1 rounded-[10px] border border-sk-border2 bg-sk-bg px-3 text-[13.5px] text-sk-text";
	return (
		<form className="flex flex-col gap-2 rounded-xl bg-sk-card2 p-3" onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
			{rows.map((r, i) => (
				<div key={i} className="flex flex-wrap gap-2">
					<input aria-label="Room" placeholder="Room" readOnly={readOnly} value={r.room} onChange={(e) => set(i, "room", e.target.value)} className={input} />
					<input aria-label="Item" placeholder="Item" readOnly={readOnly} value={r.item} onChange={(e) => set(i, "item", e.target.value)} className={input} />
					<input aria-label="Condition" placeholder="Condition" readOnly={readOnly} value={r.condition} onChange={(e) => set(i, "condition", e.target.value)} className={input} />
				</div>
			))}
			{save.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(save.error)}</span>}
			<div className="flex gap-2">
				{!readOnly && <button type="button" className={btnSmGhost} onClick={() => setRows((cur) => [...cur, { ...INVENTORY_START }])}>Add item</button>}
				{!readOnly && <button type="submit" className={btnSmPrimary} disabled={save.isPending || !rows.some((r) => r.room.trim() && r.item.trim() && r.condition.trim())}>{save.isPending ? "Saving…" : "Save inventory"}</button>}
				<button type="button" className={btnSmGhost} onClick={onDone}>{readOnly ? "Close" : "Cancel"}</button>
			</div>
		</form>
	);
}

function DeductionsForm({ contract, depositTotal, onDone }) {
	const qc = useQueryClient();
	const [rows, setRows] = useState([{ description: "", amount: "" }]);
	const items = rows.filter((r) => r.description.trim() && Number(r.amount) > 0).map((r) => ({ description: r.description.trim(), amount: Math.round(Number(r.amount) * 100) }));
	const total = items.reduce((n, i) => n + i.amount, 0);
	const incomplete = rows.some((r) => !!r.description.trim() !== (Number(r.amount) > 0)); // a half-filled line must not silently turn into "return everything"
	const save = useMutation({
		mutationFn: () => api.post(`/contracts/${contract._id}/deductions`, { items }),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["landlord-contracts"] });
			onDone();
		}
	});
	const set = (i, k, v) => setRows((cur) => cur.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
	const input = "h-10 min-w-0 rounded-[10px] border border-sk-border2 bg-sk-bg px-3 text-[13.5px] text-sk-text";
	return (
		<form className="flex flex-col gap-2 rounded-xl bg-sk-card2 p-3" onSubmit={(e) => { e.preventDefault(); if (!incomplete) save.mutate(); }}>
			{rows.map((r, i) => (
				<div key={i} className="flex flex-wrap gap-2">
					<input aria-label="What for" placeholder="What for" value={r.description} onChange={(e) => set(i, "description", e.target.value)} className={`${input} flex-[2]`} />
					<input aria-label="Amount in pounds" type="number" min="0" step="0.01" placeholder="£" value={r.amount} onChange={(e) => set(i, "amount", e.target.value)} className={`${input} w-28`} />
				</div>
			))}
			<span className={`text-[12.5px] ${total > depositTotal ? "text-sk-warn" : "text-sk-text2"}`}>
				Total {gbp(total)} of {gbp(depositTotal)} held. Each tenant can accept or dispute.
			</span>
			{save.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(save.error)}</span>}
			<div className="flex gap-2">
				<button type="button" className={btnSmGhost} onClick={() => setRows((cur) => [...cur, { description: "", amount: "" }])}>Add line</button>
				<button type="submit" className={btnSmPrimary} disabled={save.isPending || incomplete || total > depositTotal}>{save.isPending ? "Sending…" : items.length ? "Propose deductions" : "Return the whole deposit"}</button>
				<button type="button" className={btnSmGhost} onClick={onDone}>Cancel</button>
			</div>
		</form>
	);
}

// Same labels as Tenancies.jsx.
const TENANCY_STATUS = { ACTIVE: ["ok", "Active"], PENDING_ACCEPTANCE: ["warn", "Waiting for tenants"] };
const DEDUCTION_TONE = { PROPOSED: "warn", ACCEPTED: "ok", DISPUTED: "warn" };

// 409 from creating, sending or reminding a Seek contract while the owner has no postal address or phone (the other send 409 is a tenancy not yet accepted).
function MissingContactHint({ error }) {
	const { user } = useContext(UserContext);
	if (error?.response?.status !== 409 || !errMessage(error).includes("postal address")) return null;
	return user?.teamOf
		? " Ask the account owner to add them."
		: <> <Link to="/edit-profile" className="font-semibold text-sk-link underline">Open Account</Link></>;
}

function ContractRow({ contract, depositTotal, tenancyActive, moveOut, ended }) {
	const qc = useQueryClient();
	const [panel, setPanel] = useState(null); // "inventory" | "deductions"
	const inventoryLocked = ended || !!contract.deductions;
	const send = useMutation({
		mutationFn: () => api.post(`/contracts/${contract._id}/send`),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["landlord-contracts"] })
	});
	const remind = useMutation({
		mutationFn: () => api.post(`/contracts/${contract._id}/remind`),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["landlord-contracts"] })
	});
	const reminded = remind.isSuccess || remind.error?.response?.status === 429 || (!!contract.lastRemindedAt && Date.now() - new Date(contract.lastRemindedAt).getTime() < 24 * 3_600_000); // once per 24h
	const total = contract.tenancy?.tenants?.length ?? 0;
	return (
		<div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-sk-border p-3">
			<div className="flex min-w-0 flex-col gap-0.5">
				<button type="button" onClick={() => openDocument(contract)} className="cursor-pointer border-none bg-transparent p-0 text-left text-sm font-semibold text-sk-text underline">
					{contract.title}
				</button>
				<span className="text-[12.5px] text-sk-muted">
					{contract.status === "SIGNED"
						? `Signed ${fmtDate(contract.signedAt)}`
						: contract.status === "SENT"
							? `Sent ${fmtDay(contract.sentAt)} · ${contract.signatures.length} of ${total} signed`
							: `Added ${fmtDay(contract.createdAt)}`}
				</span>
				{send.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(send.error)}<MissingContactHint error={send.error} /></span>}
				{remind.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(remind.error)}<MissingContactHint error={remind.error} /></span>}
				{remind.isSuccess && <span role="status" className="text-[12.5px] text-sk-ok">Reminder sent to tenants who haven't signed.</span>}
			</div>
			<div className="flex items-center gap-2">
				<Chip tone={CONTRACT_TONE[contract.status]}>{CONTRACT_LABEL[contract.status]}</Chip>
				{contract.status === "DRAFT" && (
					<button type="button" className={btnSmPrimary} disabled={send.isPending || !tenancyActive} title={tenancyActive ? undefined : "Available once the tenants have accepted"} onClick={() => send.mutate()}>
						{send.isPending ? "Sending…" : "Send for e-signature"}
					</button>
				)}
				{contract.status === "SENT" && (
					<button type="button" className={btnSmGhost} disabled={remind.isPending || reminded} onClick={() => remind.mutate()}>
						{remind.isPending ? "Sending…" : contract.lastRemindedAt && reminded ? `Reminded ${fmtDay(contract.lastRemindedAt)}` : "Remind tenants"}
					</button>
				)}
			</div>
			{contract.templateKind && (
				<span className="basis-full text-[12.5px] text-sk-muted">
					{contract.templateKind === "WALES_STANDARD_OCCUPATION" ? "Seek contract · standard occupation contract (Wales)" : "Seek contract · assured periodic tenancy (England)"}
					{contract.prescribedInformationUrl && (
						<> · <button type="button" onClick={() => openDocument({ url: contract.prescribedInformationUrl })} className="cursor-pointer border-none bg-transparent p-0 text-[12.5px] text-sk-link underline">Deposit prescribed information</button></>
					)}
				</span>
			)}
			{contract.status === "SIGNED" && (
				<div className="flex basis-full flex-col gap-2">
					<div className="flex flex-wrap items-center gap-2 text-[12.5px] text-sk-text2">
						<span>{contract.inventory?.items?.length ? `Inventory: ${contract.inventory.items.length} items recorded` : "No check-in inventory yet"}</span>
						{/* Same rule as the API: the check-in inventory is the deposit evidence, so it locks at move-out or once deductions exist. */}
						{(!inventoryLocked || contract.inventory?.items?.length > 0) && (
							<button type="button" className={btnSmGhost} onClick={() => setPanel(panel === "inventory" ? null : "inventory")}>{inventoryLocked ? "View inventory" : contract.inventory?.items?.length ? "Edit inventory" : "Record inventory"}</button>
						)}
						{contract.deductions && (
							<Chip tone={DEDUCTION_TONE[contract.deductions.status]}>
								Deductions {gbp(contract.deductions.total)} · {contract.deductions.status.toLowerCase()}
							</Chip>
						)}
						{/* A disputed proposal can be corrected and sent again; the API clears earlier answers. */}
						{/* Same rule as the API: deductions open only once the end is fixed (ended, agreed or notice given). */}
						{moveOut && (!contract.deductions || contract.deductions.status === "DISPUTED") && (
							<button type="button" className={btnSmGhost} onClick={() => setPanel(panel === "deductions" ? null : "deductions")}>
								{contract.deductions ? "Propose new deductions" : "Propose deductions"}
							</button>
						)}
					</div>
					{panel === "inventory" && <InventoryForm contract={contract} readOnly={inventoryLocked} onDone={() => setPanel(null)} />}
					{panel === "deductions" && <DeductionsForm contract={contract} depositTotal={depositTotal} onDone={() => setPanel(null)} />}
				</div>
			)}
		</div>
	);
}

function AddContract({ tenancy, label = "Upload a contract" }) {
	const qc = useQueryClient();
	const fileRef = useRef(null);
	const [title, setTitle] = useState("");
	const [file, setFile] = useState(null);
	const [error, setError] = useState("");
	const [busy, setBusy] = useState(false);
	const [open, setOpen] = useState(false);

	const submit = async (e) => {
		e.preventDefault();
		if (!file || !title.trim()) return;
		setBusy(true);
		setError("");
		try {
			const { data } = await api.get("/upload/presign", {
				params: { filename: file.name, fileType: file.type, fileSize: file.size, folder: "private" }
			});
			await fetch(data.uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": file.type } }).then((r) => {
				if (!r.ok) throw new Error("The upload didn't go through.");
			});
			if (tenancy) await api.post("/contracts", { tenancy: tenancy._id, title: title.trim(), url: data.fileUrl, key: data.key, source: "UPLOAD" });
			else await api.post("/contracts/templates", { title: title.trim(), url: data.fileUrl, key: data.key });
			setTitle("");
			setFile(null);
			setOpen(false);
			qc.invalidateQueries({ queryKey: [tenancy ? "landlord-contracts" : "contract-templates"] });
		} catch (err) {
			setError(errMessage(err, err.message));
		} finally {
			setBusy(false);
		}
	};

	if (!open)
		return (
			<button type="button" className={btnSmGhost} onClick={() => setOpen(true)}>{label}</button>
		);
	return (
		<form onSubmit={submit} className="flex flex-col gap-3 rounded-xl border border-dashed border-sk-border2 p-3">
			<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
				Title
				<input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tenancy agreement 2027-28" maxLength={120} required className="h-10 rounded-[10px] border border-sk-border2 bg-sk-bg px-3 text-[13.5px] text-sk-text" />
			</label>
			<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
				PDF or image (up to 15 MB)
				<input ref={fileRef} type="file" accept="application/pdf,image/jpeg,image/png" required onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-[13px] text-sk-text" />
			</label>
			{error && <span role="alert" className="text-[12.5px] text-sk-warn">{error}</span>}
			<div className="flex gap-2">
				<button type="submit" className={btnSmPrimary} disabled={busy || !file || !title.trim()}>{busy ? "Uploading…" : tenancy ? "Save as draft" : "Save template"}</button>
				<button type="button" className={btnSmGhost} onClick={() => setOpen(false)}>Cancel</button>
			</div>
		</form>
	);
}

function TenancyActions({ tenancy: t, contracts, templates }) {
	const qc = useQueryClient();
	const refresh = () => {
		qc.invalidateQueries({ queryKey: ["landlord-contracts"] });
		qc.invalidateQueries({ queryKey: ["landlord-tenancies"] });
		qc.invalidateQueries({ queryKey: ["landlord-overview"] });
	};
	const today = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/London" });
	const [receivedOn, setReceivedOn] = useState(today);
	const seek = useMutation({ mutationFn: () => api.post("/contracts/default", { tenancy: t._id }), onSuccess: refresh });
	const fromTemplate = useMutation({
		mutationFn: (tpl) => api.post("/contracts", { tenancy: t._id, title: tpl.title, url: tpl.url, key: tpl.key, source: "UPLOAD" }),
		onSuccess: refresh
	});
	const received = useMutation({ mutationFn: () => api.patch(`/tenancies/${t._id}/deposit-received`, { receivedAt: receivedOn === today ? undefined : londonToIso(`${receivedOn}T00:00`) }), onSuccess: refresh });
	const prescribed = useMutation({ mutationFn: () => api.post(`/tenancies/${t._id}/prescribed-info`, {}), onSuccess: refresh });
	const err = [seek, fromTemplate, received, prescribed].find((m) => m.isError)?.error;
	const hasSeek = contracts.some((c) => c.source === "SEEK");
	const seekCovers = !t.listing?.nation || ["ENGLAND", "WALES"].includes(t.listing.nation);
	return (
		<div className="flex flex-wrap items-center gap-2">
			{!hasSeek && (seekCovers
				? <button type="button" className={btnSmPrimary} disabled={seek.isPending} onClick={() => seek.mutate()}>{seek.isPending ? "Drafting…" : "Create Seek contract"}</button>
				: <span className="text-[12.5px] text-sk-muted">{t.listing.nation === "SCOTLAND"
					? <>Seek's agreement covers England and Wales. In Scotland, you can use the Scottish Government's free <a href="https://www.gov.scot/publications/private-residential-tenancy-model-agreement/" target="_blank" rel="noopener noreferrer" className="font-semibold text-sk-link">Model Private Residential Tenancy agreement</a>, then upload it here to send it for signature.</>
					: "Seek's agreement covers England and Wales. Upload your own agreement for this property."}</span>)}
			{templates.map((tpl) => (
				<button key={tpl._id} type="button" className={btnSmGhost} disabled={fromTemplate.isPending} onClick={() => fromTemplate.mutate(tpl)}>Use “{tpl.title}”</button>
			))}
			{!t.depositReceivedAt && (
					<span className="flex items-center gap-2">
						<label className="flex items-center gap-1.5 text-[12.5px] text-sk-muted">
							Received on
							<DateField value={receivedOn} max={today} onChange={setReceivedOn} className="h-8 w-40 text-[13px]" />
						</label>
						<button type="button" className={btnSmGhost} disabled={received.isPending || !receivedOn} onClick={() => received.mutate()}>Deposit received</button>
					</span>
				)}
			{t.depositReceivedAt && !t.prescribedInfoSentAt && <button type="button" className={btnSmGhost} disabled={prescribed.isPending} onClick={() => prescribed.mutate()}>Prescribed info sent</button>}
			{err && (
				<span role="alert" className="basis-full text-[12.5px] text-sk-warn">
					{errMessage(err)}
					{err === seek.error && <MissingContactHint error={err} />}
				</span>
			)}
		</div>
	);
}

function Templates({ query }) {
	const templates = query.data ?? [];
	const qc = useQueryClient();
	const del = useMutation({
		mutationFn: (id) => api.delete(`/contracts/templates/${id}`),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["contract-templates"] })
	});
	return (
		<Card title="Your contract templates">
			{query.isLoading && <Loading label="Loading templates" />}
			{query.isError && <ErrorState error={query.error} onRetry={() => query.refetch()} />}
			{query.data?.length === 0 && <Empty title="No template yet">Upload your usual agreement once, then reuse it on any tenancy.</Empty>}
			{templates.map((tpl) => (
				<div key={tpl._id} className="flex items-center justify-between gap-2 text-[13.5px]">
					<span className="min-w-0 truncate">{tpl.title}</span>
					<button type="button" className={btnSmGhost} disabled={del.isPending} onClick={() => del.mutate(tpl._id)}>Remove</button>
				</div>
			))}
			<AddContract label="Upload a template" />
		</Card>
	);
}

function ConfirmDocument({ tenancyId, documentId }) {
	const qc = useQueryClient();
	const confirm = useMutation({
		mutationFn: () => tenanciesControllerConfirmDocument({ path: { id: tenancyId, docId: documentId }, throwOnError: true }),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["landlord-tenancies"] })
	});
	return (
		<>
			<button type="button" className={btnSmGhost} disabled={confirm.isPending} onClick={() => confirm.mutate()}>
				{confirm.isPending ? "Confirming…" : "Confirm"}
			</button>
			{confirm.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(confirm.error)}</span>}
		</>
	);
}

function ProposeEnd({ tenancy, onDone }) {
	const qc = useQueryClient();
	const [endDate, setEndDate] = useState(todayDateInput);
	const propose = useMutation({
		mutationFn: () => tenanciesControllerEnd({ path: { id: tenancy._id }, body: { endDate }, throwOnError: true }),
		onSuccess: () => {
			qc.invalidateQueries({ queryKey: ["landlord-tenancies"] });
			onDone();
		}
	});
	return (
		<form className="flex flex-col gap-3 rounded-xl bg-sk-card2 p-3" onSubmit={(e) => { e.preventDefault(); propose.mutate(); }}>
			<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
				Proposed end date
				<DateField
					min={todayDateInput()}
					max={toDateInput(tenancy.endDate) || undefined}
					value={endDate}
					onChange={setEndDate}
					required
					disabled={propose.isPending}
					className="h-10 text-[13.5px]"
				/>
			</label>
			<p className="text-[12.5px] text-sk-text2">Your tenants are asked to agree. The tenancy only ends on this date if every tenant accepts. Then rent after it is cancelled and rent already paid for later days is refunded.</p>
			{propose.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{propose.error?.message || errMessage(propose.error)}</span>}
			<div className="flex gap-2">
				<button type="submit" className={btnSmPrimary} disabled={propose.isPending}>{propose.isPending ? "Sending…" : "Send proposal"}</button>
				<button type="button" className={btnSmGhost} disabled={propose.isPending} onClick={onDone}>Cancel</button>
			</div>
		</form>
	);
}

/** A pending end date proposal: who has accepted, and a way to withdraw it. */
function EndProposal({ tenancy }) {
	const qc = useQueryClient();
	const withdraw = useMutation({
		mutationFn: () => api.delete(`/tenancies/${tenancy._id}/end`),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["landlord-tenancies"] })
	});
	const accepted = new Set((tenancy.endAcceptedBy ?? []).map((a) => String(a.tenant?._id ?? a.tenant)));
	const [yes, waiting] = [true, false].map((want) => tenancy.tenants.filter((x) => accepted.has(x._id) === want).map((x) => x.name).join(", "));
	return (
		<div className="flex flex-col gap-2 rounded-xl bg-sk-card2 p-3">
			<span className="text-[13.5px] font-semibold">You proposed to end this tenancy on {fmtDate(tenancy.endProposedDate)}</span>
			<span className="text-[12.5px] text-sk-text2">It ends only if every tenant accepts.{yes && ` Accepted: ${yes}.`}{waiting && ` Waiting for: ${waiting}.`}</span>
			{withdraw.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(withdraw.error)}</span>}
			<div><button type="button" className={btnSmGhost} disabled={withdraw.isPending} onClick={() => withdraw.mutate()}>{withdraw.isPending ? "Withdrawing…" : "Withdraw"}</button></div>
		</div>
	);
}

/** A hand-made tenancy not every invitee has accepted yet: the landlord can call it off (it never started). */
function CancelPending({ tenancy }) {
	const qc = useQueryClient();
	const cancel = useMutation({
		mutationFn: () => api.post(`/tenancies/${tenancy._id}/cancel`),
		onSuccess: () => qc.invalidateQueries({ queryKey: ["landlord-tenancies"] })
	});
	return (
		<div className="flex flex-col gap-2">
			{cancel.isError && <span role="alert" className="text-[12.5px] text-sk-warn">{errMessage(cancel.error)}</span>}
			<div>
				<button type="button" className={btnSmGhost} disabled={cancel.isPending} onClick={() => window.confirm("Cancel this tenancy? Every invited student is told, and no rent is ever due for it. You can set up a new one afterwards.") && cancel.mutate()}>
					{cancel.isPending ? "Cancelling…" : "Cancel tenancy"}
				</button>
			</div>
		</div>
	);
}

function TenancyCard({ tenancy: t, contracts, templates }) {
	const [editing, setEditing] = useState(false);
	const [ending, setEnding] = useState(false);
	// monthlyRent and depositAmount are per tenant (pence); show the tenancy total.
	const count = Math.max(1, t.tenants.length + (t.pendingTenants?.length ?? 0));
	const weeklyRent = (t.monthlyRent * 12) / 52;
	const weeks = weeklyRent ? t.depositAmount / weeklyRent : 0;
	const isProtected = !!t.depositProtectedAt;
	const rules = depositRules(t.listing?.nation, t.monthlyRent, t);
	const overCap = t.depositAmount > rules.capPence;
	const names = [...t.tenants, ...(t.pendingTenants ?? [])].map((x) => x.name).join(", ");
	const facts = [
		["Deposit", gbp(t.depositAmount * count), `${count} × ${gbp(t.depositAmount)}${t.depositScheme ? ` · ${SCHEME_LABEL[t.depositScheme]}` : ""} · ${weeks.toFixed(1)} weeks each${overCap ? ` · over the ${rules.capShort} cap` : ""}`, overCap ? "warn" : ""],
		["Protected", isProtected ? fmtDay(t.depositProtectedAt) : "Not yet", isProtected ? `Ref ${t.depositReference || "-"}` : rules.protectBy ? `Protect within ${rules.window}: due ${fmtDay(rules.protectBy)}` : `Protect within ${rules.window}. The clock starts when it is received`, isProtected ? "ok" : "warn"],
		["Prescribed information", t.prescribedInfoSentAt ? "Sent" : "Not sent", t.prescribedInfoSentAt ? fmtDay(t.prescribedInfoSentAt) : t.depositReceivedAt ? "Give it to the tenants once the deposit is received" : "Sent after the deposit is received", t.prescribedInfoSentAt ? "ok" : ""],
		...(t.listing?.billsIncluded ? [["Energy allowance", t.energyAllowance != null ? `${gbp(t.energyAllowance)} / month` : "Not set", "Fair-use limit for the household", ""]] : []),
		["Rent", gbp(t.monthlyRent * count), `${count} × ${gbp(t.monthlyRent)} pcm · ${t.periodic ? "Periodic tenancy" : `Until ${fmtDate(t.endDate)}`}`, ""]
	];
	return (
		<Card as="article" className="!gap-3.5">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="flex flex-col gap-0.5">
					<h2 className="font-display text-lg font-semibold">{t.listing?.propertyTitle || "Tenancy"}</h2>
					<span className="text-[13px] text-sk-muted">{names} · from {fmtDate(t.startDate)}</span>
				</div>
				<Chip tone={TENANCY_STATUS[t.status]?.[0] ?? "muted"}>{TENANCY_STATUS[t.status]?.[1] ?? "Ended"}</Chip>
			</div>

			<div className="grid gap-2.5 sm:grid-cols-2 sm:[&>*:last-child:nth-child(odd)]:col-span-2">
				{facts.map(([label, value, sub, tone]) => (
					<div key={label} className="flex flex-col gap-1 rounded-xl bg-sk-card2 p-3">
						<span className="text-[12.5px] text-sk-muted">{label}</span>
						<span className={`text-[17px] font-semibold ${tone === "ok" ? "text-sk-ok" : tone === "warn" ? "text-sk-warn" : ""}`}>{value}</span>
						<span className="text-xs text-sk-text2">{sub}</span>
					</div>
				))}
			</div>

			{editing ? (
				<DepositForm tenancy={t} onDone={() => setEditing(false)} />
			) : (
				<div><button type="button" className={btnSmGhost} onClick={() => setEditing(true)}>Edit deposit details</button></div>
			)}

			{t.listing?.billsIncluded && <EnergyForm key={t.energyAllowance} tenancy={t} />}
			<BankTransferForm tenancy={t} />
			{t.status === "PENDING_ACCEPTANCE" && <CancelPending tenancy={t} />}
			{t.status === "ACTIVE" && (t.endAgreedAt
				? <p className="text-[12.5px] text-sk-text2">Every tenant agreed to end this tenancy on {fmtDate(t.endDate)}.</p>
				: t.endProposedDate
					? <EndProposal tenancy={t} />
					: ending
						? <ProposeEnd tenancy={t} onDone={() => setEnding(false)} />
						: !(t.listing?.nation === "SCOTLAND" && londonDay() < londonDay(t.startDate)) && <div><button type="button" className={btnSmGhost} onClick={() => setEnding(true)}>Propose an end date</button></div>
			)}

			{(t.compliance ?? []).map((c, i) => (
				<div key={i} className={`rounded-xl bg-sk-warn-bg p-3 text-[13px] ${SEVERITY_TEXT[c.severity]}`}>
					{c.message} <span className="font-semibold">Due {fmtDay(c.dueDate)}.</span>
				</div>
			))}

			<div className="flex flex-col gap-2">
				<span className="text-[12.5px] font-semibold text-sk-muted">Contracts</span>
				{contracts.length === 0 && <Empty title="No contract yet">Upload the agreement, then send it to your tenants to sign.</Empty>}
				{contracts.map((c) => <ContractRow key={c._id} contract={c} depositTotal={t.depositAmount * count} tenancyActive={t.status === "ACTIVE"} ended={t.status === "ENDED"} moveOut={t.status === "ENDED" || (t.status === "ACTIVE" && !!(t.endAgreedAt || t.noticeGivenAt))} />)}
				<TenancyActions tenancy={t} contracts={contracts} templates={templates} />
				<AddContract tenancy={t} />
			</div>

			{t.documents?.length > 0 && (
				<div className="flex flex-wrap items-center gap-2 text-[13px]">
					{t.documents.map((d) => (
						<div key={d.key || d.url} className="flex items-center gap-1.5">
							<button type="button" onClick={() => openDocument(d)} className="cursor-pointer rounded-lg border-none bg-sk-hair px-2.5 py-1.5 text-sk-text">
								{d.title}
							</button>
							{d.type === "TENANCY_AGREEMENT" && d.confirmedByLandlord === false && (
								<>
									<Chip tone="warn">From email — awaiting landlord confirmation</Chip>
									<ConfirmDocument tenancyId={t._id} documentId={d._id} />
								</>
							)}
						</div>
					))}
				</div>
			)}
		</Card>
	);
}

export default function Contracts() {
	const [params, setParams] = useSearchParams();
	const only = params.get("tenancy");
	const { user } = useContext(UserContext);
	// /landlord/overview is owner-only: a team member would get a 403.
	const member = !!user?.teamOf;
	const tenancies = useQuery({
		queryKey: ["landlord-tenancies"],
		queryFn: async () => (await api.get("/tenancies/landlord")).data
	});
	const contracts = useQuery({
		queryKey: ["landlord-contracts"],
		queryFn: async () => (await api.get("/contracts/landlord")).data
	});
	const templates = useQuery({
		queryKey: ["contract-templates"],
		queryFn: async () => (await api.get("/contracts/templates")).data
	});
	const overview = useQuery({
		queryKey: ["landlord-overview"],
		queryFn: async () => (await api.get("/landlord/overview")).data,
		enabled: !!user && !member
	});

	const all = tenancies.data ?? [];
	// One group per property; the selector shows a single property's tenancies at a time.
	const groups = [];
	for (const t of all) {
		const id = t.listing?._id ?? t._id;
		const g = groups.find((x) => x.id === id) ?? groups[groups.push({ id, title: t.listing?.propertyTitle || t.listing?.streetAddress || "Property", tenancies: [] }) - 1];
		g.tenancies.push(t);
	}
	// "Needs action" = a live tenancy with no signed contract yet.
	const needsAction = (g) => !!contracts.data && g.tenancies.some((t) => ["ACTIVE", "PENDING_ACCEPTANCE"].includes(t.status) && !contracts.data.some((c) => c.tenancy?._id === t._id && c.status === "SIGNED"));
	const wanted = params.get("property");
	const selected = groups.find((g) => g.id === wanted) ?? groups.find(needsAction) ?? groups[0];
	// Pin the default into the URL so it doesn't jump when the last contract gets signed.
	const defaultId = tenancies.data && contracts.data && !wanted ? selected?.id : null;
	useEffect(() => {
		if (defaultId) setParams((prev) => { prev.set("property", defaultId); return prev; }, { replace: true });
	}, [defaultId, setParams]);
	const list = only ? all.filter((t) => t._id === only) : (selected?.tenancies ?? []);
	const protectedTotal = list.filter((t) => t.depositProtectedAt).reduce((n, t) => n + t.depositAmount * Math.max(1, t.tenants.length), 0);
	const calendar = [...(overview.data?.compliance ?? [])].sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate));

	return (
		<Page className="!gap-[22px]">
			<PageHeader
				eyebrow={tenancies.data ? `${list.length} ${list.length === 1 ? "tenancy" : "tenancies"} · ${gbp(protectedTotal)} in protected deposits` : "Tenancies and deposits"}
				title="Contracts and deposits"
			/>

			<div className="flex flex-wrap items-start gap-6">
				<div className="flex min-w-0 flex-[1.6_1_560px] flex-col gap-4">
					{(tenancies.isLoading || contracts.isLoading) && <Loading label="Loading tenancies" />}
					{tenancies.isError && <ErrorState error={tenancies.error} onRetry={() => tenancies.refetch()} />}
					{contracts.isError && <ErrorState error={contracts.error} onRetry={() => contracts.refetch()} />}
					{!only && groups.length > 1 && selected && (
						<label className="flex flex-col gap-1 text-[12.5px] text-sk-muted">
							Property
							<select
								value={selected.id}
								onChange={(e) => setParams((prev) => { prev.set("property", e.target.value); return prev; })}
								className="h-10 rounded-[10px] border border-sk-border2 bg-sk-bg px-3 text-[13.5px] text-sk-text"
							>
								{groups.map((g) => (
									<option key={g.id} value={g.id}>
										{g.title}{g.tenancies.length > 1 ? ` (${g.tenancies.length} tenancies)` : ""}
									</option>
								))}
							</select>
						</label>
					)}
					{only && (
						<div className="flex items-center justify-between gap-3 rounded-xl bg-sk-card2 px-3 py-2 text-[13px] text-sk-text2">
							Showing one tenancy
							<button type="button" onClick={() => setParams({})} className="cursor-pointer border-none bg-transparent text-[13px] font-semibold text-sk-link">Show all</button>
						</div>
					)}
					{tenancies.data && list.length === 0 && (
						<Empty title="No tenancies yet">Once a household moves in, its contract and deposit appear here.</Empty>
					)}
					{tenancies.data && contracts.data &&
						list.map((t) => (
							<TenancyCard key={t._id} tenancy={t} contracts={contracts.data.filter((c) => c.tenancy?._id === t._id)} templates={templates.data ?? []} />
						))}
				</div>

				<aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-4">
					<Templates query={templates} />
					{!member && <Card title="Compliance calendar">
						{overview.isLoading && <Loading />}
						{overview.isError && <ErrorState error={overview.error} onRetry={() => overview.refetch()} />}
						{overview.data && calendar.length === 0 && <Empty title="Nothing due">Certificates and licences are up to date.</Empty>}
						{calendar.map((c, i) => {
							const book = engineerLink(c.kind);
							return (
								<div key={i} className="flex justify-between gap-2.5 text-[13.5px]">
									<span>
										{c.listingTitle}<br /><span className="text-[12.5px] text-sk-muted">{c.message}</span>
										{book && (
											<>
												<br />
												<a href={book.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-[12.5px] font-semibold text-sk-link">{book.label} →</a>
											</>
										)}
									</span>
									<span className={`shrink-0 font-semibold ${SEVERITY_TEXT[c.severity]}`}>{fmtDay(c.dueDate)}</span>
								</div>
							);
						})}
					</Card>}
					<section className="flex flex-col gap-2 rounded-2xl bg-sk-card2 p-5">
						<span className="text-xs font-bold text-sk-link">Deposit rules</span>
						<span className="text-[13.5px] leading-normal text-sk-text2">
							Deposits are capped at 5 weeks of rent in England (6 weeks if the annual rent is £50,000 or more), two months in Scotland and one month in Northern Ireland; Wales has no legal maximum. Deposits must be protected in a government-approved scheme within 30 days of receiving the deposit (30 working days of the tenancy starting in Scotland, 28 days in Northern Ireland).
						</span>
					</section>
				</aside>
			</div>
		</Page>
	);
}
