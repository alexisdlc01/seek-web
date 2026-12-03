import React from "react";
import { Link } from "react-router-dom";

export default function Footer() {

	return (
		<footer className="bg-[var(--surface-a)] text-white text-center text-sm py-6 px-4 mt-auto print:hidden">
			<div className="flex justify-center gap-x-4 flex-wrap mb-2">
				{[["/about", "About us"], ["/landlords", "For landlords"], ["/terms", "Terms & conditions"], ["/privacy", "Privacy policy"], ["/contact", "Contact"]].map(([to, label]) => (
					<Link key={to} to={to} className="inline-flex min-h-11 items-center px-1">
						{label}
					</Link>
				))}
			</div>
			<p>© {new Date().getFullYear()} Seek IT Ltd · Company no. SC846673 · Registered in Scotland</p>
		</footer>
	);
}
