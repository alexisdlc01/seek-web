import { InputText } from "primereact/inputtext";
import { Button } from "primereact/button";
import React, { useEffect } from "react";
import axios from "axios";

import { API_BASE } from "../../lib/landlord.js";

// Same rules as the backend presign endpoint (ALLOWED_UPLOAD_TYPES, MAX_UPLOAD_BYTES).
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
export const uploadRejection = file =>
	!IMAGE_TYPES.includes(file.type)
		? "Use a JPEG, PNG, WebP or GIF image."
		: file.size > 15 * 1024 * 1024
			? "Images must be 15MB or smaller."
			: null;

const PhotosMediaStep = ({
	photos,
	videoLink,
	setVideoLink,
	floorPlan,
	setFloorPlan,
	fileInputRef,
	floorPlanInputRef,
	onPhotoSelect,
	onDragStart,
	onDrop,
	removePhoto,
	floorPlanUrl,
	setFloorPlanUrl,
	toast,
	back,
	next
}) => {
	useEffect(() => {
		window.scrollTo({ top: 0, behavior: "smooth" });
	}, []);


	return (
		<div className="listing-flow-surface bg-sk-bg text-sk-text">
			<div className="space-y-6">
				<div>
					<label className="font-medium text-sk-text">Photos</label>
					<p className="text-sm text-sk-muted mt-1">
						At least 3 photos are needed to publish
						{photos.length > 0 && photos.length < 3 ? ` (${photos.length} added)` : ""}.
					</p>
					<button
						type="button"
						className="w-full bg-transparent border-2 border-dashed p-8 rounded text-center cursor-pointer mt-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sk-link"
						onClick={() => fileInputRef.current?.click()}
						onDrop={e => {
							e.preventDefault();
							onPhotoSelect({
								target: { files: e.dataTransfer.files }
							});
						}}
						onDragOver={e => e.preventDefault()}
					>
						Drag & drop or click to browse files
					</button>
					<input
						type="file"
						accept="image/*"
						multiple
						ref={fileInputRef}
						className="hidden"
						onChange={onPhotoSelect}
					/>
					<div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-4">
						{photos.map((p, idx) => (
							<div
								key={p.id}
								className="relative border rounded overflow-hidden cursor-move"
								draggable
								onDragStart={e => onDragStart(e, idx)}
								onDrop={e => onDrop(e, idx)}
								onDragOver={e => e.preventDefault()}
							>
								<img
									src={p.url}
									alt="preview"
									className="w-full h-32 object-cover"
								/>
								<button
									type="button"
									aria-label="Remove photo"
									className="absolute right-0 top-0 flex h-11 w-11 cursor-pointer items-center justify-center border-none bg-transparent"
									onClick={() => removePhoto(p.id)}
								>
									<span className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white">
										<i className="pi pi-times text-xs" aria-hidden="true" />
									</span>
								</button>
							</div>
						))}
					</div>
				</div>
				<div className="flex flex-col">
					<label htmlFor="videoLink" className="font-medium mb-2 text-sk-text">
						Video tour link (optional)
					</label>
					<InputText
						id="videoLink"
						value={videoLink}
						onChange={e => setVideoLink(e.target.value)}
						placeholder="e.g., https://www.youtube.com/watch?v=..."
					/>
				</div>
				<div className="flex flex-col">
					<label htmlFor="floorPlan" className="font-medium mb-2 text-sk-text">
						Floor Plan Image Only (Optional)
					</label>
					<Button
						type="button"
						label={floorPlan ? floorPlan.name : "Choose File"}
						icon="pi pi-upload"
						outlined
						onClick={() => floorPlanInputRef.current?.click()}
						className="w-max"
					/>
					<input
						type="file"
						ref={floorPlanInputRef}
						accept="image/*"
						className="hidden"
						onChange={async e => {
							const file = e.target.files[0];
							if (!file) return;
							const rejection = uploadRejection(file);
							if (rejection) {
								toast.current?.show({ severity: "warn", summary: `${file.name} not added`, detail: rejection });
								e.target.value = null;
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
										folder: "public"
									},
									withCredentials: true
								}
							);

							const { uploadUrl, fileUrl } = res.data;

							await axios.put(uploadUrl, file, {
								headers: { "Content-Type": file.type }
							});
							setFloorPlan(file);
							setFloorPlanUrl(fileUrl);
							} catch {
								toast.current?.show({ severity: "error", summary: "Floor plan upload failed", detail: "Please try again." });
							}
						}}
					/>
					{floorPlan && (
						<div className="mt-2 text-sm text-sk-link flex items-center">
							<span
								className={"cursor-pointer underline text-blue"}
								onClick={() => {
									window.open(floorPlanUrl, "_blank");
								}}
							>
							{floorPlan.name}
						</span>
							<Button
								icon="pi pi-times"
								text
								rounded
								size="small"
								className="ml-2"
								aria-label="Remove file"
								onClick={() => {
									setFloorPlan(null);
									setFloorPlanUrl(null);
								}}
							/>
						</div>
					)}
				</div>
			</div>
			<div className="flex pt-8 justify-between">
				<Button
					label="Back"
					severity="secondary"
					icon="pi pi-arrow-left"
					className="listing-flow-action-button listing-flow-action-button--secondary px-4 py-2.5"
					onClick={back}
				/>
				<Button
					label="Next"
					icon="pi pi-arrow-right"
					iconPos="right"
					className="listing-flow-action-button px-4 py-2.5"
					onClick={next}
				/>
			</div>
		</div>
	// </div>
	);
};

export default PhotosMediaStep;
