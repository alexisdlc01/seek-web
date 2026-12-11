import React, { useContext, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import UserContext from "../../context/UserContext.jsx";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { Button } from "primereact/button";
import "primeicons/primeicons.css";
import { Calendar } from "primereact/calendar";
import axios from "axios";
import { Tooltip } from "primereact/tooltip";

import { API_BASE } from "../../lib/landlord.js";
import { btnSmGhost } from "../sk.jsx";

const BasicInfoStep = ({
	title,
	setTitle,
	sizeSqM,
	setSizeSqM,
	street,
	setStreet,
	city,
	setCity,
	postcode,
	setPostcode,
	country,
	setCountry,
	propertyType,
	setPropertyType,
	propertyTypes,
	regularBedrooms,
	setRegularBedrooms,
	ensuiteBedrooms,
	setEnsuiteBedrooms,
	bedroomOptions,
	bathrooms,
	setBathrooms,
	bathroomOptions,
	description,
	setDescription,
	availabilityDate,
	endAvailabilityDate,
	setEndAvailabilityDate,
	setAvailabilityDate,
	registerOfTitle,
	setRegisterOfTitle,
	registerOfTitleRef,
	registerOfTitleKeyFromBackend,
	setRegisterOfTitleKeyFromBackend,
	numOfPeople,
	setNumOfPeople,
	registrationNumber,
	setRegistrationNumber,
	extras,
	setExtras,
	next
}) => {
	const setExtra = (key, value) =>
		setExtras(prev => ({ ...prev, [key]: value }));
	const user = useContext(UserContext)?.user;
	// s.92B (Scotland): the advert shows the owner's LRS number from the profile. A team member's profile is not the owner's, so no nudge.
	const missingLrs = extras.nation === "SCOTLAND" && user && !user.teamOf && !(user.registrations ?? []).some(r => r.kind === "LANDLORD_REGISTRATION_SCOTLAND");
	// Address suggestions: only what the landlord types triggers a lookup (not a loaded draft).
	const [addressQuery, setAddressQuery] = useState("");
	const [addressSuggestions, setAddressSuggestions] = useState([]);
	const [activeSuggestion, setActiveSuggestion] = useState(-1);
	useEffect(() => {
		const typed = addressQuery.trim().slice(0, 200);
		// City/postcode (if filled) steer the national geocoder to the right town; the input itself is unchanged.
		const q = [typed, city, postcode].filter(Boolean).join(", ");
		if (typed.length < 3) {
			setAddressSuggestions([]);
			return;
		}
		let cancelled = false;
		const timer = setTimeout(() => {
			axios
				.get(`${API_BASE}/listings/address-lookup`, {
					params: { q },
					withCredentials: true
				})
				.then(res => {
					if (cancelled) return;
					setAddressSuggestions(Array.isArray(res.data) ? res.data : []);
					setActiveSuggestion(-1);
				})
				// No suggestions on any error: manual entry still works.
				.catch(() => !cancelled && setAddressSuggestions([]));
		}, 400);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [addressQuery, city, postcode]);
	const pickAddress = s => {
		setStreet(s.streetAddress || s.formattedAddress);
		setCity(s.cityTown);
		setPostcode(s.postcode);
		setCountry(s.country);
		setAddressQuery("");
		setAddressSuggestions([]);
	};
	const onStreetKeyDown = e => {
		const n = addressSuggestions.length;
		if (!n) return;
		if (e.key === "ArrowDown" || e.key === "ArrowUp") {
			e.preventDefault();
			const step = e.key === "ArrowDown" ? 1 : -1;
			setActiveSuggestion(i => (i + step + n) % n);
		} else if (e.key === "Enter" && activeSuggestion >= 0) {
			e.preventDefault();
			pickAddress(addressSuggestions[activeSuggestion]);
		} else if (e.key === "Escape") {
			setAddressSuggestions([]);
		}
	};
	const nationOptions = [
		{ label: "England", value: "ENGLAND" },
		{ label: "Wales", value: "WALES" },
		{ label: "Scotland", value: "SCOTLAND" },
		{ label: "Northern Ireland", value: "NORTHERN_IRELAND" }
	];
	const complianceDates = [
		["gasSafetyExpiry", "Gas Safety certificate expires"],
		["eicrExpiry", "EICR (electrical) expires"],
		["epcExpiry", "EPC expires"],
		["hmoLicenceExpiry", "HMO licence expires"]
	];
	const [registerInputMode, setRegisterInputMode] = useState(registerOfTitle || registerOfTitleKeyFromBackend ? "document" : "number");
	// "number" | "document"

	useEffect(() => {
		window.scrollTo({ top: 0, behavior: "smooth" });
	}, []);

	const registerInputOptions = [
		{
			label: "Registration number",
			value: "number",
			icon: "pi pi-hashtag"
		},
		{
			label: "Upload document",
			value: "document",
			icon: "pi pi-file-pdf"
		}
	];

	return (
		<div className="listing-flow-surface bg-sk-bg text-sk-text">
			<div className="space-y-4">
				<div className="flex flex-col"></div>

				{/* title + size */}
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
					<div className="flex flex-col">
						<label htmlFor="title" className="font-medium mb-2">
							Property Title
						</label>
						<InputText
							id="title"
							value={title}
							onChange={e => setTitle(e.target.value)}
						/>
					</div>
					<div className="flex flex-col">
						<label htmlFor="sizeSqM" className="font-medium mb-2">
							Size (square meters)
						</label>
						<InputNumber
							id="sizeSqM"
							value={sizeSqM}
							onValueChange={e => setSizeSqM(e.value)}
						/>
					</div>
				</div>

				{/* property type */}
				<div
					className={`grid grid-cols-1 ${
						propertyType === "Other (please specify)"
							? "md:grid-cols-2"
							: ""
					} gap-4`}
				>
					<div className="flex flex-col">
						<label
							htmlFor="propertyType"
							className="font-medium mb-2"
						>
							Property Type
						</label>
						<Dropdown
							id="propertyType"
							value={propertyType}
							options={propertyTypes}
							onChange={e => setPropertyType(e.value)}
							placeholder="Select a Type"
							className="listing-flow-dropdown"
							panelClassName="listing-flow-panel"
						/>
					</div>
				</div>
				<div className="flex flex-col">
					<label htmlFor="street" className="font-medium mb-2">
						Number of people
					</label>
					<InputText
						id="street"
						value={numOfPeople}
						type={"number"}
						onChange={e => setNumOfPeople(e.target.value)}
					/>
				</div>
				{/* Location stuff */}
				<div className="relative flex flex-col">
					<label htmlFor="street" className="font-medium mb-2">
						Street Address
					</label>
					<InputText
						id="street"
						value={street}
						placeholder="e.g. 1 North Street, St Andrews"
						onChange={e => {
							setStreet(e.target.value);
							setAddressQuery(e.target.value);
						}}
						onKeyDown={onStreetKeyDown}
						onBlur={() => setAddressSuggestions([])}
						role="combobox"
						autoComplete="off"
						aria-autocomplete="list"
						aria-expanded={addressSuggestions.length > 0}
						aria-controls="street-suggestions"
						aria-activedescendant={
							activeSuggestion >= 0
								? `street-suggestion-${activeSuggestion}`
								: undefined
						}
					/>
					{addressSuggestions.length > 0 && (
						<ul
							id="street-suggestions"
							role="listbox"
							aria-label="Address suggestions"
							className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-lg border border-sk-border2 bg-sk-card text-sk-text shadow-lg"
						>
							{addressSuggestions.map((s, i) => (
								<li
									key={`${s.formattedAddress}-${i}`}
									id={`street-suggestion-${i}`}
									role="option"
									aria-selected={i === activeSuggestion}
									// Keep focus in the input so blur doesn't close the list before the click.
									onMouseDown={e => e.preventDefault()}
									onClick={() => pickAddress(s)}
									className={`flex min-h-11 cursor-pointer items-center px-3 py-2 text-sm ${
										i === activeSuggestion ? "bg-sk-tint" : "hover:bg-sk-card2"
									}`}
								>
									{s.formattedAddress}
								</li>
							))}
						</ul>
					)}
				</div>
				<div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
					<div className="flex flex-col">
						<label htmlFor="city" className="font-medium mb-2">
							City / Town
						</label>
						<InputText
							id="city"
							value={city}
							onChange={e => setCity(e.target.value)}
						/>
					</div>
					<div className="flex flex-col">
						<label htmlFor="postcode" className="font-medium mb-2">
							Postcode / ZIP
						</label>
						<InputText
							id="postcode"
							value={postcode}
							onChange={e => setPostcode(e.target.value)}
						/>
					</div>
					<div className="flex flex-col">
						<label htmlFor="country" className="font-medium mb-2">
							Country
						</label>
						<InputText
							id="country"
							value={country}
							onChange={e => setCountry(e.target.value)}
						/>
					</div>
				</div>

				{/* beds/baths */}
				<div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
					<div className="flex flex-col">
						<label
							htmlFor="regularBedrooms"
							className="font-medium mb-2"
						>
							Bedrooms
						</label>
						<Dropdown
							id="regularBedrooms"
							value={regularBedrooms}
							options={bedroomOptions}
							onChange={e => setRegularBedrooms(e.value)}
							placeholder="Select"
							className="listing-flow-dropdown"
							panelClassName="listing-flow-panel"
						/>
					</div>
					<div className="flex flex-col">
						<label
							htmlFor="ensuiteBedrooms"
							className="font-medium mb-2"
						>
							En-suite Bedrooms
						</label>
						<Dropdown
							id="ensuiteBedrooms"
							value={ensuiteBedrooms}
							options={bedroomOptions}
							onChange={e => setEnsuiteBedrooms(e.value)}
							placeholder="Select"
							className="listing-flow-dropdown"
							panelClassName="listing-flow-panel"
						/>
					</div>
					<div className="flex flex-col">
						<label htmlFor="bathrooms" className="font-medium mb-2">
							Bathrooms (Not including en-suites)
						</label>
						<Dropdown
							id="bathrooms"
							value={bathrooms}
							options={bathroomOptions}
							onChange={e => setBathrooms(e.value)}
							placeholder="Select"
							data-pr-tooltip="Half bathrooms (0.5) mean toilets without a shower or bath."
							data-pr-position="bottom"
							className="listing-flow-dropdown"
							panelClassName="listing-flow-panel"
						/>
						<Tooltip target="#bathrooms" />
					</div>
				</div>

				{/* description */}
				<div className="flex flex-col">
					<label htmlFor="description" className="font-medium mb-2">
						Description of Property
					</label>
					<InputTextarea
						id="description"
						value={description}
						onChange={e => setDescription(e.target.value)}
						rows={5}
						autoResize
					/>
				</div>
			</div>

			<div className="space-y-4 mt-3">
				<div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
					<div className="flex flex-col">
						<label
							htmlFor="availabilityDate"
							className="font-medium mb-2"
						>
							Available From
						</label>
						<Calendar
							id="availabilityDate"
							value={availabilityDate}
							minDate={new Date()}
							onChange={e => {
								setAvailabilityDate(e.value);
							}}
							showIcon
							dateFormat="dd/mm/yy"
							className="listing-flow-calendar"
							panelClassName="listing-flow-panel"
						/>
					</div>
					<div className="flex flex-col">
						<label
							htmlFor="availabilityDate"
							className="font-medium mb-2"
						>
							Available Until (Optional)
						</label>
						<Calendar
							id="availabilityDate"
							value={endAvailabilityDate}
							onChange={e => setEndAvailabilityDate(e.value)}
							showIcon
							dateFormat="dd/mm/yy"
							className="listing-flow-calendar"
							panelClassName="listing-flow-panel"
						/>
					</div>
				</div>
			</div>

			<div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
				<div className="flex flex-col gap-2 mb-4">
					<label className="font-medium">
						Proof of ownership (choose one)
					</label>

					<div role="radiogroup" aria-label="Proof of ownership" className="flex flex-wrap gap-2">
						{registerInputOptions.map(o => (
							<button
								key={o.value}
								type="button"
								role="radio"
								aria-checked={registerInputMode === o.value}
								onClick={() => {
									if (o.value === registerInputMode) return;
									if (o.value === "number") {
										setRegisterOfTitle(null);
										setRegisterOfTitleKeyFromBackend(null);
									} else setRegistrationNumber("");
									setRegisterInputMode(o.value);
								}}
								className={`inline-flex h-11 cursor-pointer items-center gap-2 rounded-xl px-3.5 text-sm font-semibold ${registerInputMode === o.value ? "border-none bg-sk-accent text-sk-on-accent" : "border border-sk-border2 bg-transparent text-sk-text"}`}
							>
								<i className={o.icon} aria-hidden="true" />
								{o.label}
							</button>
						))}
					</div>
					{missingLrs && (
						<p className="text-[13px] text-sk-text2">
							Scottish adverts must show your landlord registration number.{" "}
							<Link to="/edit-profile" className="font-semibold text-sk-text underline">Add it in your profile.</Link>
						</p>
					)}
				</div>

				{registerInputMode === "number" && (
					<div className="flex flex-col">
						<label
							htmlFor="registrationNumber"
							className="font-medium mb-2"
						>
							Registration number
						</label>
						<InputText
							id="registrationNumber"
							value={registrationNumber}
							onChange={e =>
								setRegistrationNumber(e.target.value)
							}
							placeholder="e.g. AB123456"
							disabled={registerInputMode !== "number"}
						/>
					</div>
				)}

				{/* Register of Title */}
				{registerInputMode === "document" && (
					<div className="flex flex-col">
						<label className="font-medium mb-2">
							Register of title (PDF only)
						</label>

						<button
							type="button"
							onClick={() => registerOfTitleRef.current?.click()}
							className={`${btnSmGhost} w-max max-w-full gap-2`}
						>
							<i className="pi pi-upload" aria-hidden="true" />
							<span className="truncate">{registerOfTitle ? registerOfTitle.name : "Choose file"}</span>
						</button>

						<input
							type="file"
							ref={registerOfTitleRef}
							accept=".pdf"
							className="hidden"
							disabled={registerInputMode !== "document"}
							onChange={async e => {
								const file = e.target.files[0];
								e.target.value = "";
								if (!file) return;
								if (file.type !== "application/pdf") {
									alert("Please upload a PDF file");
									return;
								}
								if (file.size > 15 * 1024 * 1024) {
									alert("File is too large (15 MB max).");
									return;
								}

								try {
									const res = await axios.get(
										`${API_BASE}/upload/presign`,
										{
											params: {
												filename: file.name,
												fileType: file.type,
												fileSize: file.size,
												folder: "private"
											},
											withCredentials: true
										}
									);

									const { uploadUrl, key } = res.data;

									await axios.put(uploadUrl, file, {
										headers: { "Content-Type": file.type }
									});

									setRegisterOfTitleKeyFromBackend(key);
									setRegisterOfTitle(file);
								} catch {
									alert("Upload failed. Please try again.");
								}
							}}
						/>

						{registerOfTitle && (
							<div className="mt-2 text-sm text-sk-link flex items-center">
								<span
									className="cursor-pointer underline"
									onClick={async () => {
										const res = await axios.get(
											`${API_BASE}/upload/access`,
											{
												params: {
													key: registerOfTitleKeyFromBackend
												},
												withCredentials: true
											}
										);
										window.open(res.data, "_blank");
									}}
								>
									{registerOfTitle.name}
								</span>

								<button
									type="button"
									className="ml-2 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border-none bg-transparent text-sk-muted hover:text-sk-text"
									aria-label="Remove register of title"
									onClick={() => setRegisterOfTitle(null)}
								>
									<i className="pi pi-times" aria-hidden="true" />
								</button>
							</div>
						)}
					</div>
				)}
			</div>


			<div className="mt-8 space-y-4" data-testid="nation-compliance">
				<h3 className="text-lg font-semibold">
					Nation and compliance
				</h3>
				<div>
					<label className="font-medium mb-2 block">Nation</label>
					<Dropdown
						value={extras.nation}
						options={nationOptions}
						onChange={e => setExtra("nation", e.value)}
						className="w-full"
					/>
					{extras.nation === "ENGLAND" && (
						<p className="text-xs mt-1 listing-flow-text-muted">
							England: monthly rent only, deposit capped at 5 weeks (6 if the annual rent is £50,000 or more).
						</p>
					)}
				</div>
				<div className="grid grid-cols-1 md:grid-cols-2 gap-4">
					{complianceDates.map(([key, label]) => (
						<div key={key}>
							<label className="font-medium mb-2 block">{label}</label>
							<Calendar
								value={extras[key]}
								onChange={e => setExtra(key, e.value)}
								dateFormat="dd/mm/yy"
								showIcon
								showButtonBar
								className="w-full"
							/>
						</div>
					))}
					<div>
						<label className="font-medium mb-2 block">
							Licence number (HMO or selective)
						</label>
						<InputText
							value={extras.licenceNumber || ""}
							onChange={e => setExtra("licenceNumber", e.target.value)}
							className="w-full"
						/>
					</div>
				</div>
			</div>

			<div className="flex pt-8 justify-end">
				<Button
					label="Next"
					icon="pi pi-arrow-right"
					iconPos="right"
					className="listing-flow-action-button px-4 py-2.5"
					onClick={next}
				/>
			</div>
		</div>
	);
};

export default BasicInfoStep;
