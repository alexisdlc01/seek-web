import { Routes, Route, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import Home from "./pages/Home";
import { APP_HOME } from "./lib/appHome.js";
import About from "./pages/About";
import Landlords from "./pages/Landlords";
import Privacy from "./pages/Privacy";
import Terms from "./pages/Terms";
import SignUpLandlord from "./pages/SignupLandlord";
import SignInLandlord from "./pages/SigninLandlord";
import SignInStudent from "./pages/SigninStudent";
import SignUpStudent from "./pages/SignupStudent";
import AddListing from "./pages/AddListing.jsx";
import ContactPage from "./pages/Contact";
import ResetPassword from "./pages/ResetPassword";
import Listings from "./pages/Listings";
import Applicants from "./pages/Applicants";
import Chat from "./pages/Chat";
import Application from "./pages/Application";
import ActivationSent from "./pages/ActivationSent";
import VerifyingEmail from "./pages/VerifyingEmail.jsx";
import ConfirmEmailChange from "./pages/ConfirmEmailChange.jsx";
import Navbar from "./components/Navbar.jsx";
import Footer from "./components/Footer.jsx";
import { Button } from "primereact/button";
import Dashboard from "./pages/Dashboard.jsx";
import { AnimatePresence, motion } from "framer-motion";
import Download from "./pages/Download.jsx";
import ProtectedRoute from "./pages/ProtectedRoute.jsx";
import { useContext, useEffect, useRef, useState } from "react";
import UserContext from "./context/UserContext.jsx";
import { api } from "./lib/landlord.js";
import { ProgressSpinner } from "primereact/progressspinner";
import EditProfile from "./pages/EditProfile.jsx";
import SigninSuperuser from "./pages/SigninSuperuser.jsx";
import SuperUserDashboard from "./pages/SuperUserDashboard.jsx";
import ViewListing from "./components/ViewListing.jsx";
import ResetPasswordPassword from "./pages/ConfirmResetPassword.jsx";
import ApplicationRequirements from "./components/addPropertySteps/ApplicationRequirementsStep.jsx";
import ScrollToTop from "./components/ScrollToTop.jsx";
import LandlordLayout from "./layouts/LandlordLayout.jsx";
import StudentLayout from "./layouts/StudentLayout.jsx";
import RoleLayout from "./layouts/RoleLayout.jsx";
import Rent from "./pages/Rent.jsx";
import Contracts from "./pages/Contracts.jsx";
import Repairs from "./pages/Repairs.jsx";
import Inbox from "./pages/Inbox.jsx";
import Connectors from "./pages/Connectors.jsx";
import Contractors from "./pages/Contractors.jsx";
import StudentFind from "./pages/StudentFind.jsx";
import StudentJoin from "./pages/StudentJoin.jsx";
import StudentHome from "./pages/StudentHome.jsx";
import StudentInbox from "./pages/StudentInbox.jsx";
import StudentProfile from "./pages/StudentProfile.jsx";
import StudentConnectors from "./pages/StudentConnectors.jsx";
import StudentRentPlan from "./pages/StudentRentPlan.jsx";
import StudentDeposit from "./pages/StudentDeposit.jsx";
import StudentBills from "./pages/StudentBills.jsx";
import StudentReceipts from "./pages/StudentReceipts.jsx";
import StudentLookingFor from "./pages/StudentLookingFor.jsx";
import Tenancies from "./pages/Tenancies.jsx";

const NotFound = () => {
	const navigate = useNavigate();
	const { loading } = useContext(UserContext);

	useEffect(() => {
		document.title = "Page not found | Seek";
		const meta = document.createElement("meta");
		meta.name = "robots";
		meta.content = "noindex";
		document.head.appendChild(meta);
		return () => meta.remove();
	}, []);

	if (loading) {
		// full-page spinner before any route renders
		return (
			<div className="flex items-center justify-center h-screen">
				<ProgressSpinner
					style={{ width: "50px", height: "50px" }}
					strokeWidth="8"
					fill="var(--surface-ground)"
					animationDuration=".5s"
				/>
			</div>
		);
	}

	return (
		<div className="flex flex-col items-center justify-center h-screen text-center">
			<h1 className="text-4xl font-bold mb-4">404 - Page Not Found</h1>
			<p className="text-lg mb-4">
				Oops! The page you're looking for doesn't exist.
			</p>
			<Button
				label="Go home"
				className="bg-[var(--primary-color-text)] font-bold px-4 py-2"
				onClick={() => navigate("/")}
			/>
		</div>
	);
};

// Signed-in users skip the marketing page and land in their own app.
function LandingOrApp() {
	const { user, logout } = useContext(UserContext);
	const { state } = useLocation();
	const navigate = useNavigate();
	// Landlord Google sign-in leaves a timestamp (see SigninLandlord); read once per mount, a stale one (abandoned flow) is ignored.
	const [fromLandlordGoogle] = useState(() => {
		try {
			return Date.now() - Number(sessionStorage.getItem("seek.landlordGoogle")) < 10 * 60 * 1000;
		} catch {
			return false;
		}
	});
	const refuse = user?.role === "STUDENT" && fromLandlordGoogle;
	const refused = useRef(false);
	// Landlord Google sign-in stashes its returnTo here (see SigninLandlord); removed in an effect so StrictMode's double render keeps it.
	let back = null;
	try {
		back = sessionStorage.getItem("seek.landlordReturnTo");
	} catch {
		/* storage unavailable */
	}
	useEffect(() => {
		if (!user) return;
		try {
			sessionStorage.removeItem("seek.landlordReturnTo");
			sessionStorage.removeItem("seek.landlordGoogle");
		} catch {
			/* storage unavailable */
		}
		// The backend keeps an existing account's role: a student cannot enter through the landlord sign-in.
		if (!refuse || refused.current) return;
		refused.current = true;
		logout().then(() => navigate("/signin/landlord", { replace: true, state: { studentAccount: true } }));
	}, [user, refuse, logout, navigate]);
	if (refuse) return null;
	const safe = back && /^\/(?![/\\])/.test(back) && !back.startsWith("/student");
	const to = user && !state?.landing && (user.role === "LANDLORD_AGENCY" && safe ? back : APP_HOME[user.role]);
	return to ? <Navigate to={to} replace /> : <Home />;
}

function PublicSite() {
	const location = useLocation();

	return (
		<>
			<Navbar />
			<div className="pt-[60px]">
				<AnimatePresence mode="wait">
					<motion.div
						key={location.pathname}
						initial={{ opacity: 0, y: 10 }}
						animate={{ opacity: 1, y: 0 }}
						exit={{ opacity: 0, y: 5 }}
						transition={{ duration: 0.2 }}
					>
						<ScrollToTop />
						<Routes location={location}>
							<Route path="/" element={<LandingOrApp />} />
							<Route path="/download" element={<Download />} />
							<Route path="/terms" element={<Terms />} />
							<Route path="/privacy" element={<Privacy />} />
							<Route path="/contact" element={<ContactPage />} />
							<Route path="/about" element={<About />} />
							<Route path="/landlords" element={<Landlords />} />
							<Route
								path="/signup/landlord"
								element={<SignUpLandlord />}
							/>
							<Route
								path="/signup/student"
								element={<SignUpStudent />}
							/>
							<Route
								path="/signin/landlord"
								element={<SignInLandlord />}
							/>
							<Route
								path="/signin/student"
								element={<SignInStudent />}
							/>
							<Route
								path="/resetpassword"
								element={<ResetPassword />}
							/>
							<Route
								path="/confirmResetPassword"
								element={<ResetPasswordPassword />}
							/>
							<Route
								path="/activationSent"
								element={<ActivationSent />}
							/>
							<Route
								path="/verify-email"
								element={<VerifyingEmail />}
							/>
							<Route
								path="/confirmEmailChange"
								element={<ConfirmEmailChange />}
							/>
							<Route
								path="/superuser"
								element={
									<ProtectedRoute
										allowedRoles={["SUPERUSER"]}
									>
										<SuperUserDashboard />
									</ProtectedRoute>
								}
							/>
							<Route
								path="/superuser/login"
								element={<SigninSuperuser />}
							/>
							<Route
								path="/application-requirements"
								element={<ApplicationRequirements />}
							/>
							<Route path="*" element={<NotFound />} />
						</Routes>
					</motion.div>
				</AnimatePresence>
			</div>
			<Footer />
		</>
	);
}

const LANDLORD = ["LANDLORD_AGENCY"];

// Shared mobile links (seekapp.uk/link/chat/:id/join?invite=…) land on the student join page.
function JoinLinkRedirect() {
	const { id } = useParams();
	const { search } = useLocation();
	return <Navigate to={`/student/join/${id}${search}`} replace />;
}

// Shared listing links (seekapp.uk/link/location/:id/details) open the listing on the find page.
function ListingLinkRedirect() {
	const { id } = useParams();
	const { user, loading } = useContext(UserContext);
	const isLandlord = user?.role === "LANDLORD_AGENCY";
	// /student/find is student-only and ViewListing reads /listings/mine: a landlord only sees a listing they own.
	const [owned, setOwned] = useState(null);
	useEffect(() => {
		if (!isLandlord) return;
		api.get(`/listings/mine/${encodeURIComponent(id)}`).then(() => setOwned(true), () => setOwned(false));
	}, [isLandlord, id]);
	if (loading || (isLandlord && owned === null)) return null;
	if (isLandlord) return <Navigate to={owned ? `/view-listing/${encodeURIComponent(id)}` : "/listings"} replace />;
	return <Navigate to={`/student/find?home=${encodeURIComponent(id)}`} replace />;
}

// Password-reset links from the mobile app (…/link/reset-password?token=…&userId=…) open the web reset page.
function ResetLinkRedirect() {
	const [params] = useSearchParams();
	const q = new URLSearchParams({ id: params.get("userId") ?? "", token: params.get("token") ?? "" });
	return <Navigate to={`/confirmResetPassword?${q}`} replace />;
}

function App() {
	return (
		<Routes>
			{/* Landlord app: sidebar layout */}
			<Route
				element={
					<ProtectedRoute allowedRoles={LANDLORD}>
						<LandlordLayout />
					</ProtectedRoute>
				}
			>
				<Route path="/dashboard" element={<Dashboard />} />
				<Route path="/applicants/:listingId?" element={<Applicants />} />
				<Route path="/application" element={<Application />} />
				<Route path="/listings" element={<Listings />} />
				<Route path="/add-listing/:id" element={<AddListing />} />
				<Route path="/view-listing/:id" element={<ViewListing />} />
				<Route path="/rent" element={<Rent />} />
				<Route path="/tenancies" element={<Tenancies />} />
				<Route path="/contracts" element={<Contracts />} />
				<Route path="/repairs" element={<Repairs />} />
				<Route path="/inbox" element={<Inbox />} />
				<Route path="/connectors" element={<Connectors />} />
				<Route path="/contractors" element={<Contractors />} />
				<Route path="/chat" element={<Chat />} />
			</Route>

			{/* Student app: sidebar layout */}
			<Route
				path="/student"
				element={
					<ProtectedRoute allowedRoles={["STUDENT"]}>
						<StudentLayout />
					</ProtectedRoute>
				}
			>
				<Route index element={<Navigate to="find" replace />} />
				<Route path="find" element={<StudentFind />} />
				<Route path="home" element={<StudentHome />} />
				<Route path="home/rent" element={<StudentRentPlan />} />
				<Route path="home/deposit" element={<StudentDeposit />} />
				<Route path="home/bills" element={<StudentBills />} />
				<Route path="home/receipts" element={<StudentReceipts />} />
				<Route path="inbox" element={<StudentInbox />} />
				<Route path="profile" element={<StudentProfile />} />
				<Route path="connectors" element={<StudentConnectors />} />
				<Route path="join/:id" element={<StudentJoin />} />
				<Route path="looking-for" element={<StudentLookingFor />} />
			</Route>

			{/* Shared by both roles */}
			<Route
				element={
					<ProtectedRoute allowedRoles={["STUDENT", "LANDLORD_AGENCY"]}>
						<RoleLayout />
					</ProtectedRoute>
				}
			>
				<Route path="/edit-profile" element={<EditProfile />} />
			</Route>

			{/* Public site, sign-in and everything else */}
			<Route path="/link/chat/:id/join" element={<JoinLinkRedirect />} />
			<Route path="/link/reset-password" element={<ResetLinkRedirect />} />
			<Route path="/link/location/:id/details" element={<ListingLinkRedirect />} />
			<Route path="*" element={<PublicSite />} />
		</Routes>
	);
}

export default App;
