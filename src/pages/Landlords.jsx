import { useEffect } from "react";
import { Link } from "react-router-dom";
import { FiCreditCard, FiEdit3, FiShield, FiTool, FiUserPlus, FiUsers } from "react-icons/fi";
import { btnGhost, btnPrimary } from "../components/sk.jsx";

const STEPS = [
	["List your property", "Add photos, rent, deposit and availability. Add your registration number and your electrical safety certificate (EICR) expiry date. If none of the certificate dates you entered has expired, the listing shows a “Safety documents provided” badge."],
	["Choose your household", "Students apply together with their flatmates. A household is qualified when every member’s Seek Passport is complete and the group fills the property. You choose who gets the offer."],
	["Sign and collect rent", "Once the tenancy is set up, Seek creates each tenant’s rent schedule and reminds them before it is due. Send your tenancy agreement for e-signature in the app."]
];

const FEATURES = [
	[FiUsers, "Applications by household", "Follow each household from application to signed tenancy, and choose among the qualified households."],
	[FiShield, "Seek Passport", "Applicants upload ID, proof of studies and proof of funds (or a UK guarantor) once, plus references if you ask for them, and share them with you when they apply. They can stop sharing at any time."],
	[FiEdit3, "Your own tenancy agreement", "Upload your agreement, save it as a template and send it to every tenant to e-sign. Resend the link to anyone who hasn’t signed."],
	[FiCreditCard, "Rent collection", "Tenants pay by card or by bank transfer with a reference. Mark bank transfers as received in Seek. Automatic reminders go out before the due date, on the day and three days late; overdue rent is marked late."],
	[FiTool, "Repairs and messages", "Tenants report repairs in the app and you book them in. Message applicants and tenants without chasing emails."],
	[FiUserPlus, "Access for your team", "Invite staff by email and choose what each person handles: viewings, applications, listings, repairs or tenancies. Staff never see payouts or rent payments; only the account holder manages rent."]
];

const FAQ = [
	["Does Seek cost anything?", "No. Seek charges no fee to landlords, letting agencies or students. If you accept card payments, Stripe’s card processing fee applies."],
	["Where does the money go?", "Card payments of rent and holding deposits go directly to your own Stripe account, which pays out to your bank. You collect and protect the security deposit yourself, as today. Rent paid by bank transfer goes straight to your bank account."],
	["Can we keep our own tenancy agreement?", "Yes. Upload your own agreement, save it as a template and send it to your tenants to sign in Seek."],
	["How do agency staff get access?", "The account holder invites each member of staff by email and picks what they can work on. Once they accept, they act for the agency within those areas, and never see payouts."]
];

const section = "mx-auto w-full max-w-5xl px-4 py-12 md:py-16 print:py-6";
const h2 = "font-display text-2xl font-semibold md:text-3xl";
const card = "rounded-2xl border border-sk-border bg-sk-card p-5 print:break-inside-avoid";

function Ctas() {
	return (
		<>
			<div className="flex flex-wrap gap-3 print:hidden">
				<Link to="/signup/landlord" className={`${btnPrimary} h-12 px-6 text-base`}>Create a free account</Link>
				<Link to="/signin/landlord" className={`${btnGhost} h-12 px-6 text-base`}>Sign in</Link>
			</div>
			<p className="hidden print:block font-semibold">Create your free account at seekapp.uk/signup/landlord</p>
		</>
	);
}

export default function Landlords() {
	useEffect(() => {
		document.title = "For landlords & agencies | Seek";
	}, []);

	return (
		// Print: swap the dark palette for ink on white.
		<div className="min-h-screen bg-sk-bg text-sk-text print:min-h-0 print:bg-white print:[--sk-bg:#fff] print:[--sk-card:#fff] print:[--sk-text:#0f172a] print:[--sk-text2:#1e293b] print:[--sk-muted:#475569] print:[--sk-accent:#0e7490] print:[--sk-border:#cbd5e1] print:[--sk-link:#0e7490] print:[--sk-tint:transparent]">
			<section className={`${section} flex flex-col gap-6 pt-14 md:pt-24`}>
				<span className="text-sm font-semibold uppercase tracking-wide text-sk-accent">For landlords and letting agencies</span>
				<h1 className="max-w-3xl font-display text-4xl font-bold leading-tight md:text-6xl">
					Let to students, from application to rent day, in one place.
				</h1>
				<p className="max-w-2xl text-lg text-sk-text2">
					List your properties, choose your tenants, sign the tenancy and collect rent on Seek. Free for you and for your tenants.
				</p>
				<Ctas />
			</section>

			<section className={section} aria-labelledby="how">
				<h2 id="how" className={h2}>How it works</h2>
				<ol className="mt-8 grid list-none gap-4 p-0 md:grid-cols-3">
					{STEPS.map(([title, text], i) => (
						<li key={title} className={card}>
							<span className="flex h-9 w-9 items-center justify-center rounded-full bg-sk-tint font-display font-bold text-sk-accent print:border print:border-sk-border" aria-hidden="true">{i + 1}</span>
							<h3 className="mt-4 font-display text-lg font-semibold">{title}</h3>
							<p className="mt-2 text-sk-text2">{text}</p>
						</li>
					))}
				</ol>
			</section>

			<section className={section} aria-labelledby="features">
				<h2 id="features" className={h2}>Everything a letting needs</h2>
				<ul className="mt-8 grid list-none gap-4 p-0 sm:grid-cols-2 lg:grid-cols-3">
					{FEATURES.map(([Icon, title, text]) => (
						<li key={title} className={card}>
							<Icon className="text-2xl text-sk-accent" aria-hidden="true" />
							<h3 className="mt-3 font-display text-lg font-semibold">{title}</h3>
							<p className="mt-2 text-sk-text2">{text}</p>
						</li>
					))}
				</ul>
			</section>

			<section className={section} aria-labelledby="fees">
				<div className={`${card} border-sk-accent p-6 md:p-8`}>
					<h2 id="fees" className={h2}>Fees</h2>
					<ul className="mt-4 flex list-disc flex-col gap-3 pl-5 text-sk-text2 md:text-lg">
						<li><strong className="text-sk-text">Seek charges no fee</strong> to landlords, letting agencies or students.</li>
						<li>Card payments of rent and holding deposits go directly to your own Stripe account. You collect and protect the security deposit yourself, as today. Stripe’s card processing fees are paid by you and deducted by Stripe from the payment.</li>
						<li>Bank transfers carry no Seek fee.</li>
					</ul>
				</div>
			</section>

			<section className={section} aria-labelledby="faq">
				<h2 id="faq" className={h2}>Questions</h2>
				<dl className="mt-8 grid gap-6 md:grid-cols-2">
					{FAQ.map(([q, a]) => (
						<div key={q} className="print:break-inside-avoid">
							<dt className="font-display text-lg font-semibold">{q}</dt>
							<dd className="mt-2 ml-0 text-sk-text2">{a}</dd>
						</div>
					))}
				</dl>
			</section>

			<section className={`${section} flex flex-col gap-5 pb-20`}>
				<h2 className={h2}>Ready to list your first property?</h2>
				<Ctas />
				<p className="text-sk-muted">
					Questions first?{" "}
					<Link to="/contact" className="inline-flex min-h-11 items-center font-semibold text-sk-link underline print:min-h-0">Contact us</Link>
				</p>
			</section>
			<p className="hidden print:block px-4 pb-6 text-center text-sm text-[#0f172a]">Seek IT Ltd · Company no. SC846673 · Registered in Scotland · seekapp.uk</p>
		</div>
	);
}
