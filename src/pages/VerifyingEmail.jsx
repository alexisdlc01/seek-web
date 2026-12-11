import { ProgressSpinner } from "primereact/progressspinner";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useContext, useEffect, useState } from "react";
import axios from "axios";
import UserContext from "../context/UserContext.jsx";
import { LOOKING_FOR, needsCriteria } from "../components/SearchCriteria.jsx";

import { API_BASE } from "../lib/landlord.js";

export default function VerifyingEmail() {
	const [searchParams] = useSearchParams();
	const navigate = useNavigate();
	const { setUser } = useContext(UserContext);
	const [failed, setFailed] = useState(false);
	// 409: link opened outside the signup browser; the backend emailed a set-password link instead.
	const [notice, setNotice] = useState("");

	useEffect(() => {
		(async () => {
			const token = searchParams.get("token");
			const userId = searchParams.get("userId");
			if (!token) {
				setFailed(true);
				return;
			}
			{
				try {
					const res = await axios.post(
						`${API_BASE}/auth/verify-email`,
						{ token, userId },
						{
							withCredentials: true
						}
					);
					if (res.status !== 400) {
						let me = null;
						try {
							const res = await axios.get(
								`${API_BASE}/auth/currentUser`,
								{ withCredentials: true }
							);
							me = res.data;
							setUser(me);
						} catch (err) {
							console.log(
								"error getting current user after verifying email",
								err
							);
						}
						let back = null;
						try {
							back = localStorage.getItem("seek:returnTo");
							localStorage.removeItem("seek:returnTo");
						} catch { /* storage unavailable */ }
						const dest = back && /^\/student\/[^/]/.test(back) ? back : "/";
						navigate(needsCriteria(me) ? `${LOOKING_FOR}?next=${encodeURIComponent(dest)}` : dest);
					}
				} catch (err) {
					console.log(
						"email verification with the backend failed",
						err
					);
					if (err.response?.status === 409) setNotice(err.response.data?.message || "");
					setFailed(true);
				}
			}
		})();
	}, []);

	return (
		<div className="min-h-screen flex items-center justify-center bg-sk-bg text-sk-text">
			{failed ? (
				<div className="text-center space-y-3 px-4">
					<h1 className="text-2xl font-bold">{notice ? "Check your inbox" : "We could not verify your email"}</h1>
					<p className="text-sk-text2">{notice || "This link is invalid, expired or already used."}</p>
					<p>
						<Link to="/signin/student" className="underline text-sk-link">Sign in as a student</Link>
						{" · "}
						<Link to="/signin/landlord" className="underline text-sk-link">Sign in as a landlord</Link>
					</p>
				</div>
			) : (
				<ProgressSpinner />
			)}
		</div>
	);
}
