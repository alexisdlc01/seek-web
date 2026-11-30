import React, { useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Toast } from "primereact/toast";
import ListingsDataTable from "../components/ListingsDataTable.jsx";
import { Card, Empty, ErrorState, Loading, Table, Tr, btnSmGhost } from "../components/sk.jsx";
import { errMessage, fmtDate, fmtDateTime, gbp, openAttachment } from "../lib/landlord.js";
import { flagsControllerGetAllOptions, flagsControllerLiftSuspensionMutation, paymentsControllerLateCasesOptions, paymentsControllerRejectDisputeMutation, paymentsControllerResolveLateMutation, usersControllerListPendingDocumentsOptions } from "../client/@tanstack/react-query.gen";

// Monitoring only: Seek does not review documents, the landlord checks them.
const DocumentsLog = () => {
	const q = useQuery(usersControllerListPendingDocumentsOptions());

	return (
		<Card title="Automatic checks - documents" className="m-4 md:m-8">
			{q.isLoading && <Loading label="Loading documents" />}
			{q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
			{q.data && (q.data.length === 0 ? (
				<Empty title="No recent documents" />
			) : (
				<Table head={["Name", "Email", "Type", "Uploaded", "Status", "File"]} minWidth={760}>
					{q.data.map(d => (
						<Tr key={`${d.userId}-${d.type}`}>
							<td>{d.name ?? "-"}</td>
							<td>{d.email}</td>
							<td>{d.type}</td>
							<td>{fmtDate(d.uploadedAt)}</td>
							<td>Provided — landlord checks</td>
							<td>
								{d.url ? <a href={d.url} target="_blank" rel="noopener noreferrer" className={btnSmGhost}>Open</a> : "No file"}
							</td>
						</Tr>
					))}
				</Table>
			))}
		</Card>
	);
};

const FlagsLog = () => {
	const toast = useRef(null);
	const q = useQuery(flagsControllerGetAllOptions());
	const rows = Array.isArray(q.data) ? q.data : [];
	// Upholding an appeal is the one decision left to a person; listings still need a new automatic check.
	const lift = useMutation({
		...flagsControllerLiftSuspensionMutation(),
		onSuccess: () => {
			q.refetch();
			toast.current?.show({ severity: "success", summary: "Suspension lifted", life: 4000 });
		},
		onError: err => toast.current?.show({ severity: "error", summary: "Could not lift", detail: errMessage(err), life: 5000 })
	});
	return (
		<Card title="Automatic checks - flags" className="m-4 md:m-8">
			<Toast ref={toast} />
			{q.isLoading && <Loading label="Loading flags" />}
			{q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
			{q.data && (rows.length === 0 ? (
				<Empty title="No flags" />
			) : (
				<Table head={["Category", "Status", "Triage", "Summary", "Created", "Appeal"]} minWidth={760}>
					{rows.map(f => (
						<Tr key={f._id}>
							<td>{f.category ?? "-"}</td>
							<td>{f.status}</td>
							<td>{f.triage ? `${f.triage.category} / ${f.triage.severity}` : "-"}</td>
							<td>{f.triage?.summary || f.supportResponse || "-"}</td>
							<td>{fmtDate(f.createdAt)}</td>
							<td>
								{f.status === "ACCOUNT_SUSPENDED" && (
									<button type="button" className={btnSmGhost} disabled={lift.isPending} onClick={() => lift.mutate({ path: { userId: String(f.reportedUser) } })}>Lift suspension</button>
								)}
							</td>
						</Tr>
					))}
				</Table>
			))}
		</Card>
	);
};

const LateRentLog = () => {
	const toast = useRef(null);
	const q = useQuery(paymentsControllerLateCasesOptions());
	const done = summary => ({
		onSuccess: () => {
			q.refetch();
			toast.current?.show({ severity: "success", summary, life: 4000 });
		},
		onError: err => toast.current?.show({ severity: "error", summary: "Not saved", detail: errMessage(err), life: 5000 })
	});
	const received = useMutation({ ...paymentsControllerResolveLateMutation(), ...done("Marked received") });
	const reject = useMutation({ ...paymentsControllerRejectDisputeMutation(), ...done("Dispute rejected") });
	const busy = received.isPending || reject.isPending;
	const viewProof = key => openAttachment({ key }).catch(err => toast.current?.show({ severity: "error", summary: "Could not open the proof", detail: errMessage(err), life: 5000 }));
	return (
		<Card title="Late rent cases" className="m-4 md:m-8">
			<Toast ref={toast} />
			{q.isLoading && <Loading label="Loading late rent" />}
			{q.isError && <ErrorState error={q.error} onRetry={() => q.refetch()} />}
			{q.data && (q.data.length === 0 ? (
				<Empty title="No late rent" />
			) : (
				<Table head={["Tenant", "Landlord", "Rent", "Reference", "Seek stepped in", "Tenant says", "Actions"]} minWidth={900}>
					{q.data.map(c => (
						<Tr key={c.payment}>
							<td>{c.tenant?.name ?? "-"}<br /><span className="text-[12.5px] text-sk-muted">{c.tenant?.email}</span></td>
							<td>{c.landlord?.name ?? "-"}<br /><span className="text-[12.5px] text-sk-muted">{c.landlord?.email}</span></td>
							<td>{gbp(c.amount)}<br /><span className="text-[12.5px] text-sk-muted">due {fmtDate(c.dueDate)}</span></td>
							<td className="font-mono text-[12.5px]">{c.reference}</td>
							<td>{c.lateEscalatedAt ? fmtDateTime(c.lateEscalatedAt) : "-"}</td>
							<td className="max-w-[260px]">
								{c.dispute ? (
									<>
										<span className="text-[12.5px] text-sk-muted">{c.dispute.status} · {fmtDateTime(c.dispute.createdAt)}</span>
										<p className="m-0 whitespace-pre-wrap break-words">{c.dispute.note}</p>
										{c.dispute.proofKey && <button type="button" className="min-h-9 cursor-pointer border-none bg-transparent p-0 font-semibold text-sk-link" onClick={() => viewProof(c.dispute.proofKey)}>View proof</button>}
									</>
								) : "-"}
							</td>
							<td>
								<span className="inline-flex flex-wrap gap-2">
									{c.status !== "PAID" && c.status !== "PENDING" && (
										<button type="button" className={btnSmGhost} disabled={busy} onClick={() => window.confirm(`Mark ${gbp(c.amount)} from ${c.tenant?.name ?? "this tenant"} as received by bank transfer?`) && received.mutate({ path: { id: c.payment }, body: { resolution: "RECEIVED" } })}>Mark received</button>
									)}
									{c.dispute?.status === "OPEN" && (
										<button type="button" className={btnSmGhost} disabled={busy} onClick={() => window.confirm("Reject this dispute? Daily reminders start again.") && reject.mutate({ path: { id: c.payment } })}>Reject dispute</button>
									)}
								</span>
							</td>
						</Tr>
					))}
				</Table>
			))}
		</Card>
	);
};

const SuperUserDashboard = () => {
	return (
		<>
		<DocumentsLog />
		<FlagsLog />
		<LateRentLog />
		<ListingsDataTable />
		</>
	)
};

export default SuperUserDashboard;
