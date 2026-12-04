import { useCallback, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "./StudentBits.jsx";
import { btnGhost, btnPrimary, btnSmPrimary, field } from "./sk.jsx";
import { api, errMessage } from "../lib/landlord.js";

const MAX_BYTES = 10 * 1024 * 1024;

/** Create draft listings from a file or the landlord's website. */
export default function ImportListings({ onClose, onImported }) {
	const [mode, setMode] = useState("file");
	const [file, setFile] = useState(null);
	const [url, setUrl] = useState("");
	const [owns, setOwns] = useState(false);
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");
	const [result, setResult] = useState(null);

	// Stable close handler: Modal re-focuses itself whenever onClose changes. No closing mid-import.
	const busyRef = useRef(false);
	busyRef.current = busy;
	const close = useCallback(() => !busyRef.current && onClose(), [onClose]);

	const submit = async e => {
		e.preventDefault();
		if (busy) return;
		setError("");
		if (mode === "file") {
			if (!file) return setError("Choose a file first.");
			if (file.size > MAX_BYTES) return setError("That file is over 10 MB. Try a smaller one.");
		} else {
			if (!/^https:\/\/\S+\.\S+/i.test(url.trim())) return setError("Enter a website address starting with https://");
			if (!owns) return setError("Tick the box to confirm you can use this website's listings.");
		}
		setBusy(true);
		try {
			let res;
			if (mode === "file") {
				const body = new FormData();
				body.append("file", file);
				res = await api.post("/listings/import/file", body);
			} else {
				res = await api.post("/listings/import/website", { url: url.trim(), confirmOwnership: true });
			}
			setResult(res.data);
			onImported();
		} catch (err) {
			setError(errMessage(err, "We couldn't import your listings. Please try again."));
		} finally {
			setBusy(false);
		}
	};

	const tab = active =>
		`h-11 flex-1 cursor-pointer rounded-full px-3.5 text-[13px] ${
			active ? "border-none bg-sk-accent font-semibold text-sk-on-accent" : "border border-sk-border2 bg-transparent text-sk-text"
		}`;

	if (result) {
		const drafts = result.drafts ?? [];
		return (
			<Modal title="Import listings" onClose={close}>
				<p className="text-sm text-sk-text2" role="status">
					{drafts.length
						? `We created ${drafts.length} ${drafts.length === 1 ? "draft" : "drafts"}. Drafts are not visible to students until you publish them.`
						: "We didn't find any homes to import."}
				</p>
				{result.skipped > 0 && (
					<p className="text-[13px] text-sk-muted">
						{result.skipped} {result.skipped === 1 ? "home was" : "homes were"} skipped.
					</p>
				)}
				{result.message && <p className="text-[13px] text-sk-muted">{result.message}</p>}
				{drafts.length > 0 && (
					<ul className="m-0 flex list-none flex-col gap-2.5 p-0">
						{drafts.map(d => (
							<li key={d._id} className="flex flex-col gap-2 rounded-xl border border-sk-border bg-sk-card p-3.5 sm:flex-row sm:items-center sm:justify-between">
								<div className="flex min-w-0 flex-col gap-0.5">
									<span className="font-semibold">{d.propertyTitle || <i>No listing title</i>}</span>
									<span className="text-[13px] text-sk-muted">
										{d.missing?.length ? `Add: ${d.missing.join(", ")}` : "Ready to review"}
									</span>
								</div>
								<Link to={`/add-listing/${d._id}`} onClick={onClose} className={`${btnSmPrimary} shrink-0`}>
									Finish and publish
								</Link>
							</li>
						))}
					</ul>
				)}
				<button type="button" className={btnGhost} onClick={onClose}>Done</button>
			</Modal>
		);
	}

	return (
		<Modal title="Import listings" onClose={close}>
			<p className="text-sm text-sk-text2">
				We read your listings and save each home as a draft. Drafts are not visible to students until you publish them.
			</p>
			<form noValidate onSubmit={submit} className="flex flex-col gap-4" aria-busy={busy}>
				<div className="flex gap-2" role="group" aria-label="Import from">
					<button type="button" aria-pressed={mode === "file"} disabled={busy} className={tab(mode === "file")} onClick={() => { setMode("file"); setError(""); }}>
						From a file
					</button>
					<button type="button" aria-pressed={mode === "website"} disabled={busy} className={tab(mode === "website")} onClick={() => { setMode("website"); setError(""); }}>
						From your website
					</button>
				</div>

				{/* Both stay mounted so switching tabs keeps the chosen file. */}
				<div hidden={mode !== "file"} className="flex flex-col gap-1.5">
					<label htmlFor="import-file" className="text-sm font-semibold">File</label>
					<input
						id="import-file"
						type="file"
						accept=".pdf,.csv,.txt,application/pdf,text/csv,text/plain,image/*"
						disabled={busy}
						onChange={e => setFile(e.target.files?.[0] ?? null)}
						aria-describedby="import-file-hint"
						className="text-sm text-sk-text file:mr-3 file:h-10 file:cursor-pointer file:rounded-[10px] file:border file:border-solid file:border-sk-border2 file:bg-sk-card file:px-3.5 file:text-[13px] file:font-semibold file:text-sk-text"
					/>
					<span id="import-file-hint" className="text-[13px] text-sk-muted">
						PDF, CSV, text file or photo, up to 10 MB. For Word or Excel, save as PDF or CSV first.
					</span>
				</div>
				<div hidden={mode !== "website"} className="flex flex-col gap-4">
					<div className="flex flex-col gap-1.5">
						<label htmlFor="import-url" className="text-sm font-semibold">Website address</label>
						<input
							id="import-url"
							type="url"
							inputMode="url"
							autoComplete="url"
							placeholder="https://"
							value={url}
							disabled={busy}
							onChange={e => setUrl(e.target.value)}
							className={field}
						/>
					</div>
					<label className="flex cursor-pointer items-start gap-2.5 text-sm">
						<input
							type="checkbox"
							checked={owns}
							disabled={busy}
							onChange={e => setOwns(e.target.checked)}
							className="mt-0.5 h-[18px] w-[18px] shrink-0 accent-[var(--sk-accent)]"
						/>
						<span>I own this website, or I'm allowed to use its listings and photos.</span>
					</label>
			</div>

				{error && <p role="alert" className="m-0 text-[13px] text-sk-danger">{error}</p>}

				<button type="submit" disabled={busy} className={`${btnPrimary} gap-2 disabled:cursor-wait disabled:opacity-70`}>
					{busy && <i className="pi pi-spin pi-spinner text-sm" aria-hidden="true" />}
					{busy ? (mode === "file" ? "Reading your file…" : "Reading your website…") : "Import"}
				</button>
				{busy && <p role="status" className="m-0 text-center text-[13px] text-sk-muted">This can take up to a minute. Keep this window open.</p>}
			</form>
		</Modal>
	);
}
