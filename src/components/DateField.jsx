import { useMemo } from "react";
import { Calendar } from "primereact/calendar";

const pad = n => String(n).padStart(2, "0");
// The Date only carries the wall-clock fields of the string: it is never sent anywhere, so no time zone is applied.
const parse = s => {
	if (!s) return null;
	const [y, m, d, h = 0, mi = 0] = s.split(/[-T:]/).map(Number);
	return new Date(y, m - 1, d, h, mi);
};
const format = (d, time) =>
	d ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}${time ? `T${pad(d.getHours())}:${pad(d.getMinutes())}` : ""}` : "";

/**
 * Drop-in for <input type="date"> (time=false) and <input type="datetime-local"> (time): same string value in and
 * out ("YYYY-MM-DD" / "YYYY-MM-DDTHH:mm"), so callers keep londonToIso etc. One calendar look across the app.
 * onChange receives the string, not an event.
 */
export default function DateField({ value, onChange, time = false, min = "", max = "", id = undefined, className = "", ...rest }) {
	const date = useMemo(() => parse(value), [value]);
	const minDate = useMemo(() => parse(min) ?? undefined, [min]);
	const maxDate = useMemo(() => parse(max) ?? undefined, [max]);
	return (
		<Calendar
			inputId={id}
			value={date}
			onChange={e => onChange(format(e.value, time))}
			minDate={minDate}
			maxDate={maxDate}
			showTime={time}
			hourFormat="24"
			stepMinute={5}
			showIcon
			placeholder={time ? "dd/mm/yyyy hh:mm" : "dd/mm/yyyy"}
			// Above the app's own modals (z-[2000]) so the picker is never hidden behind them.
			baseZIndex={2000}
			className={`sk-date ${className}`}
			{...rest}
		/>
	);
}
