import { useEffect } from "react";

export default function Terms() {
	useEffect(() => {
		document.title = "Terms & Conditions | Seek";
	}, []);
	return (
		<div className="min-h-screen bg-[var(--surface-a)] text-[var(--text-color)] px-4 py-16">
			<div className="max-w-3xl mx-auto space-y-8">
				{/* Title */}
				<h1 className="text-3xl md:text-4xl font-bold text-[var(--primary-color)]">
					Terms & Conditions
				</h1>
				<p className="text-[var(--text-color-secondary)]">
					Last updated: 3 December 2026
					<br />
					Seek IT Ltd, company number SC846673, incorporated in
					Scotland, United Kingdom
				</p>

				{/* Sections */}
				<div className="space-y-6">
					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Introduction & Acceptance
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							These Terms & Conditions (“Terms”) govern your use
							of the Seek mobile application and website (the
							“Platform”). By creating an account or using Seek,
							you agree to be bound by these Terms. Seek IT Ltd
							(“Seek,” “we,” “us,” “our”) provides a platform to
							help students discover and connect with private
							housing options. Seek is not a party to any tenancy
							agreement and does not act as a landlord, letting
							agent or tenant. Seek provides tools to prepare and
							sign tenancy documents; card payments made through
							Seek are processed by Stripe and paid directly to the
							landlord&apos;s or letting agent&apos;s own Stripe
							account, and Seek does not hold tenants&apos; money.
							These Terms apply to all users of the
							Platform, including students, landlords, and agents.
							If you do not agree with these Terms, you must not
							use Seek.
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Scope & Governing Law
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							Seek is currently available only within the United
							Kingdom. These Terms are governed by the laws of
							Scotland. Any disputes will fall under the exclusive
							jurisdiction of the Scottish courts.
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							User Accounts
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									Accounts are available only to students who
									register using a valid university email
									address.
								</li>
								<li>
									You must provide accurate and truthful
									information when creating and maintaining
									your account.
								</li>
								<li>
									You are responsible for all activity carried
									out under your account.
								</li>
								<li>
									You may not impersonate another person or
									misrepresent your status as a student.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Landlords & Agents
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									Landlords and letting agents may publish
									listings on Seek free of charge.
								</li>
								<li>
									All listing information (rent, features,
									availability, photos) must be accurate and
									not misleading.
								</li>
								<li>
									Content that is discriminatory, offensive,
									unlawful, or otherwise inappropriate is
									strictly prohibited.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Fees & Payments
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									Seek charges no fee to landlords, letting
									agents or students.
								</li>
								<li>
									When rent, deposits or holding deposits are
									paid by card through Seek, the payment goes
									directly to the landlord&apos;s or letting
									agent&apos;s own Stripe account. The card
									processing fees charged by Stripe are paid by
									the landlord or letting agent and are
									deducted by Stripe from the payment.
								</li>
								<li>
									Bank transfers made outside Seek carry no
									Seek fee.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Limitation of Liability
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									Seek is a discovery and connection tool
									only. We are not a party to any lease,
									tenancy, or rental agreement between
									students and landlords.
								</li>
								<li>
									Seek does not guarantee the quality, safety,
									legality, availability, or suitability of
									any property listed.
								</li>
								<li>
									Seek is not liable for disputes, damages,
									losses, or costs arising out of interactions
									between students and landlords.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Content & Moderation
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									Prohibited content includes (but is not
									limited to): false or misleading
									information, discriminatory remarks, illegal
									material, offensive language, and
									inappropriate images.
								</li>
								<li>
									Users may report content or accounts that
									violate these Terms.
								</li>
								<li>
									Seek reserves the right to remove any
									content or suspend accounts at its
									discretion.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Suspension & Termination
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									We may suspend or terminate any account at
									any time if a user violates these Terms or
									misuses the Platform.
								</li>
								<li>
									Suspension or termination may occur without
									prior notice.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Intellectual Property
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									Seek owns all rights to the Platform,
									including its design, codebase, branding,
									and trademarks.
								</li>
								<li>
									Users are granted a limited,
									non-transferable, non-exclusive licence to
									use the Platform for personal purposes.
								</li>
								<li>
									Content uploaded by landlords and agents
									(such as property descriptions and photos)
									remains their property, but by uploading it
									they grant Seek the right to use, display,
									and promote such content within the Platform
									and in related marketing.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Data & Privacy
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									By using Seek, you consent to the collection
									and analysis of your data for the purposes
									of improving the Platform and generating
									internal insights.
								</li>
								<li>
									Seek will not sell or share your personal
									data with third parties without your
									consent.
								</li>
								<li>
									Data may be anonymised and used for
									statistical or operational purposes.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Dispute Resolution
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							<ul className="list-disc pl-6 space-y-2">
								<li>
									These Terms are governed by the laws of
									Scotland.
								</li>
								<li>
									The courts of Scotland shall have exclusive
									jurisdiction over any dispute arising from
									or in connection with these Terms.
								</li>
							</ul>
						</p>
					</div>

					<div>
						<h2 className="font-semibold text-[var(--text-color)]">
							Changes to Terms
						</h2>
						<p className="text-[var(--text-color-secondary)]">
							Seek reserves the right to update these Terms at any
							time. Users will be notified of significant changes.
							Continued use of the Platform after changes are made
							constitutes acceptance of the revised Terms.
						</p>
					</div>
				</div>
			</div>
		</div>
	);
}
