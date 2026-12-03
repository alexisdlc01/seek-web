import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorState, Loading } from "../components/sk.jsx";
import { AdviceCard } from "../components/StudentBits.jsx";
import { EMAIL_CONNECTORS_ENABLED, api, errMessage, openFile } from "../lib/landlord.js";

const FILTERS = [
	["All", undefined],
	["Landlord", "LANDLORD"],
	["Bills", "BILLS"],
	["Household", "HOUSEHOLD"]
];

export default function StudentInbox() {
	const qc = useQueryClient();
	const [filter, setFilter] = useState("All");
	const [sel, setSel] = useState(null);
	const [text, setText] = useState("");
	const [via, setVia] = useState("seek");
	const [sendError, setSendError] = useState("");
	// Phone: list and thread are two screens; a thread is shown only once tapped.
	const [reading, setReading] = useState(false);
	const wide = window.matchMedia("(min-width: 768px)").matches;
	const open = reading && !!sel;
	const listRef = useRef(null);
	const category = FILTERS.find(([l]) => l === filter)?.[1];

	const threadsQ = useQuery({
		queryKey: ["inbox-threads", category ?? "ALL"],
		staleTime: 0, refetchOnMount: "always", refetchInterval: 15_000,
		queryFn: async () => (await api.get("/inbox/threads", { params: category ? { category } : {} })).data
	});
	const threads = threadsQ.data ?? [];

	useEffect(() => {
		if (threads.length && !threads.some((t) => t.id === sel)) setSel(wide ? threads[0].id : null);
	}, [threads, sel, wide]);

	const threadQ = useQuery({
		queryKey: ["inbox-thread", sel],
		enabled: !!sel && (wide || reading), // opening marks it read: not before it is tapped on a phone
		staleTime: 0, refetchOnMount: "always", refetchInterval: 15_000,
		queryFn: async () => (await api.get(`/inbox/threads/${sel}`)).data
	});
	const cur = threadQ.data;
	const head = threads.find((t) => t.id === sel);

	const connectorsQ = useQuery({ queryKey: ["connectors"], queryFn: async () => (await api.get("/connectors")).data });
	const connected = (connectorsQ.data?.connections ?? []).find((c) => c.status === "CONNECTED");

	// A draft belongs to its thread.
	useEffect(() => { setText(""); }, [sel]);

	// Phone: the thread scrolls inside its own box, so keep the newest message in view.
	useEffect(() => {
		const el = listRef.current;
		if (el) el.scrollTop = el.scrollHeight;
	}, [cur?.id, cur?.messages?.length, open]);

	// Default the reply channel to what the thread supports; opening marks it read.
	useEffect(() => {
		if (!cur) return;
		setVia(cur.canReplyBySeek ? "seek" : "email");
		setSendError("");
		qc.invalidateQueries({ queryKey: ["inbox-threads"] });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [cur?.id]);

	const reply = useMutation({
		mutationFn: async () => (await api.post(`/inbox/threads/${sel}/reply`, { text: text.trim(), via })).data,
		onSuccess: (data) => {
			setText("");
			setSendError("");
			qc.setQueryData(["inbox-thread", sel], data);
			qc.invalidateQueries({ queryKey: ["inbox-threads"] });
		},
		onError: (e) => setSendError(errMessage(e, "We couldn't send that message."))
	});

	// Same filing as the automatic one, started by hand (only for an email tied to a tenancy).
	const fileAttachment = useMutation({
		mutationFn: async ({ messageId, index }) => (await api.post(`/inbox/messages/${messageId}/attachments/${index}/file`)).data,
		onSuccess: () => {
			setSendError("");
			qc.invalidateQueries({ queryKey: ["inbox-thread", sel] });
			qc.invalidateQueries({ queryKey: ["inbox-threads"] });
		},
		onError: (e) => setSendError(errMessage(e, "We couldn't file this attachment."))
	});

	const canReply = cur && (cur.canReplyBySeek || cur.canReplyByEmail);
	const replyFrom = cur?.replyFrom ?? connected?.emailAddress;
	const receiveOnly = !!cur?.canReplyBySeek && !cur?.canReplyByEmail && connected?.canSend === false;

	return (
		<div className="flex min-h-full flex-wrap">
			<section aria-label="Conversations" className={`flex flex-[1_1_340px] flex-col gap-3 border-sk-hair p-4 py-6 md:max-w-[380px] md:border-r ${open ? "max-md:hidden" : ""}`}>
				<h1 className="px-2 font-display text-2xl font-semibold">Inbox</h1>
				{(connected || EMAIL_CONNECTORS_ENABLED) && <Link to="/student/connectors" className="flex items-center justify-between rounded-xl bg-sk-tint px-3 py-2.5 text-[13px] text-sk-text2 no-underline">
					<span>{connected ? `${connected.label} connected · housing emails only` : "Connect your email · housing emails only"}</span>
					<span className="font-semibold text-sk-link">{connected ? "Manage" : "Connect"}</span>
				</Link>}
				<div className="flex flex-wrap gap-1.5 px-1" role="group" aria-label="Filter conversations">
					{FILTERS.map(([f]) => (
						<button
							key={f}
							type="button"
							aria-pressed={filter === f}
							onClick={() => setFilter(f)}
							className={`cursor-pointer rounded-full px-3 py-1.5 text-[13px] max-md:min-h-11 ${
								filter === f ? "border-none bg-sk-accent font-semibold text-sk-on-accent" : "border border-sk-border2 bg-transparent text-sk-text"
							}`}
						>
							{f}
						</button>
					))}
				</div>
				{threadsQ.isLoading && <Loading label="Loading conversations" />}
				{threadsQ.isError && <ErrorState error={threadsQ.error} onRetry={() => threadsQ.refetch()} />}
				{!threadsQ.isLoading && !threadsQ.isError && threads.length === 0 && (
					<span className="px-2 text-sm text-sk-text2">No conversations here yet.</span>
				)}
				{threads.map((t) => (
					<button
						key={t.id}
						type="button"
						onClick={() => {
							setSel(t.id);
							setReading(true);
						}}
						aria-current={t.id === sel}
						className={`flex w-full cursor-pointer items-start gap-3 rounded-xl border-none p-3 ${t.id === sel ? "bg-sk-card shadow-[inset_3px_0_0_var(--sk-accent)]" : "bg-transparent"}`}
					>
						<span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-sk-card2 text-[13px] font-bold text-sk-link">{t.initials}</span>
						<span className="flex min-w-0 flex-1 flex-col gap-0.5 text-left">
							<span className="flex justify-between gap-2">
								<span className={`text-sm text-sk-text ${t.unread ? "font-bold" : "font-semibold"}`}>{t.name}</span>
								<span className="shrink-0 text-xs text-sk-muted">{t.timeLabel}</span>
							</span>
							<span className="text-xs text-sk-link">{t.via}</span>
							<span className="truncate text-[13px] text-sk-muted">{t.preview}</span>
						</span>
						{t.unreadCount > 0 && <span className="mt-1 rounded-full bg-sk-accent px-1.5 text-[11px] font-bold text-sk-on-accent">{t.unreadCount}</span>}
					</button>
				))}
			</section>

			<div
				data-sk-thread={open ? "" : undefined}
				className={`flex min-w-0 flex-[999_1_520px] flex-col gap-4 p-4 md:px-8 md:py-6 ${open ? "max-md:h-[calc(100dvh-3.5rem)] max-md:gap-3 max-md:pb-[calc(1rem+env(safe-area-inset-bottom))]" : "max-md:hidden"}`}
			>
				{!sel && !threadsQ.isLoading && <span className="text-sm text-sk-text2">Pick a conversation.</span>}
				{sel && (
					<>
						<div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-sk-hair pb-3.5">
							<div className="flex min-w-0 items-center gap-1">
								<button type="button" aria-label="Back to conversations" onClick={() => setReading(false)} className="-ml-2 flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-sk-text md:hidden">
									<i className="pi pi-arrow-left" aria-hidden="true" />
								</button>
								<div className="flex min-w-0 flex-col gap-0.5">
									<h2 className="truncate font-display text-xl font-semibold">{cur?.name ?? head?.name}</h2>
									<span className="truncate text-[13px] text-sk-muted">{cur?.sub ?? head?.sub}</span>
								</div>
							</div>
							{replyFrom && <span className="rounded-lg bg-sk-hair px-2.5 py-1.5 text-[12.5px] text-sk-text2">Replies go out from {replyFrom}</span>}
						</div>

						{threadQ.isLoading && <Loading label="Loading conversation" />}
						{threadQ.isError && <ErrorState error={threadQ.error} onRetry={() => threadQ.refetch()} />}
						<div ref={listRef} className="flex flex-1 flex-col gap-3.5 max-md:min-h-0 max-md:overflow-y-auto">
							{(cur?.messages ?? []).map((m) => (
								<div key={m.id} className={`flex ${m.me ? "justify-end" : "justify-start"}`}>
									<div className={`flex max-w-[560px] flex-col gap-1.5 rounded-2xl px-3.5 py-3 ${m.me ? "bg-sk-accent text-sk-on-accent" : "border border-sk-border bg-sk-card text-sk-text"}`}>
										<span className={`text-xs ${m.me ? "" : "text-sk-muted"}`}>
											{m.me ? "You" : m.from} · {m.via} · {m.timeLabel}
										</span>
										{m.subject && <span className="text-[13px] font-semibold">{m.subject}</span>}
										<span className="whitespace-pre-line text-sm leading-normal [overflow-wrap:anywhere]">{m.text}</span>
										{(m.attachments ?? []).map((a, index) => (
											<div key={a.name} className="flex flex-wrap items-center gap-2 self-start">
											{(a.url || a.key) ? (
												<button type="button" onClick={() => openFile(a)} className="cursor-pointer rounded-lg border-none bg-sk-tint px-2.5 py-1.5 text-left text-[12.5px] font-semibold text-sk-link [overflow-wrap:anywhere] max-md:min-h-11">
													{a.name}{a.filedAs ? ` · saved to ${a.filedAs}` : ""}
												</button>
											) : (
												<span className="rounded-lg bg-sk-tint px-2.5 py-1.5 text-[12.5px] font-semibold text-sk-link">
													{a.name}{a.filedAs ? ` · saved to ${a.filedAs}` : ""}
												</span>
											)}
											{!a.filedAs && cur.tenancyId && !m.me && (
												<button type="button" disabled={fileAttachment.isPending} onClick={() => fileAttachment.mutate({ messageId: m.id, index })} className="cursor-pointer border-none bg-transparent p-0 text-xs font-semibold text-sk-link max-md:min-h-11">
													{fileAttachment.isPending ? "Filing…" : "File in My home"}
												</button>
											)}
											</div>
										))}
									</div>
								</div>
							))}
							<AdviceCard key={sel} topic="inbox" threadId={sel} />
						</div>

						{cur && !canReply && <span className="text-[13px] text-sk-muted">This conversation is read-only.</span>}
						{canReply && (
							<form
								className="flex flex-col gap-2"
								onSubmit={(e) => {
									e.preventDefault();
									if (text.trim()) reply.mutate();
								}}
							>
								{cur.canReplyBySeek && cur.canReplyByEmail && (
									<div className="flex flex-wrap gap-1.5 text-[13px]" role="radiogroup" aria-label="Send as">
										{[
											["seek", "Seek message"],
											["email", replyFrom ? `Email from ${replyFrom}` : "Email"]
										].map(([v, label]) => (
											<button
												key={v}
												type="button"
												role="radio"
												aria-checked={via === v}
												onClick={() => setVia(v)}
												className={`cursor-pointer rounded-full px-3 py-1.5 max-md:min-h-11 ${via === v ? "border-none bg-sk-accent font-semibold text-sk-on-accent" : "border border-sk-border2 bg-transparent text-sk-text"}`}
											>
												{label}
											</button>
										))}
									</div>
								)}
								{receiveOnly && (
									<div className="flex flex-wrap gap-1.5 text-[13px]">
										<button type="button" disabled title="This mailbox can receive only" className="cursor-not-allowed rounded-full border border-sk-border2 bg-transparent px-3 py-1.5 text-sk-muted opacity-60">Email</button>
									</div>
								)}
								<div className="flex gap-2.5">
									<label htmlFor="student-reply" className="sr-only">Write a reply</label>
									<input
										id="student-reply"
										value={text}
										onChange={(e) => setText(e.target.value)}
										placeholder="Write a reply…"
										className="h-12 min-w-0 flex-1 rounded-xl border border-sk-border2 bg-sk-card px-3.5 text-sm text-sk-text"
									/>
									<button type="submit" disabled={reply.isPending || !text.trim()} className="h-12 cursor-pointer rounded-xl border-none bg-sk-accent px-[18px] text-sm font-semibold text-sk-on-accent disabled:opacity-60">
										{reply.isPending ? "Sending…" : "Send"}
									</button>
								</div>
								{sendError && <div role="alert" className="rounded-xl bg-sk-warn-bg p-3 text-sm text-sk-warn">{sendError}</div>}
							</form>
						)}
					</>
				)}
			</div>
		</div>
	);
}
