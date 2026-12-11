import axios, { AxiosError } from "axios";
import React, {
	Dispatch,
	Ref,
	SetStateAction,
	useContext,
	useEffect,
	useLayoutEffect,
	useRef,
	useState
} from "react";
import { Button } from "primereact/button";
import { Toast } from "primereact/toast";
import { useQueryClient } from "@tanstack/react-query";
import { useSearchParams } from "react-router-dom";
import { io, Socket } from "socket.io-client";
import UserContext from "../context/UserContext.jsx";

import { API_BASE } from "../lib/landlord.js";
import { btnSmGhost, field } from "../components/sk.jsx";
import { Modal } from "../components/StudentBits.jsx";

type ChatUser = {
	_id: string;
	name: string;
	profilePicUrl?: string;
	email?: string;
	role?: string;
	// Set for a team member: they act as the owner, so messages carry the owner's id.
	teamOf?: { ownerId: string; scopes?: string[] } | null;
};

type MessageType = "Text" | "Image";

type Message = {
	_id: string;
	sender: ChatUser;
	messageType: MessageType;
	data: string;
	createdAt: string;
	conversation: string;
	seenUsers: string[];
	deliveredTo: string[];
};

// The application behind a group chat; only the fields this page uses.
type ApplicationSummary = {
	_id: string;
	owner: string;
	landlord: string;
	stage: "NOT_SENT" | "SENT" | "VIEWED" | "OFFERED" | "ACCEPTED" | "SIGNED" | "REJECTED" | "WITHDRAWN";
};

type Conversation = {
	_id: string;
	name: string;
	createdAt: string;
	groupDescription: string;
	avatar?: string;
	users: ChatUser[];
	unreadCount?: number;
	// GET /conversation returns lastMessage with an empty messages array;
	// the full history is fetched from GET /conversation/:id on selection.
	lastMessage?: Message;
	messages: Message[];
	messagesLoaded?: boolean;
	closedAt?: string | null;
};

export default function ChatPage() {
	const { user: currentUser } = useContext(UserContext);
	const actingId = currentUser?.teamOf?.ownerId ?? currentUser?._id;
	const [searchParams] = useSearchParams();
	const requestedId = searchParams.get("conversation") ?? undefined;
	const [selectedId, setSelectedId] = useState<string | undefined>(requestedId);
	const [chats, setChats] = useState<Conversation[]>([]);
	const [isLoading, setIsLoading] = useState(true);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [search, setSearch] = useState("");
	const toast: Ref<Toast> = useRef(null);
	const queryClient = useQueryClient();
	const socketRef = useRef<Socket | null>(null);
	// Latest selection, readable from the long-lived socket handler below.
	const selectedIdRef = useRef(selectedId);
	selectedIdRef.current = selectedId;
	const chatsRef = useRef(chats);
	chatsRef.current = chats;

	// /chat is not remounted when only ?conversation= changes (bell notification).
	// A requested id missing from the loaded list triggers a refetch below.
	useEffect(() => {
		if (requestedId) setSelectedId(requestedId);
	}, [requestedId]);

	useEffect(() => {
		let isMounted = true;

		const loadChats = async () => {
			if (!currentUser) {
				setIsLoading(false);
				setChats([]);
				setSelectedId(undefined);
				return;
			}

			setIsLoading(true);
			setLoadError(null);

			try {
				const databaseChats = await fetchConversations();
				if (!isMounted) return;

				setChats(databaseChats);
				setSelectedId(prev =>
					prev && databaseChats.some(chat => chat._id === prev)
						? prev
						: window.matchMedia("(min-width: 768px)").matches
							? databaseChats[0]?._id
							: undefined
				);
			} catch (error) {
				if (!isMounted) return;

				setLoadError("Failed to load conversations");
				toast.current?.show({
					severity: "error",
					summary: "Failed to load conversations",
					detail: getErrorMessage(error),
					life: 3000
				});
			} finally {
				if (isMounted) setIsLoading(false);
			}
		};

		loadChats();

		return () => {
			isMounted = false;
		};
	}, [currentUser, requestedId]);

	// Live updates: one socket for the page, joined to every conversation's room
	// so unread badges and open threads update as messages arrive.
	useEffect(() => {
		if (!currentUser) return;

		const socket = io(`${API_BASE}/conversation`, {
			withCredentials: true,
			transports: ["websocket"]
		});
		socketRef.current = socket;

		// Rooms are lost on every (re)connect: rejoin them all.
		let firstConnect = true;
		// One cookie refresh per refused handshake, so a dead session cannot loop.
		let retried = false;
		socket.on("connect", () => {
			retried = false;
			chatsRef.current.forEach(chat => socket.emit("conversation:join", chat._id));
			if (selectedIdRef.current) socket.emit("conversation:seen", selectedIdRef.current);
			// The mount fetch covers the first connect; after a reconnect, catch up
			// on messages the room never delivered during the gap.
			if (firstConnect) {
				firstConnect = false;
				return;
			}
			void (async () => {
				try {
					const fresh = await fetchConversations();
					if (socketRef.current !== socket) return;
					setChats(curr =>
						fresh.map(f => {
							const old = curr.find(c => c._id === f._id);
							// Keep the open thread on screen; other threads reload when opened.
							return old?.messagesLoaded && f._id === selectedIdRef.current
								? { ...f, messages: old.messages, messagesLoaded: true }
								: f;
						})
					);
					const id = selectedIdRef.current;
					if (!id || !fresh.some(c => c._id === id)) return;
					const { data } = await axios.get<Conversation>(`${API_BASE}/conversation/${id}`, {
						withCredentials: true
					});
					if (socketRef.current === socket) mergeConversation(data);
				} catch {
					/* best effort: the next reconnect or a reload catches up */
				}
			})();
		});

		// The server drops the socket when its access token expires and
		// socket.io never retries that. Refresh the cookie through an
		// interceptor-covered call (the interceptor skips /auth/ URLs), then
		// reconnect; if the refresh fails (401), stay disconnected.
		socket.on("disconnect", async reason => {
			if (reason !== "io server disconnect") return;
			try {
				await axios.get(`${API_BASE}/conversation`, { withCredentials: true });
				if (socketRef.current === socket) socket.connect();
			} catch {
				/* session over: do not reconnect */
			}
		});

		// After a long sleep the reconnect handshake carries an expired cookie: the
		// gateway refuses it and socket.io gives up (!socket.active). Refresh once, then retry.
		socket.on("connect_error", async () => {
			if (socket.active || retried) return;
			retried = true;
			try {
				await axios.get(`${API_BASE}/conversation`, { withCredentials: true });
				if (socketRef.current === socket) socket.connect();
			} catch {
				/* session over: do not reconnect */
			}
		});

		socket.on("message:new", (incoming: Message) => {
			setChats(curr =>
				curr.map(chat => {
					if (chat._id !== incoming.conversation) return chat;
					if (chat.messages.some(m => m._id === incoming._id)) return chat;

					// The gateway emits the raw message, so the sender may be an
					// unpopulated id; fill in the name from the member list.
					const msg = resolveSender(chat, incoming);
					const mine = msg.sender._id === actingId;
					// Idempotent, so a repeated updater call is harmless.
					if (!mine && chat._id === selectedIdRef.current)
						socket.emit("conversation:seen", chat._id);
					const messages = mine
						? chat.messages
								.filter(m => !(m._id.startsWith("local-") && m.data === msg.data))
								.concat(msg)
						: chat.messages.concat(msg);

					return {
						...chat,
						messages,
						lastMessage: msg,
						unreadCount:
							mine || chat._id === selectedIdRef.current
								? chat.unreadCount
								: (chat.unreadCount ?? 0) + 1
					};
				})
			);
		});

		return () => {
			socket.disconnect();
			socketRef.current = null;
		};
	}, [currentUser]);

	useEffect(() => {
		const socket = socketRef.current;
		if (!socket) return;
		chats.forEach(chat => socket.emit("conversation:join", chat._id));
	}, [chats.length, currentUser]);

	const selectedChat = chats.find(c => c._id === selectedId);
	const [application, setApplication] = useApplicationForConversation(
		selectedId,
		!!currentUser
	);
	const [statusOpen, setStatusOpen] = useState(false);
	const messagesRef = useRef<HTMLDivElement>(null);
	// Admins of a group: the student who created it, and the landlord once the
	// application has been sent to them.
	const canInvite =
		!!application &&
		!!currentUser &&
		(application.owner === actingId ||
			(application.landlord === actingId &&
				application.stage !== "NOT_SENT")) &&
		(!currentUser.teamOf || !!currentUser.teamOf.scopes?.includes("APPLICATIONS"));

	const createInvite = async () => {
		if (!application) return;
		try {
			const { data } = await axios.post<{ inviteToken: string }>(
				`${API_BASE}/application/${application._id}/invite`,
				{},
				{ withCredentials: true }
			);
			const link = `${INVITE_LINK_BASE}/${application._id}/join?invite=${encodeURIComponent(data.inviteToken)}`;
			try {
				await navigator.clipboard.writeText(link);
				toast.current?.show({
					severity: "success",
					summary: "Invite link copied",
					detail: "It works for 7 days. Creating a new one cancels this one.",
					life: 4000
				});
			} catch {
				// Clipboard can be blocked; show the link so it can be copied by hand.
				// Not sticky: the close icon is hidden site-wide (index.css), so a
				// sticky toast could never be dismissed.
				toast.current?.show({
					severity: "info",
					summary: "Invite link",
					detail: link,
					life: 20000
				});
			}
		} catch (error) {
			toast.current?.show({
				severity: "error",
				summary: "Could not create an invite",
				detail: getErrorMessage(error),
				life: 3000
			});
		}
	};

	const deleteApplication = async () => {
		if (!application) return;
		try {
			await axios.patch(
				`${API_BASE}/application/${application._id}/delete`,
				{},
				{ withCredentials: true }
			);
			setApplication(undefined);
			setStatusOpen(false);
			void queryClient.invalidateQueries({ queryKey: ["my-applications"] });
			void queryClient.invalidateQueries({ queryKey: ["shares"] });
			toast.current?.show({
				severity: "success",
				summary:
					application.stage === "OFFERED"
						? "You turned the offer down"
						: "Application deleted",
				life: 3000
			});
		} catch (error) {
			toast.current?.show({
				severity: "error",
				summary: "Could not delete the application",
				detail: getErrorMessage(error),
				life: 3000
			});
		}
	};

	const leaveApplication = async () => {
		if (!application) return;
		try {
			await axios.patch(
				`${API_BASE}/application/${application._id}/leave`,
				{},
				{ withCredentials: true }
			);
			setApplication(undefined);
			setStatusOpen(false);
			if (selectedId) {
				setChats(prev => prev.filter(c => c._id !== selectedId));
				setSelectedId(undefined);
			}
			void queryClient.invalidateQueries({ queryKey: ["my-applications"] });
			void queryClient.invalidateQueries({ queryKey: ["shares"] });
			toast.current?.show({ severity: "success", summary: "You left the group", life: 3000 });
		} catch (error) {
			toast.current?.show({
				severity: "error",
				summary: "Could not leave the group",
				detail: getErrorMessage(error),
				life: 3000
			});
		}
	};

	// Keep the newest message in view: jump straight to the bottom when a
	// conversation is opened, and glide down when a new message arrives.
	// The history arriving counts as opening, so it doesn't animate from the top.
	const messageCount = selectedChat?.messages.length ?? 0;
	const scrollKey = `${selectedId}:${!!selectedChat?.messagesLoaded}`;
	const lastScrolled = useRef({ key: "", count: 0 });
	useLayoutEffect(() => {
		const el = messagesRef.current;
		if (!el) return;
		const opened = lastScrolled.current.key !== scrollKey;
		const grew = messageCount > lastScrolled.current.count;
		lastScrolled.current = { key: scrollKey, count: messageCount };
		if (!opened && !grew) return;
		el.scrollTo({ top: el.scrollHeight, behavior: opened ? "auto" : "smooth" });
	}, [scrollKey, messageCount]);
	// Derived booleans (rather than `chats` itself) so these effects re-run when
	// the selected conversation appears or finishes loading, not on every list
	// update. With a `?conversation=` deep link, `selectedId` is set before the
	// list has loaded, so keying only on `selectedId` would never fire.
	const selectedExists = !!selectedChat;
	const selectedLoaded = !!selectedChat?.messagesLoaded;

	// Load the full message history the first time a conversation is opened.
	useEffect(() => {
		if (!selectedId || !currentUser || !selectedExists || selectedLoaded) return;

		let cancelled = false;
		(async () => {
			try {
				const { data } = await axios.get<Conversation>(
					`${API_BASE}/conversation/${selectedId}`,
					{ withCredentials: true }
				);
				if (cancelled) return;
				mergeConversation(data);
			} catch (error) {
				if (cancelled) return;
				toast.current?.show({
					severity: "error",
					summary: "Failed to load messages",
					detail: getErrorMessage(error),
					life: 3000
				});
			}
		})();

		return () => {
			cancelled = true;
		};
	}, [selectedId, currentUser, selectedExists, selectedLoaded]);

	// Once the open conversation's messages are available, mark it as seen.
	useEffect(() => {
		if (!selectedId || !currentUser || !selectedLoaded) return;

		socketRef.current?.emit("conversation:seen", selectedId);
		setChats(curr =>
			curr.map(c => (c._id === selectedId ? { ...c, unreadCount: 0 } : c))
		);
	}, [selectedId, currentUser, selectedLoaded]);
	const visibleChats = chats
		.filter(c => c.name.toLowerCase().includes(search.toLowerCase()))
		.sort((a, b) => getConversationTime(b).getTime() - getConversationTime(a).getTime());

	const isMe = (msg: Message) => !!currentUser && msg.sender._id === actingId;

	const sendMessage = async (message: string) => {
		if (!message.trim() || !selectedId || !currentUser) return;

		const optimisticMessage: Message = {
			sender: { ...currentUser, _id: actingId! },
			data: message,
			_id: `local-${Date.now()}`,
			messageType: "Text",
			createdAt: new Date().toISOString(),
			conversation: selectedId,
			seenUsers: [actingId!],
			deliveredTo: []
		};

		appendMessage(selectedId, optimisticMessage);

		try {
			await axios.post(
				`${API_BASE}/conversation/${selectedId}/sendMessage`,
				{ message },
				{ withCredentials: true }
			);
		} catch (error) {
			setChats(curr =>
				curr.map(chat =>
					chat._id === selectedId
						? {
								...chat,
								messages: chat.messages.filter(
									msg => msg._id !== optimisticMessage._id
								)
							}
						: chat
				)
			);
			throw error;
		}
		// The server already has the message: a failed refresh must not report a failed send (the socket merges it).
		try {
			const { data } = await axios.get<Conversation>(
				`${API_BASE}/conversation/${selectedId}`,
				{ withCredentials: true }
			);
			mergeConversation(data);
		} catch {
			/* ignored */
		}
	};

	const appendMessage = (conversationId: string, msg: Message) => {
		setChats(curr => {
			const idx = curr.findIndex(val => val._id === conversationId);
			if (idx === -1) return curr;

			const chat = curr[idx];
			const modified: Conversation = {
				...chat,
				messages: chat.messages.concat(msg)
			};

			const output = [...curr];
			output.splice(idx, 1, modified);
			return output;
		});
	};

	// Apply a freshly fetched GET /conversation/:id payload (full history, but no
	// list metadata) on top of the list entry without losing that metadata.
	const mergeConversation = (fetched: Conversation) => {
		const sorted = sortConversation(fetched);
		setChats(curr =>
			curr.map(chat =>
				chat._id === fetched._id
					? {
							...chat,
							...sorted,
							messages: sorted.messages.map(m => resolveSender(sorted, m)),
							lastMessage: sorted.messages.at(-1) ?? chat.lastMessage,
							unreadCount: chat.unreadCount,
							messagesLoaded: true
						}
					: chat
			)
		);
	};

	return (
		<>
			{/* Fills the area beside the sidebar (below the 56px top bar on mobile). */}
			<Toast ref={toast} />
			<div data-sk-thread={selectedChat ? "" : undefined} className="h-[calc(100dvh-3.5rem-var(--sk-tabbar))] bg-sk-bg md:h-dvh">
				<div className="flex h-full overflow-hidden">
					<div className={`w-full lg:w-[280px] lg:shrink-0 bg-sk-bg border-r-1 border-sk-border flex-col min-h-0 ${selectedChat ? "hidden lg:flex" : "flex"}`}>
						<div className="flex items-center gap-2 px-4 pt-6 pb-4">
							<div className="relative flex-1">
								<i className="pi pi-search absolute left-3.5 top-1/2 -translate-y-1/2 text-sk-muted text-sm" />
								<input
									value={search}
									onChange={e => setSearch(e.target.value)}
									type="text"
									placeholder="Search conversations"
									aria-label="Search conversations"
									className={field}
									style={{ paddingLeft: "2.5rem" }}
								/>
							</div>
						</div>
						<div className="flex-1 overflow-y-auto divide-y divide-[var(--gray-900)]">
							{isLoading ? (
								<div className="p-6 text-center text-sm text-sk-muted">
									Loading conversations...
								</div>
							) : (
								visibleChats.map(conversation => (
									<ConverationsElem
										key={conversation._id}
										converation={conversation}
										currentUser={currentUser}
										selected={selectedId}
										setSelected={setSelectedId}
									/>
								))
							)}
							{!isLoading && visibleChats.length === 0 && (
								<div className="p-6 text-center text-sm text-sk-muted">
									{loadError ?? "No conversations found"}
								</div>
							)}
						</div>
					</div>

					{/* Chat Panel */}
					<div className={`w-full min-w-0 lg:flex-1 flex-col bg-sk-bg min-h-0 ${selectedChat ? "flex" : "hidden lg:flex"}`}>
						{selectedChat ? (
							<>
								{/* Header */}
								<div className="flex items-center justify-between gap-2 px-3 py-2 md:px-6 md:py-4 border-b-1 border-sk-border">
									<div className="flex min-w-0 items-center gap-3">
										<button
											type="button"
											aria-label="Back to conversations"
											className="lg:hidden flex h-11 w-11 shrink-0 items-center justify-center text-sk-text2"
											onClick={() => setSelectedId(undefined)}
										>
											<i className="pi pi-arrow-left" />
										</button>
										<ConversationAvatar conversation={selectedChat} size={44} />
										<div className="flex min-w-0 flex-col">
											<h2 className="truncate text-lg font-semibold text-sk-text">
												{selectedChat.name}
											</h2>
											<p className="truncate text-sm text-sk-muted">
												Members: {formatMembers(selectedChat.users)}
											</p>
										</div>
									</div>

									{/* Below lg: icon-only buttons so the name keeps the room. */}
									<div className="flex shrink-0 gap-2 max-lg:[&_.p-button-label]:hidden">
										{canInvite && (
											<Button
												label="Invite"
												aria-label="Invite"
												icon="pi pi-user-plus"
												onClick={() => void createInvite()}
												className="px-4 py-1 border border-sk-accent text-sk-link bg-transparent rounded-full text-sm max-lg:h-11 max-lg:w-11 max-lg:justify-center max-lg:px-0"
											/>
										)}
										<Button
											label="View status"
											aria-label="View status"
											icon="pi pi-info-circle"
											onClick={() => setStatusOpen(true)}
											className="px-4 py-1 border border-sk-accent text-sk-link bg-transparent rounded-full text-sm max-lg:h-11 max-lg:w-11 max-lg:justify-center max-lg:px-0"
										/>
									</div>
								</div>

								<ChatStatusDialog
									visible={statusOpen}
									onHide={() => setStatusOpen(false)}
									conversation={selectedChat}
									application={application}
									currentUser={currentUser}
									onDelete={deleteApplication}
									onLeave={leaveApplication}
								/>

								{/* Messages + Input */}
								<div className="flex flex-col flex-1 overflow-hidden min-h-0">
									<div
										ref={messagesRef}
										className="flex-1 px-4 py-4 overflow-y-auto space-y-3 bg-sk-bg"
									>
										{selectedChat.messages.length === 0 ? (
											<div className="h-full flex items-center justify-center text-sm text-sk-muted">
												No messages yet
											</div>
										) : (
											renderMessages(selectedChat.messages, isMe)
										)}
									</div>

									{/* Input */}
									{selectedChat.closedAt ? (
										<div className="p-4 text-center text-sm text-sk-muted">This conversation is closed.</div>
									) : (
										<ChatInput send={sendMessage} toast={toast.current} />
									)}
								</div>
							</>
						) : (
							<div className="h-full flex items-center justify-center text-sm text-sk-muted">
								Select a conversation to start chatting
							</div>
						)}
					</div>
				</div>
			</div>
		</>
	);
}

// Opens in the app (universal link) and joins the group with the invite secret.
const INVITE_LINK_BASE = "https://www.seekapp.uk/link/chat";

function useApplicationForConversation(
	conversationId: string | undefined,
	enabled: boolean
) {
	const [application, setApplication] = useState<ApplicationSummary>();

	useEffect(() => {
		setApplication(undefined);
		if (!conversationId || !enabled) return;

		let cancelled = false;
		axios
			.get<ApplicationSummary>(
				`${API_BASE}/application/conversation/${conversationId}`,
				{ withCredentials: true }
			)
			.then(({ data }) => {
				if (!cancelled) setApplication(data);
			})
			// Not every chat belongs to an application; no invite button then.
			.catch(() => undefined);

		return () => {
			cancelled = true;
		};
	}, [conversationId, enabled]);

	return [application, setApplication] as const;
}

const STAGE_INFO: Record<
	ApplicationSummary["stage"],
	{ label: string; detail: string; color: string }
> = {
	NOT_SENT: {
		label: "Not sent",
		detail: "The group is still preparing this application.",
		color: "var(--sk-muted)"
	},
	SENT: {
		label: "Sent to landlord",
		detail: "Waiting for the landlord to respond.",
		color: "var(--sk-accent)"
	},
	VIEWED: {
		label: "Viewing arranged",
		detail: "A viewing is booked or done. Waiting for the landlord to respond.",
		color: "var(--sk-accent)"
	},
	OFFERED: {
		label: "Offer received",
		detail: "The landlord made an offer. The group needs to accept it before it expires.",
		color: "var(--sk-accent)"
	},
	SIGNED: {
		label: "Signed",
		detail: "Everyone has signed the tenancy agreement.",
		color: "var(--sk-ok)"
	},
	WITHDRAWN: {
		label: "Withdrawn",
		detail: "The group withdrew from this application.",
		color: "var(--sk-muted)"
	},
	ACCEPTED: {
		label: "Accepted",
		detail: "The landlord accepted this application.",
		color: "var(--sk-ok)"
	},
	REJECTED: {
		label: "Rejected",
		detail: "The landlord declined this application.",
		color: "var(--sk-danger)"
	}
};

type ChatStatusDialogProps = {
	visible: boolean;
	onHide: () => void;
	conversation: Conversation;
	application?: ApplicationSummary;
	currentUser?: ChatUser;
	onDelete: () => Promise<void>;
	onLeave: () => Promise<void>;
};

// Web counterpart of the app's chat details screen: application status,
// members, and deleting the application for the student who owns it.
function ChatStatusDialog({
	visible,
	onHide,
	conversation,
	application,
	currentUser,
	onDelete,
	onLeave
}: ChatStatusDialogProps) {
	const [confirming, setConfirming] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const stage = application ? STAGE_INFO[application.stage] : undefined;
	const isOwner = !!application && application.owner === currentUser?._id;
	const offered = application?.stage === "OFFERED";
	const canLeave =
		!!application &&
		!isOwner &&
		!currentUser?.teamOf &&
		application.landlord !== currentUser?._id &&
		["NOT_SENT", "SENT", "VIEWED"].includes(application.stage);

	const hide = () => {
		setConfirming(false);
		onHide();
	};

	const handleDelete = async () => {
		setDeleting(true);
		await onDelete();
		setDeleting(false);
		setConfirming(false);
	};

	if (!visible) return null;
	return (
		<Modal title={conversation.name} onClose={hide}>
			<div className="flex flex-col gap-5 text-sk-text">
				<section>
					<h3 className="text-xs uppercase tracking-wide text-sk-muted mb-2">
						Application status
					</h3>
					{stage ? (
						<div className="flex items-start gap-3 rounded-lg p-3 bg-[var(--sk-card2)]">
							<span
								className="mt-1.5 shrink-0 rounded-full"
								style={{ width: 10, height: 10, background: stage.color }}
							/>
							<div>
								<p className="font-semibold">{stage.label}</p>
								<p className="text-sm text-sk-text2">{stage.detail}</p>
							</div>
						</div>
					) : (
						<p className="text-sm text-sk-text2">
							This chat isn't linked to an application.
						</p>
					)}
				</section>

				<section>
					<h3 className="text-xs uppercase tracking-wide text-sk-muted mb-2">
						Members ({conversation.users.length})
					</h3>
					<ul className="flex flex-col gap-3 max-h-64 overflow-y-auto">
						{conversation.users.map(member => (
							<li key={member._id} className="flex items-center gap-3">
								<MemberAvatar user={member} />
								<span className="font-medium">
									{member.name}
									{member._id === currentUser?._id && (
										<span className="text-sk-muted font-normal"> (you)</span>
									)}
								</span>
								{application?.owner === member._id && (
									<span className="ml-auto text-xs text-sk-link">
										Admin
									</span>
								)}
							</li>
						))}
					</ul>
				</section>

				{canLeave && (
					<button type="button" onClick={() => void onLeave()} className={`${btnSmGhost} self-start gap-2 !border-sk-danger-border !text-sk-danger`}>
						<i className="pi pi-sign-out" aria-hidden="true" /> Leave group
					</button>
				)}

				{isOwner && ["NOT_SENT", "SENT", "VIEWED", "OFFERED"].includes(application.stage) &&
					(confirming ? (
						<div className="flex flex-col gap-3 rounded-lg p-3 border border-red-500/60">
							<p className="text-sm">
								{offered
									? "The offer is withdrawn for your whole household. This can't be undone."
									: "Delete this application? This can't be undone."}
							</p>
							<div className="flex justify-end gap-2">
								<button type="button" onClick={() => setConfirming(false)} className={btnSmGhost}>
									Cancel
								</button>
								<button
									type="button"
									disabled={deleting}
									onClick={() => void handleDelete()}
									className={`${btnSmGhost} !border-sk-danger-border !text-sk-danger disabled:opacity-50`}
								>
									{deleting ? "Please wait…" : offered ? "Turn down" : "Delete"}
								</button>
							</div>
						</div>
					) : (
						<button type="button" onClick={() => setConfirming(true)} className={`${btnSmGhost} self-start gap-2 !border-sk-danger-border !text-sk-danger`}>
							<i className="pi pi-trash" aria-hidden="true" /> {offered ? "Turn down the offer" : "Delete application"}
						</button>
					))}
			</div>
		</Modal>
	);
}

function MemberAvatar({ user }: { user: ChatUser }) {
	const [errored, setErrored] = useState(false);
	if (user.profilePicUrl && !errored) {
		return (
			<img
				src={user.profilePicUrl}
				alt=""
				className="rounded-full object-cover shrink-0"
				style={{ width: 36, height: 36 }}
				onError={() => setErrored(true)}
			/>
		);
	}

	const initials = user.name
		.split(" ")
		.map(word => word[0])
		.filter(Boolean)
		.slice(0, 2)
		.join("")
		.toUpperCase();
	return (
		<div
			className="flex items-center justify-center rounded-full text-white text-xs font-semibold shrink-0"
			style={{ width: 36, height: 36, background: "#1b2f4a" }}
		>
			{initials}
		</div>
	);
}

// Every conversation the logged-in user is a member of, newest activity first.
async function fetchConversations(): Promise<Conversation[]> {
	const { data } = await axios.get<Conversation[]>(`${API_BASE}/conversation`, {
		withCredentials: true
	});

	return (data ?? [])
		.map(conversation => ({
			...sortConversation(conversation),
			lastMessage: conversation.lastMessage
				? resolveSender(conversation, conversation.lastMessage)
				: undefined
		}))
		.sort(
			(a, b) => getConversationTime(b).getTime() - getConversationTime(a).getTime()
		);
}

// Messages arriving over the socket carry an unpopulated sender (`{ _id }`);
// look the name up from the conversation's member list.
function resolveSender(conversation: Conversation, msg: Message): Message {
	if (msg.sender?.name) return msg;
	const senderId =
		typeof msg.sender === "string" ? msg.sender : msg.sender?._id;
	const member = conversation.users.find(u => u._id === senderId);
	return {
		...msg,
		sender: member ?? { _id: senderId ?? "", name: "Unknown" }
	};
}

function sortConversation(conversation: Conversation): Conversation {
	return {
		...conversation,
		messages: [...(conversation.messages ?? [])].sort(
			(a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
		)
	};
}

function latestMessage(conversation: Conversation): Message | undefined {
	return conversation.messages.at(-1) ?? conversation.lastMessage;
}

function getConversationTime(conversation: Conversation): Date {
	return new Date(latestMessage(conversation)?.createdAt ?? conversation.createdAt);
}

function getErrorMessage(error: unknown): string {
	if (axios.isAxiosError(error)) {
		const axiosError = error as AxiosError<{ message?: string }>;
		return axiosError.response?.data?.message ?? axiosError.message;
	}

	return "Please try again shortly.";
}

function renderMessages(messages: Message[], isMe: (msg: Message) => boolean) {
	const items: React.ReactNode[] = [];
	let lastDayKey: string | null = null;

	messages.forEach((msg, i) => {
		const dayKey = new Date(msg.createdAt).toDateString();
		if (dayKey !== lastDayKey) {
			items.push(
				<DateDivider key={`divider-${dayKey}`} label={formatDayDivider(msg.createdAt)} />
			);
			lastDayKey = dayKey;
		}

		const prev = messages[i - 1];
		const consecutive =
			!!prev &&
			prev.sender._id === msg.sender._id &&
			new Date(prev.createdAt).toDateString() === dayKey;

		items.push(
			<ChatMessage
				key={msg._id}
				data={msg}
				isMe={isMe(msg)}
				showLabel={!isMe(msg) && !consecutive}
			/>
		);
	});

	return items;
}

function formatMembers(users: ChatUser[]): string {
	const names = users.map(u => u.name);
	return names.length === 2 ? names.join(" & ") : names.join(", ");
}

function startOfDay(date: Date) {
	return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

function daysBetween(a: Date, b: Date) {
	return Math.round((startOfDay(a).getTime() - startOfDay(b).getTime()) / 86400000);
}

function formatDayDivider(dateStr: string): string {
	const date = new Date(dateStr);
	const now = new Date();
	const diff = daysBetween(now, date);

	if (diff === 0) return "Today";
	if (diff === 1) return "Yesterday";
	if (diff > 1 && diff < 7) return date.toLocaleDateString([], { weekday: "long" });
	return date.toLocaleDateString([], {
		month: "long",
		day: "numeric",
		year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined
	});
}

function formatListTimestamp(dateStr?: string): string {
	if (!dateStr) return "";
	const date = new Date(dateStr);
	const now = new Date();
	const diff = daysBetween(now, date);

	if (diff === 0) return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
	if (diff === 1) return "Yesterday";
	if (diff > 1 && diff < 7) return date.toLocaleDateString([], { weekday: "short" });
	return date.toLocaleDateString([], {
		month: "short",
		day: "numeric",
		year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined
	});
}

function DateDivider({ label }: { label: string }) {
	return (
		<div className="flex items-center gap-3 px-2">
			<div className="flex-1 h-px bg-[var(--gray-900)]" />
			<span className="text-xs text-sk-muted shrink-0">{label}</span>
			<div className="flex-1 h-px bg-[var(--gray-900)]" />
		</div>
	);
}

type ChatInputProps = {
	send: (message: string) => Promise<void>;
	toast: Toast | null;
};

function ChatInput({ send, toast }: ChatInputProps) {
	const [input, setInput] = useState<string>("");
	const [sending, setSending] = useState(false);

	const handleSend = async () => {
		if (sending || !input.trim()) return;
		setSending(true);
		try {
			await send(input);
			setInput("");
		} catch {
			toast?.show({
				severity: "error",
				summary: "Failed to send message",
				detail: "Failed to send a message in this chat",
				life: 3000
			});
		} finally {
			setSending(false);
		}
	};

	return (
		<div className="border-t-1 border-sk-border p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex items-center gap-3">
			<input
				value={input}
				onChange={e => setInput(e.target.value)}
				onKeyDown={e => e.key === "Enter" && handleSend()}
				className={field}
				placeholder="Type a message..."
				aria-label="Message"
			/>
			<Button
				onClick={() => handleSend()}
				label="Send"
				disabled={sending}
				className="min-h-11 shrink-0 px-4 py-1 border border-sk-accent text-sk-link bg-transparent rounded-full text-sm"
			/>
		</div>
	);
}

type ChatMessageProp = {
	data: Message;
	isMe: boolean;
	showLabel: boolean;
};

function ChatMessage({ data, isMe, showLabel }: ChatMessageProp) {
	return (
		<div className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
			<div className="max-w-[80%] md:max-w-[55%]">
				{showLabel && (
					<div className="text-xs mb-1 text-sk-text2">{data.sender.name}</div>
				)}
				<div
					className={`px-4 py-3 text-sm rounded-xl shadow-sm border ${
						isMe
							? "bg-sk-accent text-sk-on-accent border-sk-accent"
							: "chat-bubble--received"
					}`}
				>
					<MessageContent data={data} />
				</div>
				<div
					className={`text-xs mt-1 text-sk-muted ${
						isMe ? "text-right" : ""
					}`}
				>
					{new Date(data.createdAt).toLocaleTimeString([], {
						hour: "numeric",
						minute: "2-digit"
					})}
				</div>
			</div>
		</div>
	);
}

function MessageContent({ data }: { data: Message }) {
	const [imageErrored, setImageErrored] = useState(false);
	const isImageUrl =
		data.messageType === "Image" && /^(https?:)?\/\//.test(data.data);

	if (isImageUrl && !imageErrored) {
		return (
			<img
				src={data.data}
				alt="Attachment"
				className="max-w-full max-h-64 rounded-lg"
				onError={() => setImageErrored(true)}
			/>
		);
	}

	if (data.messageType === "Image") {
		return (
			<span className="flex items-center gap-2">
				<i className="pi pi-image" />
				{data.data}
			</span>
		);
	}

	return <>{data.data}</>;
}

type AvatarConfig = { icon?: string; initials?: string; color: string };

const AVATAR_CONFIG: Record<string, AvatarConfig> = {
	c1: { initials: "A&B", color: "var(--sk-ok)" },
	c2: { icon: "pi pi-building", color: "#1b2f4a" },
	c3: { initials: "SF", color: "#1b2f4a" },
	c4: { icon: "pi pi-calendar", color: "#1b2f4a" },
	c5: { icon: "pi pi-wrench", color: "#1b2f4a" }
};

function getAvatarConfig(conversation: Conversation): AvatarConfig {
	if (AVATAR_CONFIG[conversation._id]) return AVATAR_CONFIG[conversation._id];

	const initials = conversation.name
		.split(" ")
		.map(word => word[0])
		.filter(Boolean)
		.slice(0, 2)
		.join("")
		.toUpperCase();

	return { initials, color: "#1b2f4a" };
}

function ConversationAvatar({
	conversation,
	size = 40
}: {
	conversation: Conversation;
	size?: number;
}) {
	const imageUrl =
		conversation.avatar && /^https?:\/\//.test(conversation.avatar)
			? conversation.avatar
			: undefined;

	if (imageUrl) {
		return (
			<img
				src={imageUrl}
				alt={conversation.name}
				className="rounded-full object-cover shrink-0"
				style={{ width: size, height: size }}
			/>
		);
	}

	const { icon, initials, color } = getAvatarConfig(conversation);

	return (
		<div
			className="flex items-center justify-center rounded-full text-white font-semibold shrink-0"
			style={{ width: size, height: size, background: color, fontSize: size * 0.35 }}
		>
			{icon ? <i className={icon} /> : initials}
		</div>
	);
}

type ConverationElemProp = {
	selected?: string;
	setSelected: Dispatch<SetStateAction<string | undefined>>;
	converation: Conversation;
	currentUser?: ChatUser;
};

function ConverationsElem({
	selected,
	setSelected,
	converation,
	currentUser
}: ConverationElemProp) {
	const isSelected = selected === converation._id;
	const lastMessage = latestMessage(converation);
	const lastActivity = lastMessage?.createdAt ?? converation.createdAt;

	return (
		<div
			key={converation._id}
			onClick={() => setSelected(converation._id)}
			className={`relative flex items-center justify-between gap-4 p-4 px-5 cursor-pointer transition ${
				isSelected ? "bg-[var(--sk-card2)]" : "hover:bg-[var(--sk-card2)]"
			}`}
		>
			<div
				className={`absolute left-0 top-0 bottom-0 w-[3px] ${
					isSelected ? "bg-sk-accent" : "bg-transparent"
				}`}
			/>
			<div className="flex items-center gap-3 overflow-hidden">
				<ConversationAvatar conversation={converation} />
				<div className="overflow-hidden">
					<p className="font-medium text-base text-sk-text truncate">
						{converation.name}
					</p>
					{lastMessage && (
						<p className="text-sm truncate">
							{currentUser && lastMessage.sender._id === (currentUser.teamOf?.ownerId ?? currentUser._id) && (
								<span className="text-sk-link">You: </span>
							)}
							<span className="text-sk-text2">{lastMessage.data}</span>
						</p>
					)}
				</div>
			</div>
			<div className="flex flex-col items-end shrink-0 min-w-[50px] gap-1.5">
				<p className="text-sm text-sk-muted">{formatListTimestamp(lastActivity)}</p>
				{!!converation.unreadCount && (
					<span
						className="flex items-center justify-center rounded-full text-[11px] font-semibold text-sk-on-accent"
						style={{
							width: 18,
							height: 18,
							background: "var(--sk-accent)"
						}}
					>
						{converation.unreadCount}
					</span>
				)}
			</div>
		</div>
	);
}
