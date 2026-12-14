import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, ErrorState, Loading, Page, PageHeader, btnSmGhost, btnSmPrimary, field } from "../components/sk.jsx";
import { api, errMessage } from "../lib/landlord.js";

export const TRADES = ["Plumber", "Electrician", "Gas engineer", "Heating engineer", "Locksmith", "Handyman", "Cleaner", "Pest control"];
const blank = () => ({ trade: "", name: "", phone: "", email: "" });

export const useContractors = () =>
	useQuery({ queryKey: ["contractors"], queryFn: async () => (await api.get("/users/me/contractors")).data });

// The landlord's private address book of tradespeople, used by "Contact specialist" on repairs.
export default function Contractors() {
	const qc = useQueryClient();
	const q = useContractors();
	const [rows, setRows] = useState(null);
	const [msg, setMsg] = useState(null);
	useEffect(() => {
		if (q.data && rows === null) setRows(q.data.length ? q.data.map(({ trade, name, phone, email }) => ({ trade, name, phone: phone ?? "", email: email ?? "" })) : [blank()]);
	}, [q.data, rows]);

	const save = useMutation({
		mutationFn: async (list) => (await api.put("/users/me/contractors", { contractors: list })).data,
		onSuccess: (data) => {
			qc.setQueryData(["contractors"], data);
			setMsg({ ok: true, text: "Contractors saved." });
		},
		onError: (e) => setMsg({ ok: false, text: errMessage(e, "We couldn't save your contractors.") })
	});

	const set = (i, key, value) => setRows((r) => r.map((row, j) => (j === i ? { ...row, [key]: value } : row)));
	const filled = (rows ?? []).filter((r) => r.trade.trim() || r.name.trim() || r.phone.trim() || r.email.trim());

	return (
		<Page>
			<PageHeader eyebrow="Only you can see this list" title="Contractors">
				<button type="button" className={btnSmGhost} onClick={() => setRows((r) => [...(r ?? []), blank()])}>+ Add contractor</button>
			</PageHeader>
			{q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
			{q.isLoading && <Loading />}
			{rows && (
				<Card>
					<p className="text-sm text-sk-text2">Save the plumbers, electricians and other trades you use. From a repair, "Contact specialist" emails them from your connected mailbox.</p>
					<form
						className="flex flex-col gap-3"
						onSubmit={(e) => {
							e.preventDefault();
							setMsg(null);
							save.mutate(filled.map((r) => ({ trade: r.trade.trim(), name: r.name.trim(), phone: r.phone.trim(), email: r.email.trim() })));
						}}
					>
						<datalist id="trades">{TRADES.map((t) => <option key={t} value={t} />)}</datalist>
						{rows.map((r, i) => (
							<fieldset key={i} className="grid gap-2 border-t border-sk-hair pt-3 sm:grid-cols-[1fr_1.2fr_1fr_1.3fr_auto]">
								<legend className="sr-only">Contractor {i + 1}</legend>
								<input aria-label="Trade" list="trades" className={field} placeholder="Trade, e.g. Plumber" value={r.trade} onChange={(e) => set(i, "trade", e.target.value)} maxLength={40} required={!!(r.name || r.phone || r.email)} />
								<input aria-label="Name" className={field} placeholder="Name or company" value={r.name} onChange={(e) => set(i, "name", e.target.value)} maxLength={80} required={!!(r.trade || r.phone || r.email)} />
								<input aria-label="Phone" type="tel" className={field} placeholder="+44 7700 900123" value={r.phone} onChange={(e) => set(i, "phone", e.target.value)} maxLength={30} />
								<input aria-label="Email" type="email" className={field} placeholder="name@company.co.uk" value={r.email} onChange={(e) => set(i, "email", e.target.value)} maxLength={254} />
								<button type="button" className={btnSmGhost} aria-label={`Remove contractor ${i + 1}`} onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}>Remove</button>
							</fieldset>
						))}
						{msg && <span role={msg.ok ? "status" : "alert"} className={`text-[13px] ${msg.ok ? "text-sk-ok" : "text-sk-warn"}`}>{msg.text}</span>}
						<div><button type="submit" className={btnSmPrimary} disabled={save.isPending}>{save.isPending ? "Saving…" : "Save contractors"}</button></div>
					</form>
				</Card>
			)}
		</Page>
	);
}
