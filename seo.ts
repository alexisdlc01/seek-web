import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";

const ORIGIN = "https://www.seekapp.uk";

type Page = { path: string; title: string; description: string; h1: string; body: string[]; jsonLd?: object[] };

// Landlords FAQ: keep in sync with FAQ in src/pages/Landlords.jsx (Google wants the markup to match the visible text).
const LANDLORD_FAQ: [string, string][] = [
	["Does Seek cost anything?", "No. Seek charges no fee to landlords, letting agencies or students. If you accept card payments, Stripe’s card processing fee applies."],
	["Where does the money go?", "Card payments of rent and holding deposits go directly to your own Stripe account, which pays out to your bank. You collect and protect the security deposit yourself, as today. Rent paid by bank transfer goes straight to your bank account."],
	["Can we keep our own tenancy agreement?", "Yes. Upload your own agreement, save it as a template and send it to your tenants to sign in Seek."],
	["How do agency staff get access?", "The account holder invites each member of staff by email and picks what they can work on. Once they accept, they act for the agency within those areas, and never see payouts."]
];

const ORG = {
	"@context": "https://schema.org",
	"@type": "Organization",
	"@id": `${ORIGIN}/#org`,
	name: "Seek",
	legalName: "Seek IT Ltd",
	url: `${ORIGIN}/`,
	description: "Seek is a free student housing platform that lists rental properties from private landlords and letting agencies, starting in St Andrews, Scotland.",
	areaServed: { "@type": "City", name: "St Andrews" }
};

const SITE = {
	"@context": "https://schema.org",
	"@type": "WebSite",
	"@id": `${ORIGIN}/#site`,
	name: "Seek",
	url: `${ORIGIN}/`,
	inLanguage: "en-GB",
	publisher: { "@id": `${ORIGIN}/#org` }
};

export const PAGES: Page[] = [
	{
		path: "/",
		title: "Seek | One Swipe Closer to Home",
		description: "Seek is the free student housing app for St Andrews. Browse verified rental properties in one mobile-first feed, apply with your flatmates and track your application.",
		h1: "Seek: student housing in St Andrews, one swipe at a time",
		body: [
			"Seek centralises student rental properties, from private landlords to major letting agencies, and shows them in a scroll-based, mobile-first feed. It starts in St Andrews, Scotland.",
			"Students see every available property in one place, create a group profile and apply with their flatmates, then message the landlord and follow the application in the app.",
			"Landlords and letting agencies reach a verified student audience, choose their tenants, send a tenancy agreement for e-signature and collect rent.",
			"Seek is free for students, landlords and letting agencies."
		],
		jsonLd: [ORG, SITE]
	},
	{
		path: "/about",
		title: "About | Seek",
		description: "Seek was started by two students who met in St Andrews. Its mission is to put every student property in one place and replace luck with choice.",
		h1: "About Seek",
		body: [
			"Seek was created by Alexis and Victor, two friends from Paris who met at the University of St Andrews. The student housing market is fragmented and stressful, so Seek brings every student property, from private landlords to major agencies, into one ergonomic, scroll-based experience.",
			"For students: a verified community of property providers and student tenants, one mobile-first feed of available properties, group applications with flatmates, and in-app messaging with a live progress marker.",
			"For landlords and agencies: instant access to a verified student audience and fewer irrelevant enquiries.",
			"Seek is free and open to everyone."
		]
	},
	{
		path: "/landlords",
		title: "For landlords & agencies | Seek",
		description: "List your student properties, choose your tenants, e-sign the tenancy and collect rent on Seek. Seek charges no fee to landlords, agencies or students.",
		h1: "Let to students, from application to rent day, in one place",
		body: [
			"List your properties, choose your tenants, sign the tenancy and collect rent on Seek. Free for you and for your tenants.",
			"How it works: 1. List your property with photos, rent, deposit and availability. 2. Choose your household: students apply together and a household is qualified when every member’s Seek Passport is complete and the group fills the property. 3. Sign and collect rent: send your own tenancy agreement for e-signature, and Seek creates each tenant’s rent schedule and sends reminders.",
			"Fees: Seek charges no fee to landlords, letting agencies or students. Card payments go directly to your own Stripe account (Stripe’s card processing fees apply); bank transfers carry no Seek fee."
		],
		jsonLd: [
			{
				"@context": "https://schema.org",
				"@type": "FAQPage",
				mainEntity: LANDLORD_FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } }))
			}
		]
	},
	{
		path: "/download",
		title: "Download | Seek",
		description: "Get the Seek app to find student housing in St Andrews from your phone.",
		h1: "Find your home on the Seek app",
		body: ["Seek is a mobile-first student housing app. Browse properties, apply with your flatmates and message landlords from your phone."]
	},
	{
		path: "/contact",
		title: "Contact | Seek",
		description: "Questions about Seek? Send us a message and we will get back to you.",
		h1: "Contact Seek",
		body: ["Use the contact form to reach the Seek team about student housing, landlord listings or your account."]
	},
	{
		path: "/terms",
		title: "Terms & Conditions | Seek",
		description: "The terms and conditions for using Seek, operated by Seek IT Ltd.",
		h1: "Terms & Conditions",
		body: ["The terms and conditions for using Seek, operated by Seek IT Ltd, registered in Scotland (company no. SC846673)."]
	},
	{
		path: "/privacy",
		title: "Privacy Policy | Seek",
		description: "How Seek IT Ltd collects, uses and protects your personal data.",
		h1: "Privacy Policy",
		body: ["How Seek IT Ltd collects, uses and protects your personal data."]
	}
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const json = (o: object) => JSON.stringify(o).replace(/</g, "\\u003c");

function render(template: string, p: Page) {
	// Render rewrites /* to the SPA shell, so only /route/ reaches the generated file.
	const url = `${ORIGIN}${p.path === "/" ? "/" : `${p.path}/`}`;
	const head = [
		`<meta name="description" content="${esc(p.description)}" />`,
		`<link rel="canonical" href="${url}" />`,
		`<meta property="og:type" content="website" />`,
		`<meta property="og:site_name" content="Seek" />`,
		`<meta property="og:title" content="${esc(p.title)}" />`,
		`<meta property="og:description" content="${esc(p.description)}" />`,
		`<meta property="og:url" content="${url}" />`,
		`<meta name="twitter:card" content="summary" />`,
		`<meta name="twitter:title" content="${esc(p.title)}" />`,
		`<meta name="twitter:description" content="${esc(p.description)}" />`,
		...(p.jsonLd ?? []).map(o => `<script type="application/ld+json">${json(o)}</script>`)
	].join("\n\t\t");
	// Crawlers that don't run JS (most AI bots) read this; React replaces #root's content on mount.
	const body = `<main hidden><h1>${esc(p.h1)}</h1>${p.body.map(t => `<p>${esc(t)}</p>`).join("")}</main>`;
	return template
		.replace(/<title>.*?<\/title>/, `<title>${esc(p.title)}</title>`)
		.replace("<!--seo-head-->", head)
		.replace(`<div id="root"></div>`, `<div id="root">${body}</div>`);
}

// Writes one HTML file per public route so each has its own title, canonical, JSON-LD and text without JS.
export function seoPages(): Plugin {
	let outDir = "dist";
	return {
		name: "seek-seo-pages",
		apply: "build",
		configResolved(c) {
			outDir = join(c.root, c.build.outDir);
		},
		closeBundle() {
			const template = readFileSync(join(outDir, "index.html"), "utf8");
			for (const p of PAGES) {
				const dir = join(outDir, p.path);
				if (p.path !== "/") mkdirSync(dir, { recursive: true });
				writeFileSync(join(dir, "index.html"), render(template, p));
			}
		}
	};
}
