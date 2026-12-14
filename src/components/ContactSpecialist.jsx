import { useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Modal } from "./StudentBits.jsx";
import { Loading, Select, btnSmGhost, btnSmPrimary, field, textareaField } from "./sk.jsx";
import { useContractors } from "../pages/Contractors.jsx";
import { api, errMessage } from "../lib/landlord.js";

const SENDS = ["GMAIL", "OUTLOOK", "DEMO"];

// Emails one of the landlord's contractors about a repair, from the landlord's connected mailbox.
export default function ContactSpecialist({ repair, onClose }) {
	const contractors = useContractors();
	// staleTime 0: a mailbox can be connected or fall into error since the last visit.
	const mail = useQuery({ queryKey: ["connectors"], staleTime: 0, queryFn: async () => (await api.get("/connectors")).data });
	const where = repair.tenancy?.listing?.streetAddress ?? repair.tenancy?.listing?.propertyTitle ?? "";
	const [pick, setPick] = useState("");
	const [subject, setSubject] = useState(`Repair${where ? ` at ${where}` : ""}: ${repair.title}`);
	const [text, setText] = useState(
		`Hello,\n\nA tenant has reported a repair${where ? ` at ${where}` : ""}:\n\n${repair.title}${repair.description ? `\n${repair.description}` : ""}\n\nWhen could you come and take a look?\n\nThank you`
	);
	const send = useMutation({ mutationFn: async (body) => (await api.post("/connectors/contractor-email", body)).data });

	const list = contractors.data ?? [];
	const who = list.find((c) => c._id === pick) ?? list[0];
	const connected = (mail.data?.connections ?? []).some((c) => c.status === "CONNECTED" && SENDS.includes(c.provider));
	const noMailbox = (mail.isSuccess && !mail.isFetching && !connected) || send.error?.response?.status === 409;

	let body;
	if (contractors.isLoading || mail.isLoading) body = <Loading />;
	else if (!list.length)
		body = (
			<p className="text-sm text-sk-text2">
				You have no contractors yet. <Link to="/contractors" className="font-semibold text-sk-accent">Add your contractors</Link>
			</p>
		);
	else if (send.isSuccess)
		body = (
			<div className="flex flex-col gap-3">
				<p role="status" className="text-sm text-sk-ok">Sent to {send.data.sentTo} from {send.data.from}. Their reply arrives in your mailbox.</p>
				<div><button type="button" className={btnSmPrimary} onClick={onClose}>Done</button></div>
			</div>
		);
	else
		body = (
			<form
				className="flex flex-col gap-3"
				onSubmit={(e) => {
					e.preventDefault();
					send.mutate({ contractorId: who._id, subject: subject.trim(), text });
				}}
			>
				<label className="flex flex-col gap-1 text-[13px] font-semibold">
					Specialist
					<Select value={who._id} onChange={(e) => setPick(e.target.value)}>
						{list.map((c) => <option key={c._id} value={c._id}>{c.trade} · {c.name}</option>)}
					</Select>
				</label>
				{noMailbox && (
					<p role="alert" className="rounded-xl bg-sk-warn-bg p-3 text-sm text-sk-warn">
						Connect mail to email your contractors from Seek. <Link to="/connectors" className="font-semibold underline">Connect mail</Link>
					</p>
				)}
				{!who.email ? (
					<p className="text-sm text-sk-text2">
						{who.name} has no email address. {who.phone ? <>Call them on <a href={`tel:${who.phone.replace(/[^\d+]/g, "")}`} className="font-semibold text-sk-accent">{who.phone}</a>.</> : null}
					</p>
				) : (
					<>
						<span className="text-[12.5px] text-sk-muted">To {who.email}{who.phone ? ` · ${who.phone}` : ""}</span>
						<input aria-label="Subject" className={field} value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={200} required />
						<textarea aria-label="Message" className={textareaField} rows={8} value={text} onChange={(e) => setText(e.target.value)} maxLength={10000} required />
						{send.isError && send.error?.response?.status !== 409 && <span role="alert" className="text-[13px] text-sk-warn">{errMessage(send.error, "We couldn't send that email.")}</span>}
						<div className="flex gap-2">
							<button type="submit" className={btnSmPrimary} disabled={noMailbox || send.isPending || !subject.trim() || !text.trim()}>{send.isPending ? "Sending…" : "Send email"}</button>
							<button type="button" className={btnSmGhost} onClick={onClose}>Cancel</button>
						</div>
					</>
				)}
			</form>
		);

	return <Modal title="Contact specialist" onClose={onClose}>{body}</Modal>;
}
