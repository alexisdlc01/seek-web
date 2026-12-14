import { useContext } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import UserContext from "../context/UserContext.jsx";
import AppShell from "./AppShell.jsx";
import { NavBadgeProvider, useNavBadges } from "./NavBadgeContext.jsx";
import { api } from "../lib/landlord.js";

const Inner = () => {
	const { badges } = useNavBadges();
	const { user } = useContext(UserContext);
	const { pathname } = useLocation();
	// A team member acts as the owner: /landlord/overview and /payments/* answer 403 for them.
	const member = !!user?.teamOf;
	// Applicants badge comes from the overview so it is right on every page,
	// not only after the Applicants page has been opened.
	const overview = useQuery({
		queryKey: ["landlord-overview"],
		queryFn: async () => (await api.get("/landlord/overview")).data,
		enabled: !!user && !member
	});
	const waiting = overview.data?.applicants?.total;
	const scopes = user?.teamOf?.scopes ?? [];
	// Mirrors backend @TeamAccess: a member sees a page only if one of its scopes is held.
	const needs = { "/applicants": ["APPLICATIONS", "VIEWINGS_INBOX"], "/tenancies": ["TENANCIES"], "/contracts": ["TENANCIES"], "/inbox": ["VIEWINGS_INBOX"], "/chat": ["VIEWINGS_INBOX", "APPLICATIONS"], "/repairs": ["REPAIRS"] };
	const ownerOnly = (item) => !member || (needs[item.to] ? needs[item.to].some((s) => scopes.includes(s)) : !["/dashboard", "/rent", "/connectors", "/contractors"].includes(item.to));
	const items = [
		{ to: "/dashboard", label: "Overview", tab: { icon: "pi-th-large", label: "Dashboard" } },
		{ to: "/applicants", label: "Applicants", badge: waiting ?? badges.applicants, match: ["/application"] },
		{ to: "/listings", label: "Properties", match: ["/add-listing", "/view-listing"], tab: { icon: "pi-building", label: "Listings" } },
		{ to: "/tenancies", label: "Tenancies" },
		{ to: "/rent", label: "Rent", tab: { icon: "pi-wallet", label: "Rent" } },
		{ to: "/contracts", label: "Contracts and deposits" },
		{ to: "/repairs", label: "Repairs" },
		{ to: "/contractors", label: "Contractors" },
		{ to: "/inbox", label: "Inbox", match: ["/chat"], tab: { icon: "pi-inbox", label: "Inbox" } },
		{ to: "/connectors", label: "Connectors" },
		{ to: "/edit-profile", label: "Account" }
	].filter(ownerOnly);
	if (member && pathname === "/dashboard") {
		const home = scopes.includes("APPLICATIONS") ? "/applicants" : scopes.includes("LISTINGS") ? "/listings" : scopes.includes("TENANCIES") ? "/tenancies" : scopes.includes("REPAIRS") && !scopes.includes("VIEWINGS_INBOX") ? "/repairs" : "/inbox";
		return <Navigate to={home} replace />;
	}
	return <AppShell role="landlord" label="Landlord" items={items} more />;
};

export default function LandlordLayout() {
	return (
		<NavBadgeProvider>
			<Inner />
		</NavBadgeProvider>
	);
}
