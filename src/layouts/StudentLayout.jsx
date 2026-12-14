import { useContext } from "react";
import { Navigate, useLocation } from "react-router-dom";
import AppShell from "./AppShell.jsx";
import UserContext from "../context/UserContext.jsx";
import { LOOKING_FOR, needsCriteria, wasAsked } from "../components/SearchCriteria.jsx";

const ITEMS = [
	// Two spaces: Search (find homes, applications) and My home (lease, rent, deposit, bills, photos).
	// Inbox and Profile stay visible in both, under "Shared".
	{ to: "/student/find", label: "Search", section: "Search", tab: { icon: "pi-search", label: "Find" } },
	{ to: "/student/home", label: "My home", section: "My home", tab: { icon: "pi-home", label: "Home" } },
	{ to: "/student/inbox", label: "Inbox", section: "Shared", tab: { icon: "pi-inbox", label: "Inbox" } },
	{ to: "/student/profile", label: "Profile", section: "Shared", tab: { icon: "pi-user", label: "Profile" } },
	{ to: "/student/connectors", label: "Connected email", section: "Shared" },
	// Notifications and "What I'm looking for" live here.
	{ to: "/edit-profile", label: "Settings", section: "Shared" }
];

export default function StudentLayout() {
	const { user } = useContext(UserContext);
	const loc = useLocation();
	// Students who never answered (or skipped) are asked once; the page marks them asked on mount.
	if (needsCriteria(user) && !wasAsked(user) && loc.pathname !== LOOKING_FOR) {
		return <Navigate to={`${LOOKING_FOR}?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />;
	}
	return <AppShell role="student" label="Student" items={ITEMS} />;
}
