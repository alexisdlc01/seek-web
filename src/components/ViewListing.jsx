import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { Carousel } from "primereact/carousel";

import { API_BASE } from "../lib/landlord.js";
import { Chip, Page, btnSmGhost } from "./sk.jsx";

const ViewListing = () => {
	const { id } = useParams();
	const [listing, setListing] = useState(null);
	const [loading, setLoading] = useState(true);

	useEffect(() => {
		(async () => {
			try {
				const res = await axios.get(`${API_BASE}/listings/mine/${id}`, {
					withCredentials: true
				});
				setListing(res.data);
			} catch (err) {
				console.error("Error fetching listing:", err);
			} finally {
				setLoading(false);
			}
		})();
	}, [id]);

	const photoTemplate = photo => {
		return (
			<div className="p-2">
				<div className="h-[300px] md:h-[400px] w-full rounded-2xl overflow-hidden">
					<img
						src={photo}
						alt="Property"
						className="w-full h-full object-cover"
					/>
				</div>
			</div>
		);
	};

	if (loading) {
		return <div className="text-center text-sk-text p-6">Loading...</div>;
	}

	if (!listing) {
		return (
			<div className="text-center text-sk-text p-6">Listing not found.</div>
		);
	}

	return (
		<Page className="mx-auto w-full max-w-6xl text-sk-text">
			{/* Header */}
			<div>
				<h1 className="font-display text-2xl font-semibold md:text-[30px]">{listing.propertyTitle}</h1>
				<p className="text-sk-text2 text-lg">
					{listing.streetAddress}, {listing.cityTown},{" "}
					{listing.postcodeZIP}, {listing.country}
				</p>
				<div className="flex flex-wrap gap-2 mt-2">
					{listing.isVerified ? (
						<Chip tone="ok">Live</Chip>
					) : listing.moderationStatus === "NEEDS_CHANGES" ? (
						<Chip tone="warn">Needs changes</Chip>
					) : (
						<Chip tone="warn">Being checked</Chip>
					)}
					{listing.isDraft && <Chip tone="muted">Draft</Chip>}
				</div>
			</div>

			{/* Carousel */}
			{listing?.photos?.length > 0 && (
				<div className="min-w-0">
					<Carousel
						value={listing.photos}
						numVisible={1}
						numScroll={1}
						circular
						autoplayInterval={5000}
						itemTemplate={photoTemplate}
					/>
				</div>
			)}

			{/* Details */}
			<div className="grid gap-6 lg:grid-cols-3">
				{/* Left column */}
				<div className="min-w-0 space-y-4 lg:col-span-2">
					<h2 className="font-display text-2xl font-semibold">
						About this property
					</h2>
					<p className="text-sk-text2">{listing.propertyDesc}</p>

					<h3 className="text-xl font-semibold mt-4">Details</h3>
					<ul className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sk-text text-sm">
						<li>
							<b>Size:</b> {listing.sizeSqMeters} m²
						</li>
						<li>
							<b>Bedrooms:</b> {listing.bedroomsCount}
						</li>
						<li>
							<b>Ensuite bedrooms:</b>{" "}
							{listing.enSuiteBedroomCount}
						</li>
						<li>
							<b>Bathrooms:</b> {listing.bathrooms}
						</li>
						<li>
							<b>Furnishing:</b> {listing.furnishingStatus}
						</li>
						<li>
							<b>EPC rating:</b> {listing.epcRating || "N/A"}
						</li>
					</ul>

					{listing.amenities?.length > 0 && (
						<>
							<h3 className="text-xl font-semibold mt-4">
								Amenities
							</h3>
							<div className="flex flex-wrap gap-2">
								{listing.amenities.map((a, idx) => (
									<Chip key={idx}>{a}</Chip>
								))}
							</div>
						</>
					)}

					{listing.floorPlanImage && (
						<>
							<h3 className="text-xl font-semibold mt-4">
								Floor plan
							</h3>
							<img
								src={listing.floorPlanImage}
								alt="Floor Plan"
								className="w-full max-w-md rounded-2xl border border-sk-border"
							/>
						</>
					)}

					{listing.registerOfTitleKey && (
						<div className="mt-4">
							<h3 className="text-xl font-semibold">
								Register of title
							</h3>
							<button
								type="button"
								className={`${btnSmGhost} mt-2 gap-2`}
								onClick={async () => {
									try {
										const res = await axios.get(
											`${API_BASE}/upload/access`,
											{
												params: {
													key: listing.registerOfTitleKey
												},
												withCredentials: true
											}
										);
										window.open(res.data, "_blank");
									} catch (err) {
										console.error(
											"Failed to fetch presigned URL",
											err
										);
									}
								}}
							>
								<i className="pi pi-file-pdf" aria-hidden="true" /> View document
							</button>
						</div>
					)}
				</div>

				{/* Right column */}
				<div className="min-w-0 self-start rounded-2xl border border-sk-border bg-sk-card p-5 space-y-4">
					<h2 className="font-display text-2xl font-semibold">
						£{listing.monthlyRent}/month
					</h2>
					<p className="text-sk-text2">
						Deposit: £{listing.securityDeposit}
					</p>
					<p className="text-sk-text2">
						Available:{" "}
						{new Date(listing.availableFrom).toLocaleDateString("en-GB")}
						{listing.availableUntil ? ` – ${new Date(listing.availableUntil).toLocaleDateString("en-GB")}` : " onwards"}
					</p>
				</div>
			</div>
		</Page>
	);
};

export default ViewListing;
