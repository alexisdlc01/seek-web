import React, { useEffect, useRef, useState } from "react";
import { Menubar } from "primereact/menubar";
import { Button } from "primereact/button";
import { useNavigate } from "react-router-dom";
import { useNavbarTheme } from "../context/NavBarThemeContext.jsx";

export default function NavbarMobile({ user, logout, logo }) {
	const navigate = useNavigate();
	const loggedIn = !!user;
	const { theme, setTheme } = useNavbarTheme();

	const [loginOpen, setLoginOpen] = useState(false);
	const loginWrapRef = useRef(null);

	const didInit = useRef(false);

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
			) {
				setLoginOpen(false);
			}
		};
		document.addEventListener("click", onDocClick);
		return () => document.removeEventListener("click", onDocClick);
	}, []);

	const backgroundTheme = theme === "dark" ? "#0F0F23" : "white";

	const items = loggedIn
		? [
				...(user.role === "LANDLORD_AGENCY"
					? [
							{ label: "Dashboard", command: () => navigate("/dashboard") },
							{ label: "Listings", command: () => navigate("/listings") },
							{ label: "Chat", command: () => navigate("/chat") }
						]
					: [
							{ label: "Home", command: () => navigate("/") },
							{ label: "About", command: () => navigate("/about") },
							{ label: "Help", command: () => navigate("/contact") }
						]),
				{ label: "Edit profile", command: () => navigate("/edit-profile") },
				{ label: "Log out", command: async () => await logout() }
			]
		: [
				{ label: "Home", command: () => navigate("/") },
				{ label: "About", command: () => navigate("/about") },
				{ label: "Help", command: () => navigate("/contact") }
			];

	return (
		<Menubar
			start={<div className="p-1 flex items-center w-32">
				{logo}
			</div>}
			end={
				!loggedIn ? (
					<div ref={loginWrapRef} className="relative">
						<Button
							label="Login"
							icon="pi pi-chevron-down"
							iconPos="right"
							text
							className={`font-semibold ${theme === "dark" ? "!text-white" : "!text-[#0F0F23]"}`}
							onClick={() => setLoginOpen(v => !v)}
						/>
						{loginOpen && (
							<div className="absolute right-0 top-[calc(100%+8px)] z-50 login-menu">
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
				) : null
			}
			model={items}
			style={{
				background: backgroundTheme,
				border: "none",
				boxShadow: "none"
			}}
			pt={{
				root: {
					className: `flex justify-between items-center !border-none !shadow-none py-3 transition-colors duration-500 ease-in-out ${theme === "dark" ? "bg-black text-white" : "bg-white text-black"}`
				},
				button: {
					className:
						"order-last ml-1 !h-11 !w-11 !border-none !shadow-none !bg-transparent !outline-none hover:!bg-transparent focus:!ring-0 focus:!shadow-none"
				}
			}}
		/>
	);
}
