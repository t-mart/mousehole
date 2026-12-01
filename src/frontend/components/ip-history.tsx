import type { SerializedNetworkObservation } from "#shared/public-state.ts";
import { parseZonedDateTime } from "#shared/time.ts";

export function IpHistory({
  history,
  open,
  onOpenChange,
}: Readonly<{
  history?: SerializedNetworkObservation[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}>) {
  if (!history || history.length < 2) return;

  return (
    <details
      open={open}
      onToggle={(event) => onOpenChange(event.currentTarget.open)}
      className="w-full border-t border-[#fbf0df] pt-2"
    >
      <summary className="cursor-pointer rounded-md font-bold text-muted-text outline-none hover:text-text focus-visible:ring-3 focus-visible:ring-ring/50">
        IP/AS History
      </summary>
      <ul className="space-y-3 pt-3">
        {history.toReversed().map((entry, index) => {
          const date = new Date(parseZonedDateTime(entry.at).epochMilliseconds);
          return (
            <li
              key={`${entry.at}-${index}`}
              className="flex items-center gap-4 text-sm"
            >
              <div className="min-w-0 flex-1 text-left">
                <div className="font-mono font-bold">{entry.ip}</div>
                <div className="wrap-anywhere text-muted-text">
                  <span className="font-mono">{entry.asn}</span>, {entry.as}
                </div>
              </div>
              <time
                dateTime={date.toISOString()}
                className="shrink-0 whitespace-nowrap text-muted-text"
              >
                {date.toLocaleString(undefined, {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </time>
            </li>
          );
        })}
      </ul>
      <p className="pt-3 text-xs text-muted-text">
        Times show when Mousehole observed each address.
      </p>
    </details>
  );
}
