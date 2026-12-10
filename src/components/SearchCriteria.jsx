import { api } from "../lib/landlord.js";

// What a student looks for: decides which "new home" alerts they get. null = any / no max.
export const LOOKING_FOR = "/student/looking-for";
const BEDROOMS = [1, 2, 3, 4, 5]; // 5 = "5+"
const PRICES = [500, 600, 700, 800, 1000]; // £ per person per month
const DISTANCES = [1, 2, 5]; // km from campus

export const criteriaOf = user => ({
	bedrooms: user?.searchCriteria?.bedrooms ?? [],
	maxRentPerPerson: user?.searchCriteria?.maxRentPerPerson ?? null,
	maxDistanceKm: user?.searchCriteria?.maxDistanceKm ?? null
});

export const needsCriteria = user => user?.role === "STUDENT" && !user.searchCriteria?.savedAt;

// Asked once per page load per user, so a failed save or a skipped page never loops.
let askedFor = null;
export const markAsked = user => { askedFor = user?._id ?? null; };
export const wasAsked = user => !!user && askedFor === user._id;

// Replaces the whole object ({} = Skip) and keeps the server's copy, savedAt included.
export async function saveCriteria(searchCriteria, setUser) {
	const saved = (await api.patch("/users/me", { searchCriteria })).data;
	setUser(prev => ({ ...prev, searchCriteria: saved?.searchCriteria ?? { ...searchCriteria, savedAt: new Date().toISOString() } }));
}

// A value saved elsewhere (e.g. the mobile slider) still shows as a chip.
const withValue = (list, v) => (v == null || list.includes(v) ? list : [...list, v].sort((a, b) => a - b));

const chip = on =>
	`h-11 min-w-11 cursor-pointer whitespace-nowrap rounded-full px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sk-accent ${on ? "border-none bg-sk-accent font-semibold text-sk-on-accent" : "border border-sk-border2 bg-transparent text-sk-text hover:bg-sk-card2"}`;

function ChipGroup({ label, help, options, isOn, onPick, text }) {
	return (
		<fieldset className="m-0 flex min-w-0 flex-col gap-2 border-none p-0">
			<legend className="mb-2 p-0 text-[13px] font-semibold text-sk-text2">
				{label}
				{help && <span className="block font-normal text-sk-muted">{help}</span>}
			</legend>
			<div className="flex flex-wrap gap-2">
				{options.map(o => (
					<button key={o ?? "any"} type="button" aria-pressed={isOn(o)} onClick={() => onPick(o)} className={chip(isOn(o))}>
						{text(o)}
					</button>
				))}
			</div>
		</fieldset>
	);
}

export function SearchCriteriaForm({ value, onChange }) {
	const { bedrooms, maxRentPerPerson, maxDistanceKm } = value;
	const set = patch => onChange({ ...value, ...patch });
	return (
		<div className="flex flex-col gap-5">
			<ChipGroup
				label="Bedrooms"
				help="Pick as many as you like."
				options={[null, ...BEDROOMS]}
				isOn={o => (o == null ? bedrooms.length === 0 : bedrooms.includes(o))}
				onPick={o => set({ bedrooms: o == null ? [] : bedrooms.includes(o) ? bedrooms.filter(b => b !== o) : [...bedrooms, o].sort((a, b) => a - b) })}
				text={o => (o == null ? "Any" : o === 5 ? "5+" : String(o))}
			/>
			<ChipGroup
				label="Max rent per person, per month"
				options={[null, ...withValue(PRICES, maxRentPerPerson)]}
				isOn={o => o === maxRentPerPerson}
				onPick={o => set({ maxRentPerPerson: o })}
				text={o => (o == null ? "No max" : `£${o.toLocaleString("en-GB")}`)}
			/>
			<ChipGroup
				label="Distance to the centre"
				options={[null, ...withValue(DISTANCES, maxDistanceKm)]}
				isOn={o => o === maxDistanceKm}
				onPick={o => set({ maxDistanceKm: o })}
				text={o => (o == null ? "Any" : `${o} km`)}
			/>
		</div>
	);
}
