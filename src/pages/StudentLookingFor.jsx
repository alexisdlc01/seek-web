import { useContext, useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import UserContext from "../context/UserContext.jsx";
import { Page, PageHeader, Card, btnPrimary, btnGhost } from "../components/sk.jsx";
import { SearchCriteriaForm, criteriaOf, saveCriteria, markAsked, LOOKING_FOR } from "../components/SearchCriteria.jsx";
import { APP_HOME } from "../lib/appHome.js";
import { errMessage } from "../lib/landlord.js";

// Onboarding step: what the student looks for decides their "new home" alerts.
export default function StudentLookingFor() {
	const { user, setUser } = useContext(UserContext);
	const [params] = useSearchParams();
	const navigate = useNavigate();
	const raw = params.get("next") ?? "";
	// Same-site paths only (no "//host" or "/\host"), and never this page again.
	const next = /^\/(?![/\\])/.test(raw) && !raw.startsWith(LOOKING_FOR) ? raw : APP_HOME.STUDENT;
	const [value, setValue] = useState(() => criteriaOf(user));
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState("");

	useEffect(() => markAsked(user), [user]);

	const finish = async body => {
		setBusy(true);
		setError("");
		try {
			await saveCriteria(body, setUser);
			navigate(next, { replace: true });
		} catch (e) {
			setError(errMessage(e));
			setBusy(false);
		}
	};

	return (
		<Page className="mx-auto w-full max-w-xl">
			<PageHeader eyebrow="Your alerts" title="What are you looking for?" />
			<p className="m-0 text-sm leading-relaxed text-sk-text2">
				We'll only alert you about new homes that match. You can change this any time in Account, under "What I'm looking for".
			</p>
			<Card>
				<SearchCriteriaForm value={value} onChange={setValue} />
			</Card>
			{error && (
				<p role="alert" className="m-0 text-[13px] text-sk-warn">
					{error}{" "}
					<Link to={next} replace className="font-semibold text-sk-link underline">Continue without saving</Link>
				</p>
			)}
			<div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
				<button type="button" className={`${btnGhost} disabled:opacity-50`} disabled={busy} onClick={() => finish({})}>
					Skip
				</button>
				<button type="button" className={`${btnPrimary} disabled:opacity-50`} disabled={busy} onClick={() => finish(value)}>
					{busy ? "Saving…" : "Save"}
				</button>
			</div>
		</Page>
	);
}
