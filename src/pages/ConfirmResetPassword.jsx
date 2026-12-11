import React, { useRef, useState } from "react";
import { Password } from "primereact/password";
import { FloatLabel } from "primereact/floatlabel";
import { Button } from "primereact/button";
import { Toast } from "primereact/toast";
import { motion } from "framer-motion";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import BackgroundBubbles from "../components/BackgroundBubbles.jsx";

import { API_BASE } from "../lib/landlord.js";

export default function ResetPasswordPassword() {
	const [searchParams] = useSearchParams();
	const userId = searchParams.get("id");
	const token = searchParams.get("token");

	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const toast = useRef(null);
	const [done, setDone] = useState(false);

	const showError = (summary, detail) => {
		toast.current?.show({
			severity: "error",
			summary,
			detail,
			life: 4000,
			style: {
				background: "#1E1E2F",
				color: "#fff",
				borderLeft: "5px solid #EF4444",
				borderRadius: "8px"
			}
		});
	};

	const validatePassword = () => {
		const strongPasswordRegex =
			/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[-#!$@£%^&*()_+|~=`{}[\]:";'<>?,./\\ ]).{8,}$/;
		if (!strongPasswordRegex.test(password)) {
			showError(
				"Weak Password",
				"Password must be at least 8 characters, with uppercase, lowercase, number, and symbol."
			);
			return false;
		}
		if (password !== confirm) {
			showError("Mismatch", "Passwords do not match.");
			return false;
		}
		return true;
	};

	const handleSubmit = async e => {
		e.preventDefault();
		if (!validatePassword()) return;

		try {
			await axios.post(`${API_BASE}/auth/confirmPasswordReset`, {
				userId,
				token,
				newPassword: password
			});
			setDone(true);
		} catch (err) {
			showError("Failed", err.response?.status === 429 ? "Too many attempts. Wait a few minutes and try again." : err.response?.data?.message || "Password reset link invalid or expired.");
		}
	};

	// Students and landlords share this page, so let them pick the right sign-in.
	if (done) {
		return (
			<div className="min-h-screen flex items-center justify-center bg-[var(--surface-a)] px-4">
				<div className="w-full max-w-md rounded-xl border border-[var(--surface-border)] bg-white p-8 text-center space-y-3">
					<h1 className="text-2xl font-bold text-[var(--primary-color)]">Password updated</h1>
					<p>Your password has been updated successfully.</p>
					<p>
						<Link to="/signin/student" className="underline text-sk-link">Sign in as a student</Link>
						{" · "}
						<Link to="/signin/landlord" className="underline text-sk-link">Sign in as a landlord</Link>
					</p>
				</div>
			</div>
		);
	}

	return (
		<form
			onSubmit={handleSubmit}
			className="relative overflow-hidden min-h-screen bg-[var(--surface-a)] flex items-center justify-center px-4"
		>
			<BackgroundBubbles count={20} color="#8B5CF6" />
			<Toast ref={toast} position="bottom-right" />

			<motion.div
				initial={{ opacity: 0, y: 30 }}
				animate={{ opacity: 1, y: 0 }}
				transition={{ duration: 0.5 }}
				className="relative z-10 w-full bg-white max-w-md rounded-xl shadow-md p-8 space-y-6 border border-[var(--surface-border)] auth-form-card"
			>
				<h1 className="text-center text-2xl font-bold text-[var(--primary-color)]">
					Reset Your Password
				</h1>

				<FloatLabel className="mt-5">
					<Password
						inputId="password"
						value={password}
						onChange={e => setPassword(e.target.value)}
						feedback={false}
						toggleMask
						className="w-full"
						inputClassName="w-full border border-[var(--surface-border)] rounded-md px-3 py-2"
					/>
					<label htmlFor="password">New Password</label>
				</FloatLabel>

				<FloatLabel>
					<Password
						inputId="confirm"
						value={confirm}
						onChange={e => setConfirm(e.target.value)}
						feedback={false}
						toggleMask
						className="w-full"
						inputClassName="w-full border border-[var(--surface-border)] rounded-md px-3 py-2"
					/>
					<label htmlFor="confirm">Confirm Password</label>
				</FloatLabel>

				<motion.div whileHover={{ scale: 1.02 }}>
					<Button
						type="submit"
						label="Update password"
						className="w-full font-semibold"
						style={{
							backgroundColor: "var(--primary-color)",
							color: "var(--primary-color-text)",
							border: "none"
						}}
					/>
				</motion.div>
			</motion.div>
		</form>
	);
}
