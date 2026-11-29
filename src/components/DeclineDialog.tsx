import { useState } from "react";
import { Modal } from "./StudentBits.jsx";
import { btnSmGhost, textareaField } from "./sk.jsx";

// Decline with an optional reason (max 500, as RejectApplicationDto); the household sees it.
export default function DeclineDialog({
	visible,
	busy,
	onHide,
	onConfirm
}: {
	visible: boolean;
	busy?: boolean;
	onHide: () => void;
	onConfirm: (reason?: string) => void;
}) {
	const [reason, setReason] = useState("");
	if (!visible) return null;
	return (
		<Modal title="Decline this household" onClose={onHide}>
			<p className="text-sm text-sk-text2">Optionally tell them why. The household will see this message.</p>
			<textarea
				autoFocus
				value={reason}
				maxLength={500}
				onChange={e => setReason(e.target.value)}
				rows={4}
				className={textareaField}
				placeholder="Reason (optional)"
				aria-label="Reason for declining"
			/>
			<div className="flex justify-end gap-2">
				<button type="button" className={btnSmGhost} onClick={onHide}>
					Cancel
				</button>
				<button
					type="button"
					className={`${btnSmGhost} !text-sk-danger disabled:opacity-50`}
					disabled={busy}
					onClick={() => {
						onConfirm(reason.trim() || undefined);
						setReason("");
					}}
				>
					{busy ? "Declining…" : "Decline"}
				</button>
			</div>
		</Modal>
	);
}
