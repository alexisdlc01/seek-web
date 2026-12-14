import { useContext, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Chip, ErrorState, btnSmGhost, btnSmPrimary } from "./sk.jsx";
import { RepairPhotoThumbs } from "./RepairPhotos.jsx";
import { api, errMessage, fmtDateTime, londonToIso } from "../lib/landlord.js";
import DateField from "./DateField.jsx";
import ContactSpecialist from "./ContactSpecialist.jsx";
import UserContext from "../context/UserContext.jsx";

export const useLandlordRepairs = () =>
	useQuery({
		queryKey: ["landlord-repairs"],
		staleTime: 5 * 60 * 1000,
		queryFn: async () => (await api.get("/repairs/landlord")).data
	});

const STATUS = {
	OPEN: { tone: "warn", label: "Open" },
	SCHEDULED: { tone: "accent", label: "Booked" },
	FIXED: { tone: "ok", label: "Fixed" }
};

// Repairs the tenants reported: book an engineer or close them. Without tenancyId, lists every tenancy (and cannot log).
export default function RepairsPanel({ tenancyId }) {
	const qc = useQueryClient();
	const repairs = useLandlordRepairs();
	const [when, setWhen] = useState({});
	const [error, setError] = useState("");
	const [needDate, setNeedDate] = useState("");
	const [contact, setContact] = useState(null);
	const { user } = useContext(UserContext);

	const update = useMutation({
		mutationFn: async ({ id, status, scheduledFor }) =>
			(await api.patch(`/repairs/${id}`, { status, ...(scheduledFor ? { scheduledFor } : {}) })).data,
		onSuccess: () => {
			setError("");
			qc.invalidateQueries({ queryKey: ["landlord-repairs"] });
			qc.invalidateQueries({ queryKey: ["landlord-overview"] });
		},
		onError: (e) => setError(errMessage(e, "We couldn't update that repair."))
	});

	const [logging, setLogging] = useState(false);
	const [draft, setDraft] = useState({ title: "", description: "" });
	const log = useMutation({
		mutationFn: async () =>
			(await api.post("/repairs", { tenancy: tenancyId, title: draft.title.trim(), ...(draft.description.trim() ? { description: draft.description.trim() } : {}) })).data,
		onSuccess: () => {
			setError("");
			setLogging(false);
			setDraft({ title: "", description: "" });
			qc.invalidateQueries({ queryKey: ["landlord-repairs"] });
			qc.invalidateQueries({ queryKey: ["landlord-overview"] });
		},
		onError: (e) => setError(errMessage(e, "We couldn't log that repair."))
	});

	const mine = (repairs.data ?? []).filter((r) => !tenancyId || (r.tenancy?._id ?? r.tenancy) === tenancyId);

	return (
		<div className="flex flex-col gap-2 rounded-xl border border-sk-border bg-sk-card2 p-3" data-testid="repairs-panel">
			<div className="flex items-center justify-between gap-2">
				<span className="text-[13px] font-semibold">{tenancyId ? "Repairs for this home" : "Repairs"}</span>
				{tenancyId && !logging && <button type="button" className={btnSmGhost} onClick={() => setLogging(true)}>Log repair</button>}
			</div>
			{logging && (
				<form
					className="flex flex-col gap-2"
					onSubmit={(e) => { e.preventDefault(); log.mutate(); }}
				>
					<input
						aria-label="Repair title"
						value={draft.title}
						onChange={(e) => setDraft((d) => ({ ...d, title: e.target.value }))}
						minLength={3}
						maxLength={120}
						required
						placeholder="e.g. Boiler not heating water"
						className="h-9 rounded-lg border border-sk-border2 bg-sk-bg px-2 text-[13px] text-sk-text"
					/>
					<textarea
						aria-label="Repair description"
						value={draft.description}
						onChange={(e) => setDraft((d) => ({ ...d, description: e.target.value }))}
						maxLength={2000}
						rows={2}
						placeholder="Details (optional)"
						className="rounded-lg border border-sk-border2 bg-sk-bg p-2 text-[13px] text-sk-text"
					/>
					<div className="flex gap-2">
						<button type="submit" className={btnSmPrimary} disabled={draft.title.trim().length < 3 || log.isPending}>Log repair</button>
						<button type="button" className={btnSmGhost} onClick={() => setLogging(false)}>Cancel</button>
					</div>
				</form>
			)}
			{repairs.isError && <ErrorState error={repairs.error} onRetry={() => repairs.refetch()} />}
			{mine.length === 0 && !logging && !repairs.isError && !repairs.isLoading && <span className="text-[12.5px] text-sk-muted">No repairs logged.</span>}
			{error && <span role="alert" className="text-[12.5px] text-sk-warn">{error}</span>}
			{mine.map((r) => {
				const st = STATUS[r.status] ?? STATUS.OPEN;
				const value = when[r._id] ?? "";
				return (
					<div key={r._id} className="flex flex-wrap items-center gap-2 border-t border-sk-hair pt-2 text-[13px]">
						<div className="flex min-w-0 flex-[1_1_200px] flex-col">
							<span className="font-semibold">{r.title}</span>
							{r.description && <span className="whitespace-pre-line text-[12.5px] text-sk-text2">{r.description}</span>}
							<span className="text-[12px] text-sk-muted">
								{!tenancyId && (r.tenancy?.listing?.propertyTitle ?? r.tenancy?.listing?.streetAddress) ? `${r.tenancy.listing.propertyTitle ?? r.tenancy.listing.streetAddress} · ` : ""}
								{r.reportedBy?.name ? `${r.reportedBy.name} · ` : ""}
								{r.status === "SCHEDULED" && r.scheduledFor ? `Booked ${fmtDateTime(r.scheduledFor)}` : fmtDateTime(r.createdAt)}
							</span>
						</div>
						<RepairPhotoThumbs urls={r.photoUrls} />
						<Chip tone={st.tone}>{st.label}</Chip>
						{r.status !== "FIXED" && (
							<>
								<label className="sr-only" htmlFor={`rep-${r._id}`}>Visit date and time</label>
								<DateField
									id={`rep-${r._id}`}
									time
									value={value}
									onChange={(v) => { setNeedDate(""); setWhen((w) => ({ ...w, [r._id]: v })); }}
									className="h-9 w-52 text-[12.5px]"
								/>
								<button
									type="button"
									className={btnSmGhost}
									disabled={update.isPending}
									aria-describedby={needDate === r._id ? `rep-${r._id}-hint` : undefined}
									onClick={() => (value ? update.mutate({ id: r._id, status: "SCHEDULED", scheduledFor: londonToIso(value) }) : setNeedDate(r._id))}
								>
									Book in
								</button>
								<button
									type="button"
									className={btnSmPrimary}
									disabled={update.isPending}
									onClick={() => update.mutate({ id: r._id, status: "FIXED" })}
								>
									Mark fixed
								</button>
								{!user?.teamOf && <button type="button" className={btnSmGhost} onClick={() => setContact(r)}>Contact specialist</button>}
								{needDate === r._id && <span id={`rep-${r._id}-hint`} role="alert" className="basis-full text-[12.5px] text-sk-warn">Pick a visit date first, then press Book in.</span>}
							</>
						)}
						{r.status === "FIXED" && (
							<button type="button" className={btnSmGhost} disabled={update.isPending} onClick={() => update.mutate({ id: r._id, status: "OPEN" })}>
								Reopen
							</button>
						)}
					</div>
				);
			})}
			{contact && <ContactSpecialist repair={contact} onClose={() => setContact(null)} />}
		</div>
	);
}
