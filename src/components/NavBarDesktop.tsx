import React, { useRef, useEffect, useState } from "react";
import { Menubar } from "primereact/menubar";
import { Button } from "primereact/button";
import { useNavigate } from "react-router-dom";
import { useNavbarTheme } from "../context/NavBarThemeContext.jsx";
import { Avatar } from "primereact/avatar";

type NavbarDesktopProps = {
	user?: any
}

export default function NavbarDesktop({ user, logout, logo }) {
	const navigate = useNavigate();
	const loggedIn = !!user;
	const { theme, setTheme } = useNavbarTheme();
	const didInit = useRef(false);
	const [loginOpen, setLoginOpen] = useState(false);
	const [userMenuOpen, setUserMenuOpen] = useState(false);
	const userWrapRef = useRef(null);

	const loginWrapRef = useRef(null);

	useEffect(() => {
		if (!didInit.current) {
			didInit.current = true;
			setTheme("dark");
		}
	}, [setTheme]);

	useEffect(() => {
		const onDocClick = e => {
			if (
				loginWrapRef.current &&
				!loginWrapRef.current.contains(e.target)
			)
				setLoginOpen(false);
			if (userWrapRef.current && !userWrapRef.current.contains(e.target))
				setUserMenuOpen(false);
		};
		document.addEventListener("click", onDocClick);
		return () => document.removeEventListener("click", onDocClick);
	}, []);

	useEffect(() => {
		const onDocClick = e => {
			if (
				loginWrapRef.current &&
				!loginWrapRef.current.contains(e.target)
			) {
				setLoginOpen(false);
			}
		};
		document.addEventListener("click", onDocClick);
		return () => document.removeEventListener("click", onDocClick);
	}, []);

	const backgroundTheme = theme === "dark" ? "#0F0F23" : "white";
	const oppositeBackgroundTheme = theme !== "dark" ? "#0F0F23" : "white";
	const iconColorClass = theme === "dark" ? "!text-white" : "!text-[#0F0F23]";

	const baseStyle =
		"navbar-buttons text-base font-semibold text-blue-900 relative hover:bg-transparent focus:ring-0 focus:outline-none active:bg-transparent after:content-[''] after:absolute after:bottom-0 after:left-1/2 after:-translate-x-1/2 after:h-0.5 after:w-0 after:bg-blue-900 after:transition-all after:duration-300 hover:after:w-full";

	const start = <div className="ml-4">{logo}</div>;

	const end = (
		<div className="flex items-center gap-5 mr-6">
			{loggedIn ? (
				<>
					{/* Role-based main buttons */}
					{user.role === "LANDLORD_AGENCY" ? (
						<>
							<Button
								//@ts-ignore
								label="Dashboard"
						style={{ color: oppositeBackgroundTheme }}
								text
								className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
								onClick={() => navigate("/dashboard")}
							/>
							<Button
								//@ts-ignore
								label="Listings"
						style={{ color: oppositeBackgroundTheme }}
								text
								className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
								onClick={() => navigate("/listings")}
							/>
							<Button
								//@ts-ignore
								label="Chat"
						style={{ color: oppositeBackgroundTheme }}
								text
								className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
								onClick={() => navigate("/chat")}
							/>
						</>
					) : (
						<>
							<Button
								//@ts-ignore
								label="Home"
						style={{ color: oppositeBackgroundTheme }}
								text
								className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
								onClick={() => navigate("/")}
							/>
							<Button
								//@ts-ignore
								label="About"
						style={{ color: oppositeBackgroundTheme }}
								text
								className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
								onClick={() => navigate("/about")}
							/>
							<Button
								//@ts-ignore
								label="Help"
						style={{ color: oppositeBackgroundTheme }}
								text
								className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
								onClick={() => navigate("/contact")}
							/>
						</>
					)}

					{/* Account dropdown (always shown when logged in) */}
					<div ref={userWrapRef} className="relative">
						<div
							className={`flex items-center gap-2 rounded-lg px-3 py-1.5 cursor-pointer transition border border-sk-border bg-sk-card2`}
							onClick={() => setUserMenuOpen(v => !v)}
						>
							{user.profilePicUrl ? (
								<Avatar
									image={user.profilePicUrl}
									className="bg-[#3182ce] text-white font-bold"
									shape="circle"
								/>
							) : (
								<>
									{user && (
										<Avatar
											label={user.name
												?.split(/\s+/)
												.filter(Boolean)
												.map(n => n[0])
												.filter((_, i, a) => i === 0 || i === a.length - 1)
												.join("")
												.toUpperCase()}
											className="bg-[#3182ce] text-white font-bold"
											shape="circle"
											style={{
												backgroundColor: "#3182ce"
											}}
										/>
									)}
								</>
							)}
							<span className="text-white font-medium">{user.name}</span>
							<i className="pi pi-chevron-down text-white text-sm" />
						</div>

						{userMenuOpen && (
							<div className="absolute right-0 top-[calc(100%+8px)] z-50 min-w-48 rounded-xl shadow-lg border border-sk-border bg-sk-card p-1 overflow-hidden">
								<button
									onClick={() => navigate("/edit-profile")}
									className="min-h-11 cursor-pointer w-full border-none bg-transparent text-left px-3 py-2 text-sk-text font-semibold hover:bg-sk-card2 rounded-lg"
								>
									<i className="pi pi-user-edit px-0.5"></i> Edit profile
								</button>
								<button
									onClick={async () => {
										setUserMenuOpen(false);
										await logout();
									}}
									className="min-h-11 cursor-pointer w-full border-none bg-transparent text-left px-3 py-2 text-sk-text font-semibold hover:bg-sk-card2 rounded-lg"
								>
									<i className="pi pi-sign-out px-0.5"></i> Log out
								</button>
							</div>
						)}
					</div>
				</>
			) : (
				// not logged in (keep your login dropdown as before)
				<>
					<Button
						label="Home"
						style={{ color: oppositeBackgroundTheme }}
						text
						className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
						onClick={() => navigate("/")}
					/>
					<Button
						label="About"
						style={{ color: oppositeBackgroundTheme }}
						text
						className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
						onClick={() => navigate("/about")}
					/>
					<Button
						label="Help"
						style={{ color: oppositeBackgroundTheme }}
						text
						className={`${baseStyle} ${theme === "dark" ? "after:bg-white" : ""}`}
						onClick={() => navigate("/contact")}
					/>

					{/* Existing login dropdown */}
					<div ref={loginWrapRef} className="relative">
						<Button
							label="Login"
						style={{ color: oppositeBackgroundTheme }}
							icon="pi pi-chevron-down"
							iconPos="right"
							text
							className={`${baseStyle} ${theme === "dark" ? "text-white after:bg-white" : "text-black"}`}
							onClick={() => setLoginOpen(v => !v)}
							pt={{ icon: { className: iconColorClass } }}
						/>
						{loginOpen && (
							<div
								className="absolute right-0 top-[calc(100%+8px)] z-50 login-menu"
							>
								<button
									type="button"
									className="block min-h-11 w-full cursor-pointer rounded-lg border-none bg-transparent px-4 py-2.5 text-left font-semibold text-sk-text hover:bg-sk-card"
									onClick={() => {
										setLoginOpen(false);
										navigate("/signin/student");
									}}
								>
									As Student
								</button>
								<button
									type="button"
									className="block min-h-11 w-full cursor-pointer rounded-lg border-none bg-transparent px-4 py-2.5 text-left font-semibold text-sk-text hover:bg-sk-card"
									onClick={() => {
										setLoginOpen(false);
										navigate("/signin/landlord");
									}}
								>
									As Landlord
								</button>
							</div>
						)}
					</div>
				</>
			)}
		</div>
	);

	return (
		<div className="sticky top-0 z-50">
			<Menubar
				start={start}
				end={end}
				pt={{
					root: {
						className:
							"flex justify-between items-center !border-none !shadow-none py-4"
					},
					menu: { className: "hidden" },
					button: { className: "hidden" }
				}}
				style={{ background: backgroundTheme }}
				className={`transition-colors duration-500 ease-in-out ${theme === "dark"
					? "bg-black text-white"
					: "bg-white text-black"
					}`}
			/>
		</div>
	);
}
