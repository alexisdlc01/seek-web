import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import ListingsMap from "../components/ListingsMap.jsx";
import { ApplyModal, ListingDetailModal } from "../components/StudentListing.jsx";
import { ErrorState } from "../components/sk.jsx";
import { api, errMessage, fmtDate } from "../lib/landlord.js";
import { perPerson, photoBackground, pounds, usePassport } from "../lib/student.js";

const UNIVERSITY = { lat: 56.3417, lng: -2.7943, label: "Univ. of St Andrews" };
const SAMPLE_ASK = "4-bed near University of St Andrews, under £750, bills included";

// Chips map to server filters where the API has them, otherwise to a
// client-side check on the listings already loaded for the map area.
const CHIPS = [
	{ key: "Under £750", params: { maxRent: 750 } },
	{ key: "Bills included", params: { billsIncluded: true } },
	{ key: "4+ beds", params: { minBedrooms: 4 } },
	{
		key: "From Sept 2027",
		test: (l) =>
			(!l.availableFrom || new Date(l.availableFrom) <= new Date("2027-09-30")) &&
			(!l.availableUntil || new Date(l.availableUntil) >= new Date("2027-09-01"))
	},
	{
		key: "Accepts guarantor service",
		test: (l) => (l.criteria?.guarantor ?? "UK_OR_SERVICE") !== "UK_ONLY"
	}
];

const round = (n) => Math.round(n * 1000) / 1000;

const toggleIn = (set, key) => {
	const next = new Set(set);
	next.has(key) ? next.delete(key) : next.add(key);
	return next;
};

/** Normalise /listings/filter and /ai/search-chat rows to one card shape. */
const fromListing = (l) => ({
	id: l._id,
	lat: l.lat ?? l.location?.coordinates?.[1],
	lng: l.lng ?? l.location?.coordinates?.[0],
	title: l.propertyTitle,
	each: perPerson(l),
	shared: (l.numOfPeople ?? 1) > 1,
	bills: l.billsIncluded,
	beds: l.bedroomsCount,
	epc: l.epcRating,
	area: l.cityTown,
	availableFrom: l.availableFrom,
	photo: l.photos?.[0]
});
const fromAi = (l) => ({
	id: l.id,
	lat: l.lat,
	lng: l.lng,
	title: l.title,
	each: l.rentPerPerson,
	shared: l.rentPerPerson !== l.monthlyRent,
	bills: l.billsIncluded,
	beds: l.bedrooms,
	area: l.city,
	availableFrom: l.availableFrom,
	distanceKm: l.distanceKm,
	photo: l.photo,
	match: l.match,
	reasons: l.reasons ?? [],
	checks: l.checks ?? []
});

export default function StudentFind() {
	const qc = useQueryClient();
	const [bounds, setBounds] = useState(null);
	const [chips, setChips] = useState(() => new Set(["Under £750"]));
	const [selected, setSelected] = useState(null);
	const [hovered, setHovered] = useState(null);
	const [searchParams] = useSearchParams();
	const [detailId, setDetailId] = useState(() => searchParams.get("home")); // shared listing link
	const [applyId, setApplyId] = useState(null);
	const [savedOnly, setSavedOnly] = useState(() => searchParams.get("saved") === "1");
	const [ask, setAsk] = useState("");
	const [chat, setChat] = useState([]); // [{role, content}]
	const [ai, setAi] = useState(null); // last /ai/search-chat result
	const [notice, setNotice] = useState("");
	const [view, setView] = useState("map"); // phone only: map with a card carousel, or the full list
	const carouselRef = useRef(null);
	const [pickNo, setPickNo] = useState(0); // bumps on every map tap, so re-tapping the selected pill re-centres its card
	const passportQ = usePassport();

	const onBoundsChange = useCallback((b) => {
		const r = { minLat: round(b.minLat), maxLat: round(b.maxLat), minLng: round(b.minLng), maxLng: round(b.maxLng) };
		setBounds((prev) => (prev && JSON.stringify(prev) === JSON.stringify(r) ? prev : r));
	}, []);

	const active = CHIPS.filter((c) => chips.has(c.key));
	const params = Object.assign({ limit: 50 }, bounds, ...active.map((c) => c.params ?? {}));

	const paramsKey = JSON.stringify(params);
	// Extra pages appended by "Load more"; ignored once the filters or map area change.
	const [more, setMore] = useState({ key: "", rows: [], page: 1, done: false, busy: false });
	const extra = more.key === paramsKey ? more : { rows: [], page: 1, done: false };

	const listingsQ = useQuery({
		queryKey: ["listings-bbox", params],
		enabled: !!bounds,
		placeholderData: keepPreviousData,
		queryFn: async () => (await api.get("/listings/filter", { params })).data
	});

	const loadMore = async () => {
		const page = extra.page + 1;
		setMore({ ...extra, key: paramsKey, busy: true });
		try {
			const rows = (await api.get("/listings/filter", { params: { ...params, page } })).data;
			setMore({ key: paramsKey, rows: [...extra.rows, ...rows], page, done: rows.length < params.limit, busy: false });
		} catch (e) {
			setMore({ ...extra, key: paramsKey, busy: false });
			setNotice(errMessage(e, "We couldn't load more homes."));
		}
	};
	const mayHaveMore = !extra.done && (listingsQ.data?.length ?? 0) >= params.limit;

	const likedQ = useQuery({
		queryKey: ["liked-listings"],
		queryFn: async () => (await api.get("/listings/like")).data
	});
	const liked = useMemo(() => new Set((likedQ.data?.data ?? []).map((l) => l._id)), [likedQ.data]);

	const like = useMutation({
		mutationFn: ({ id, on }) => api.patch(`/listings/${on ? "like" : "unlike"}/${id}`),
		onMutate: async ({ id, on }) => {
			await qc.cancelQueries({ queryKey: ["liked-listings"] });
			const prev = qc.getQueryData(["liked-listings"]);
			qc.setQueryData(["liked-listings"], (old) => {
				const data = (old?.data ?? []).filter((l) => l._id !== id);
				return { ...old, data: on ? [...data, { _id: id }] : data };
			});
			return { prev };
		},
		onError: (e, _v, ctx) => {
			qc.setQueryData(["liked-listings"], ctx?.prev);
			setNotice(errMessage(e, "We couldn't save that home."));
		},
		onSettled: () => qc.invalidateQueries({ queryKey: ["liked-listings"] })
	});
	const toggleSave = (id) => like.mutate({ id, on: !liked.has(id) });

	const searchSeq = useRef(0); // Clear bumps it so a late response is ignored
	const searchChat = useMutation({
		mutationFn: async ({ messages }) => (await api.post("/ai/search-chat", { messages })).data,
		onSuccess: (data, { messages, seq }) => {
			if (seq !== searchSeq.current) return;
			setAi(data);
			setChat([...messages, { role: "assistant", content: data.reply }]);
			setSelected(data.listings?.[0]?.id ?? null);
		},
		onError: (e) => setNotice(errMessage(e, "Search isn't available right now."))
	});
	const send = (raw) => {
		const text = raw.trim().slice(0, 2000);
		if (!text) return;
		setNotice("");
		const messages = [...chat, { role: "user", content: text }].slice(-20);
		setChat(messages);
		setAsk("");
		setView("list"); // on a phone the AI reply lives in the list view
		searchChat.mutate({ messages, seq: ++searchSeq.current });
	};
	const sendAsk = (e) => {
		e.preventDefault();
		send(ask.trim() || (chat.length ? "" : SAMPLE_ASK)); // empty first search runs the placeholder example
	};
	const clearAi = () => {
		searchSeq.current++;
		searchChat.reset();
		setAi(null);
		setChat([]);
		setAsk("");
	};

	// Map area listings, with the client-side chips applied.
	const areaHomes = useMemo(
		() =>
			[...(listingsQ.data ?? []), ...extra.rows]
				.filter((l) => active.every((c) => !c.test || c.test(l)))
				.map(fromListing)
				.filter((h) => h.lat != null && h.lng != null),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[listingsQ.data, extra.rows, chips]
	);
	const aiHomes = useMemo(() => (ai?.listings ?? []).map(fromAi), [ai]);
	// Saved homes come from /listings/like, so they show even outside the map area and filters (the optimistic `{_id}` stub is skipped).
	const savedHomes = useMemo(() => (likedQ.data?.data ?? []).filter((l) => l.propertyTitle).map(fromListing), [likedQ.data]);
	const homes = savedOnly ? savedHomes : ai ? aiHomes : areaHomes;
	const highlightIds = useMemo(() => (ai && !savedOnly ? new Set(aiHomes.map((h) => h.id)) : null), [ai, savedOnly, aiHomes]);
	const fitTo = useMemo(() => {
		const hs = savedOnly ? savedHomes : aiHomes;
		return hs.length ? hs.filter((h) => h.lat != null).map((h) => [h.lat, h.lng]) : null;
	}, [savedOnly, savedHomes, aiHomes]);
	const mapHomes = useMemo(() => {
		const byId = new Map((savedOnly ? savedHomes : areaHomes).filter((h) => h.lat != null).map((h) => [h.id, h]));
		if (!savedOnly) aiHomes.forEach((h) => h.lat != null && byId.set(h.id, h));
		return [...byId.values()].map((h) => ({
			id: h.id,
			lat: h.lat,
			lng: h.lng,
			price: pounds(h.each),
			priceNote: h.shared ? "pcm each" : "pcm",
			title: h.title,
			photo: h.photo,
			saved: liked.has(h.id),
			subtitle: [h.beds ? `${h.beds} bed` : null, h.area, h.availableFrom ? `free ${fmtDate(h.availableFrom)}` : null].filter(Boolean).join(" · ")
		}));
	}, [areaHomes, aiHomes, savedHomes, savedOnly, liked]);

	const p = passportQ.data;

	// A pin tapped on the phone map brings its card into the carousel.
	useEffect(() => {
		const el = selected && carouselRef.current?.querySelector(`[data-id="${selected}"]`);
		if (el && el.offsetParent) el.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
	}, [selected, pickNo]);

	return (
		<div className="flex h-[calc(100dvh-3.5rem-var(--sk-tabbar))] flex-col md:h-screen">
			<div className="flex flex-col gap-2.5 border-b border-sk-border px-4 pb-2.5 pt-3 md:gap-3 md:px-6 md:pb-3.5 md:pt-5">
				<form onSubmit={sendAsk} className="flex items-center gap-2.5">
					<div className="flex h-12 flex-1 items-center gap-2.5 rounded-[14px] md:h-[52px] border border-sk-accent bg-sk-card pl-4 pr-2">
						<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--sk-link)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" /></svg>
						<label htmlFor="ask" className="sr-only">Search homes</label>
						<input
							id="ask"
							value={ask}
							onChange={(e) => setAsk(e.target.value)}
							maxLength={2000}
							placeholder={chat.length ? "Refine: under £600, from September, bills included…" : SAMPLE_ASK}
							className="min-w-0 flex-1 border-none bg-transparent text-[15px] text-sk-text outline-none"
						/>
						<button type="submit" disabled={searchChat.isPending} className="h-[38px] cursor-pointer rounded-[10px] border-none bg-sk-accent px-3.5 text-[13.5px] font-semibold text-sk-on-accent disabled:opacity-60">
							{searchChat.isPending ? "Asking…" : chat.length ? "Send" : "Search"}
						</button>
					</div>
				</form>
				<div className="-mx-4 flex gap-2 overflow-x-auto px-4 text-[13px] [scrollbar-width:none] md:mx-0 md:flex-wrap md:overflow-visible md:px-0" role="group" aria-label="Filters">
					<button
						type="button"
						aria-pressed={savedOnly}
						onClick={() => setSavedOnly((v) => !v)}
						className={`h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 ${savedOnly ? "border-none bg-sk-accent font-semibold text-sk-on-accent" : "border border-sk-border2 bg-transparent text-sk-text"}`}
					>
						Saved ({liked.size})
					</button>
					{CHIPS.map(({ key }) => (
						<button
							key={key}
							type="button"
							aria-pressed={chips.has(key)}
							onClick={() => setChips((s) => toggleIn(s, key))}
							className={`h-[34px] shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 ${chips.has(key) ? "border-none bg-sk-accent font-semibold text-sk-on-accent" : "border border-sk-border2 bg-transparent text-sk-text"}`}
						>
							{key}
						</button>
					))}
				</div>
			</div>

			<div className="relative flex min-h-0 flex-1 flex-col md:flex-row">
				{/* Phone: the map fills the screen and this list covers it when "List" is picked. */}
				<section
					aria-label="Homes"
					className={`flex min-w-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-20 pt-[18px] max-md:absolute max-md:inset-0 max-md:z-10 max-md:bg-sk-bg md:px-6 md:pb-[18px] ${view === "map" ? "max-md:hidden" : ""}`}
				>
					{chat.length > 0 && (
						<section aria-label="Search conversation" className="flex flex-col gap-2 rounded-2xl bg-sk-card2 p-3.5">
							<div className="flex items-center justify-between">
								<span className="text-xs font-bold text-sk-link">{ai?.source === "ai" ? "Seek AI" : "Seek search"}</span>
								<button type="button" onClick={clearAi} className="cursor-pointer border-none bg-transparent text-[13px] font-semibold text-sk-link">
									Clear
								</button>
							</div>
							<ol className="m-0 flex list-none flex-col gap-2 p-0" aria-live="polite">
								{chat.map((m, i) => (
									<li
										key={i}
										className={`max-w-[85%] whitespace-pre-line rounded-xl px-3 py-2 text-[13.5px] leading-snug ${m.role === "user" ? "self-end bg-sk-accent text-sk-on-accent" : "self-start bg-sk-card text-sk-text2"}`}
									>
										{m.content}
									</li>
								))}
								{searchChat.isPending && <li className="self-start text-[13px] text-sk-muted">Searching…</li>}
							</ol>
							{!searchChat.isPending && ai?.suggestions?.length > 0 && (
								<div className="flex flex-wrap gap-2" aria-label="Suggested replies">
									{ai.suggestions.map((sg) => (
										<button
											key={sg}
											type="button"
											onClick={() => send(sg)}
											className="h-[30px] cursor-pointer rounded-full border border-sk-border2 bg-transparent px-3 text-[12.5px] text-sk-text"
										>
											{sg}
										</button>
									))}
								</div>
							)}
							{ai?.relaxed?.length > 0 && (
								<span className="text-[12.5px] text-sk-muted">
									Nothing matched everything, so we relaxed: {ai.relaxed.map((r) => (r === "billsIncluded" ? "bills included" : r === "minBedrooms" ? "bedrooms" : r)).join(", ")}.
								</span>
							)}
						</section>
					)}

					{notice && <div role="alert" className="rounded-xl bg-sk-warn-bg p-3 text-sm text-sk-warn">{notice}</div>}

					<div className="flex flex-wrap items-center justify-between gap-2">
						<h1 className="font-display text-xl font-semibold">
							{savedOnly ? `${homes.length} saved ${homes.length === 1 ? "home" : "homes"}` : ai ? `${homes.length} ${homes.length === 1 ? "home matches" : "homes match"} · sorted by match` : listingsQ.isLoading || !bounds ? "Finding homes on the map…" : `${homes.length}${mayHaveMore ? "+" : ""} ${homes.length === 1 ? "home" : "homes"} in this map area`}
						</h1>
						{p && (
							<Link to="/student/profile" className="rounded-[10px] bg-sk-tint px-3 py-2 text-[13px] font-semibold text-sk-link no-underline">
								Seek Passport {p.completed} of {p.total} complete · apply in one click
							</Link>
						)}
					</div>

					{listingsQ.isError && !ai && !savedOnly && <ErrorState error={listingsQ.error} onRetry={() => listingsQ.refetch()} />}
					{(savedOnly ? likedQ.isSuccess : !listingsQ.isLoading && bounds && !listingsQ.isError) && homes.length === 0 && (
						<div className="rounded-2xl border border-dashed border-sk-border2 p-6 text-center text-sm text-sk-text2">
							{savedOnly ? "Tap the heart on a home to save it here." : ai ? "Nothing matched your search. Try a higher budget or a wider area." : "No homes here with these filters. Move the map, remove a filter or try a new search."}
						</div>
					)}

					<div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
						{homes.map((h, i) => (
							<article
								key={h.id}
								onMouseEnter={() => setHovered(h.id)}
								onMouseLeave={() => setHovered(null)}
								className={`flex flex-col overflow-hidden rounded-2xl border-2 bg-sk-card ${h.id === selected ? "border-sk-accent" : "border-transparent"}`}
							>
								<button
									type="button"
									onClick={() => {
										setSelected(h.id);
										setDetailId(h.id);
									}}
									aria-label={`Open ${h.title}`}
									className="flex w-full cursor-pointer flex-col border-none bg-transparent p-0 text-left text-inherit"
								>
									<div className="relative h-[150px] w-full p-2.5" style={{ background: photoBackground(h.photo, i) }}>
										{h.match != null && <span className="rounded-md bg-sk-accent px-2 py-1 text-[11.5px] font-bold text-sk-on-accent">{h.match}% match</span>}
									</div>
									<div className="flex flex-col gap-1 px-3.5 pb-1 pt-3">
										<span className="text-[15px] font-semibold">{h.title}</span>
										<span className="text-[13px] text-sk-text2">
											{pounds(h.each)} pcm{h.shared ? " each" : ""} · {h.bills ? "bills incl." : "bills extra"}
											{h.epc ? ` · EPC ${h.epc}` : ""}
										</span>
										{h.reasons?.length > 0 && <span className="text-[12.5px] text-sk-text2">{h.reasons.join(" · ")}</span>}
										{h.checks?.map((c) => (
											<span key={c.text} className={`text-[12.5px] ${c.kind === "pass" ? "text-sk-ok" : "text-sk-warn"}`}>
												{c.kind === "pass" ? "✓" : "!"} {c.text}
											</span>
										))}
										<span className="text-[12.5px] text-sk-link">
											{[h.beds ? `${h.beds} bed` : null, h.distanceKm != null ? `${h.distanceKm.toFixed(1)} km to campus` : h.area, h.availableFrom ? `free ${fmtDate(h.availableFrom)}` : null]
												.filter(Boolean)
												.join(" · ")}
										</span>
									</div>
								</button>
								<div className="flex gap-2 px-3.5 pb-3.5 pt-2">
									<button
										type="button"
										onClick={() => setApplyId(h.id)}
										className="flex h-10 flex-1 cursor-pointer items-center justify-center rounded-[10px] border-none bg-sk-accent text-[13px] font-semibold text-sk-on-accent"
									>
										Apply with Passport
									</button>
									<button
										type="button"
										aria-pressed={liked.has(h.id)}
										onClick={() => toggleSave(h.id)}
										className="h-10 cursor-pointer rounded-[10px] border border-sk-border2 bg-transparent px-3 text-[13px] font-semibold text-sk-text"
									>
										{liked.has(h.id) ? "Saved" : "Save"}
									</button>
								</div>
							</article>
						))}
					</div>
					{!ai && !savedOnly && mayHaveMore && (
						<button type="button" onClick={loadMore} disabled={more.busy} className="cursor-pointer self-center rounded-[10px] border border-sk-border2 bg-sk-card px-4 py-2.5 text-[13.5px] font-semibold text-sk-text disabled:opacity-60">
							{more.busy ? "Loading…" : "Load more homes"}
						</button>
					)}
				</section>

				<section aria-label="Map" className="relative min-h-0 flex-1 md:w-[470px] md:flex-none md:border-l md:border-sk-border">
					<ListingsMap
						listings={mapHomes}
						selectedId={selected}
						hoveredId={hovered}
						onSelect={(id) => {
							setSelected(id);
							setPickNo((n) => n + 1);
						}}
						onOpen={(id) => {
							setSelected(id);
							setDetailId(id);
						}}
						onToggleSave={toggleSave}
						landmark={UNIVERSITY}
						center={[56.3398, -2.7967]}
						zoom={13}
						onBoundsChange={onBoundsChange}
						highlightIds={highlightIds}
						fitTo={fitTo}
						overlayClassName="max-md:hidden"
						className="h-full w-full"
					/>
					{view === "map" && homes.length > 0 && (
						<ul ref={carouselRef} aria-label="Homes on the map" className="absolute inset-x-0 bottom-7 z-[5] m-0 flex list-none snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-1 [scrollbar-width:none] md:hidden">
							{homes.map((h, i) => (
								<li key={h.id} data-id={h.id} className="w-[min(300px,80vw)] shrink-0 snap-center">
									<button
										type="button"
										onClick={() => {
											setSelected(h.id);
											setDetailId(h.id);
										}}
										aria-label={`Open ${h.title}`}
										className={`flex h-[96px] w-full cursor-pointer overflow-hidden rounded-2xl border-2 bg-sk-card p-0 text-left text-sk-text shadow-[0_6px_20px_rgba(0,0,0,.2)] ${h.id === selected ? "border-sk-accent" : "border-transparent"}`}
									>
										<span className="h-full w-[92px] shrink-0" style={{ background: photoBackground(h.photo, i) }} />
										<span className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-3">
											<span className="truncate text-[14.5px] font-semibold">{h.title}</span>
											<span className="text-[13px]">
												<b>{pounds(h.each)}</b> pcm{h.shared ? " each" : ""}
											</span>
											<span className="truncate text-[12.5px] text-sk-text2">
												{[h.beds ? `${h.beds} bed` : null, h.bills ? "bills incl." : null, h.match != null ? `${h.match}% match` : h.area].filter(Boolean).join(" · ")}
											</span>
										</span>
									</button>
								</li>
							))}
						</ul>
					)}
				</section>

				<button
					type="button"
					onClick={() => setView((v) => (v === "map" ? "list" : "map"))}
					className={`absolute left-1/2 z-20 flex h-11 -translate-x-1/2 cursor-pointer items-center gap-2 rounded-full border-none bg-sk-text px-5 text-[14px] font-semibold text-sk-bg shadow-[0_4px_14px_rgba(0,0,0,.3)] md:hidden ${view === "map" && homes.length > 0 ? "bottom-[140px]" : "bottom-4"}`}
				>
					<i className={`pi ${view === "map" ? "pi-list" : "pi-map"}`} aria-hidden="true" />
					{view === "map" ? `List${homes.length ? ` · ${homes.length}` : ""}` : "Map"}
				</button>
			</div>

			{detailId && (
				<ListingDetailModal
					id={detailId}
					saved={liked.has(detailId)}
					onToggleSave={() => toggleSave(detailId)}
					onApply={() => {
						setApplyId(detailId);
						setDetailId(null);
					}}
					onClose={() => setDetailId(null)}
				/>
			)}
			{applyId && <ApplyModal id={applyId} onClose={() => setApplyId(null)} />}
		</div>
	);
}
