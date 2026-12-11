import React, { useContext, useRef, useState } from "react";
import { InputText } from "primereact/inputtext";
import { Password } from "primereact/password";
import { FloatLabel } from "primereact/floatlabel";
import { Button } from "primereact/button";
import { Divider } from "primereact/divider";
import { Toast } from "primereact/toast";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import axios from "axios";
import { motion } from "framer-motion";
import UserContext from "../context/UserContext.jsx";
import BackgroundBubbles from "../components/BackgroundBubbles.jsx";
import ResendVerification from "../components/ResendVerification.jsx";

import { API_BASE } from "../lib/landlord.js";

export default function SignInLandlord() {
	const navigate = useNavigate();
	const { state, search } = useLocation();
	const [params] = useSearchParams();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const { login, logout } = useContext(UserContext);
	const toast = useRef(null);

	const showError = detail => {
		toast.current?.show({
			severity: "error",
			summary: "Sign-In Failed",
			detail: "Your email or password didn’t match our records. Please try again.",
			life: 4000,
			style: {
				background: "#1E1E2F",
				color: "#fff",
				borderLeft: "5px solid #EF4444", // red accent
				borderRadius: "8px",
				boxShadow: "0 4px 15px rgba(0,0,0,0.3)"
			},
			content: (
				<div className="flex items-center space-x-3">
					<i className="pi pi-times-circle text-red-400 text-xl"></i>
					<div>
						<p className="font-semibold">Sign-In Failed</p>
						<p className="text-sm text-[var(--text-color-secondary)]">
							{detail}
						</p>
					</div>
				</div>
			)
		});
	};

	const validatePassword = () => {
		const strongPasswordRegex =
			/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[\W_]).{8,}$/;
		if (!strongPasswordRegex.test(password)) {
			showError(
				"Password must be at least 8 characters, with uppercase, lowercase, number, and symbol."
			);
			return false;
		}
		return true;
	};

	const validateEmail = () => {
		const regex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
		if (!email.trim()) {
			showError("An Email account is required to sign into Seek.");
			return false;
		}
		if (!regex.test(email)) {
			showError("Please enter a valid email address. The format should be example@domain.com");
			return false;
		}
		return true;
	};

	const handleSubmit = async e => {
		e.preventDefault();
		if (!validateEmail()) return;
		if (!validatePassword()) return;
		const res = await login(email, password);
		// login() returns undefined on success, the error message otherwise
		if (res) return showError(String(res));
		// login() does not return the user: read the role to route students correctly
		const me = await axios
			.get(`${API_BASE}/auth/currentUser`, { withCredentials: true })
			.catch(() => null);
		// A student account cannot sign in as a landlord: end the session and say so.
		if (me?.data?.role === "STUDENT") {
			await logout();
			return navigate(`/signin/landlord${search}`, { replace: true, state: { studentAccount: true } });
		}
		const back = params.get("returnTo");
		const sameOrigin = back && /^\/(?![/\\])/.test(back) && !back.startsWith("/student");
		navigate(sameOrigin && me?.data?.role === "LANDLORD_AGENCY" ? back : "/dashboard");
	};

	return (
		<form
			onSubmit={handleSubmit}
			className="relative overflow-hidden min-h-screen bg-[var(--surface-a)] flex items-center justify-center px-4"
		>
			{/* same frozen bubbles */}
			<BackgroundBubbles count={20} color="#8B5CF6" />

			<Toast ref={toast} position="bottom-right" />

			<motion.div
				initial={{ opacity: 0, y: 30 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ duration: 0.5 }}
				className="relative z-10 w-full bg-white max-w-md rounded-xl shadow-md p-8 space-y-6 border border-[var(--surface-border)] auth-form-card"
			>
				<h1 className="text-center text-2xl font-bold text-[var(--primary-color)]">
					Welcome Back, Landlord
				</h1>
				{state?.studentAccount && (
					<p role="alert" className="text-center text-sm text-red-600">
						This email belongs to a student account. Use a different email for a landlord account.
					</p>
				)}
				{params.get("error") === "google" && (
					<p role="alert" className="text-center text-sm text-red-600">
						Google sign-in didn&rsquo;t finish. Try again.
					</p>
				)}
				{params.get("error") === "suspended" && (
					<p role="alert" className="text-center text-sm text-red-600">
						This account is suspended. Contact support.
					</p>
				)}

				<FloatLabel className="mt-5">
					<InputText
						id="email"
						value={email}
						onChange={e => setEmail(e.target.value)}
						className="w-full p-3 text-lg"
					/>
					<label htmlFor="email" className="ml-2">
						Email
					</label>
				</FloatLabel>

				<FloatLabel>
					<Password
						inputId="confirm"
						value={password}
						onChange={e => setPassword(e.target.value)}
						feedback={false}
						className="w-full"
						inputClassName="w-full border border-[var(--surface-border)] rounded-md px-3 py-2"
						toggleMask
					/>
					<label htmlFor="confirm">Password</label>
				</FloatLabel>


				<motion.div whileHover={{ scale: 1.02 }}>
					<Button
						type="submit"
						label="Sign in"
						className="w-full font-semibold"
						style={{
							backgroundColor: "var(--primary-color)",
							color: "var(--primary-color-text)",
							border: "none"
						}}
					/>
				</motion.div>
				<ResendVerification />

				<Divider
					layout="horizontal"
				>
					<span className="text-sm text-[var(--text-color-secondary)]">or sign in with</span>
				</Divider>

				<div className="flex flex-col gap-2">
					<motion.div whileHover={{ scale: 1.02 }}>
						<Button
							label="Sign in with Google"
							icon="pi pi-google"
							className="w-full border border-gray-300 text-gray-800 bg-white"
							style={{
								backgroundColor: "var(--surface-0)",
								color: "#1f2937",
								border: "1px solid var(--surface-border)"
							}}
							type="button"
							onClick={() => {
								// A new Google account opened here is a landlord one; an existing account keeps its role.
								const back = params.get("returnTo");
								try {
									// Read by LandingOrApp (App.jsx) to refuse a student account coming back from Google.
									sessionStorage.setItem("seek.landlordGoogle", String(Date.now()));
									if (back && /^\/(?![/\\])/.test(back) && !back.startsWith("/student")) sessionStorage.setItem("seek.landlordReturnTo", back);
								} catch {
									/* storage unavailable: fall back to /dashboard */
								}
								window.location.href = `${API_BASE}/auth/google?role=LANDLORD_AGENCY`;
							}}
						/>
					</motion.div>
					<motion.div whileHover={{ scale: 1.02 }}>
						<Button
							label="Sign in with Apple"
							icon="pi pi-apple"
							className="w-full border border-gray-300 text-gray-800 bg-white"
							style={{
								backgroundColor: "var(--surface-0)",
								color: "#1f2937",
								border: "1px solid var(--surface-border)"
							}}
							type="button"
						/>
					</motion.div>
				</div>

				<motion.p
					initial={{ opacity: 0, y: 10 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.4, delay: 0.2 }}
					className="text-sm text-center text-[var(--text-color-secondary)]"
				>
					Don't have an account?{" "}
					<Link
						to="/signup/landlord"
						className="text-[var(--primary-color)] font-semibold underline-offset-2 hover:underline"
					>
						Signup
					</Link>
				</motion.p>

				<motion.p
					initial={{ opacity: 0, y: 10 }}
					animate={{ opacity: 1, y: 0 }}
					transition={{ duration: 0.4, delay: 0.3 }}
					className="text-sm text-center text-[var(--text-color-secondary)]"
				>
					Forgot your password?{" "}
					<Link
						to="/resetpassword"
						className="text-[var(--primary-color)] font-semibold underline-offset-2 hover:underline"
					>
						Reset Password
					</Link>
				</motion.p>
			</motion.div>
		</form>
	);
}
