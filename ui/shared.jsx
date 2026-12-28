export const fields = ["venue", "date", "time"];
export function val(d, k) {
  if (!d?.[k]) return "—";
  if (k === "venue") return d[k];
  if (k === "time") return d.time + " IST";
  return new Date(d.date + "T12:00").toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}
export const stamp = (x) =>
  new Date(x).toLocaleString("en-GB", {
    timeZone: "Asia/Kolkata",
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }) + " IST";
export const diff = (d, a) => fields.filter((k) => d[k] && d[k] !== a[k]);
export function textFor(b, i) {
  const d = b.approved;
  return (
    (i === 3
      ? "You’re invited to "
      : i === 1
        ? "Registration open for "
        : "Join us for ") +
    b.profile.name +
    ".\n\nDate: " +
    val(d, "date") +
    "\nTime: " +
    val(d, "time") +
    "\nVenue: " +
    d.venue
  );
}
export function download(url, name) {
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
}
export async function api(path, body) {
  const res = await fetch(path, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  if (!res.ok) {
    if (res.status === 401 && path.startsWith("/api/workspace")) {
      sessionStorage.removeItem("selectedEvent");
      location.reload();
    }
    throw Error(
      (await res.json()).error || "Unable to verify the current record.",
    );
  }
  return res.json();
}
export function calendar(b) {
  const d = b.approved;
  const start = new Date(d.date + "T" + d.time + ":00+05:30");
  const fmt = (x) => x.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
  const escape = (s) => s.replace(/[\\;,]/g, (c) => "\\" + c);
  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//EventSync//EN",
    "BEGIN:VEVENT",
    "UID:" + b.id + "@eventsync",
    "DTSTAMP:" + fmt(new Date()),
    "DTSTART:" + fmt(start),
    "DTEND:" + fmt(new Date(start.getTime() + 3600000)),
    "SUMMARY:" + escape(b.profile.name),
    "LOCATION:" + escape(d.venue),
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
  const url = URL.createObjectURL(
    new Blob([content], { type: "text/calendar" }),
  );
  download(url, "EventSync.ics");
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
