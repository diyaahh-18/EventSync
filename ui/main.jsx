import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  ShieldCheck,
  ChevronDown,
  LockKeyhole,
  CalendarDays,
  Clock3,
  MapPin,
  Pencil,
  TriangleAlert,
  CheckCircle2,
  RefreshCw,
  ArrowRight,
  Layers3,
  QrCode,
  History,
  Globe,
  Mail,
  Camera,
  MessageCircle,
  Copy,
  Download,
  Check,
  Bookmark,
  Heart,
  Send,
  Ellipsis,
  ArrowUpRight,
  ScanLine,
  CalendarPlus,
  Navigation,
  X,
  Plus,
  UserRound,
  Eye,
  FileDown,
  Activity,
} from "lucide-react";
import Poster, { draw } from "./Poster";
import {
  api,
  fields,
  diff,
  val,
  stamp,
  download,
  textFor,
  calendar,
} from "./shared";
const channels = [
  "Instagram",
  "Event Website",
  "WhatsApp",
  "Email Blast",
  "Printed Poster QR",
];
const icons = [Camera, Globe, MessageCircle, Mail, QrCode];
const tabs = [
  "Review changes",
  "Poster QR & Mobile View",
  "Irys Blackboard History",
];
const tabIcons = [Layers3, QrCode, History];
const cap = (k) => k.charAt(0).toUpperCase() + k.slice(1);
const pulsePage = document.querySelector("meta[name=pulse-page]")?.content;
const useOffline =
  document.querySelector('meta[name="qr-mode"]')?.content === "offline";
const short = (hash) => "0x" + hash.slice(0, 4) + "…" + hash.slice(-4);
function Icon({ i }) {
  const Mark = icons[i];
  return (
    <span className="platform">
      <Mark />
    </span>
  );
}
function Status({ i, b }) {
  const offlineQR = useOffline && !(pulsePage && b.link === "pulse");
  const bad = i === 4 ? [] : diff(b.cards[i], b.approved);
  if (b.checks && i !== 4) {
    const { state } = window.checkSource(b, i);
    return (
      <span
        className={
          "badge " +
          (state === "Outdated"
            ? "danger"
            : state === "Verified"
              ? "ok"
              : "ledger")
        }
      >
        {state}
      </span>
    );
  }
  return (
    <span
      className={"badge " + (bad.length ? "danger" : i === 4 ? "ledger" : "ok")}
    >
      <i />
      {bad.length
        ? "Conflict: " + bad.map(cap).join(", ")
        : i === 4
          ? b.link
            ? offlineQR
              ? "Offline copy"
              : "Active"
            : "Private"
          : "Synced"}
    </span>
  );
}
function Modal({ title, children, close }) {
  const ref = useRef();
  useEffect(() => {
    const el = ref.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={ref} onCancel={close} aria-label={title}>
      <div className="flex items-center justify-between">
        <h2>{title}</h2>
        <button aria-label="Close dialog" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Edit({ b, close, save, busy }) {
  const [draft, set] = useState(b.approved),
    [reason, why] = useState(""),
    [review, confirm] = useState(false);
  const changes = diff(draft, b.approved);
  return (
    <Modal
      close={close}
      title={review ? "Confirm master record" : "Edit Master Record"}
    >
      <p className="muted my-4">
        {pulsePage && b.link === "pulse"
          ? "The event name, venue, date and time are public. Use synthetic data only."
          : review
            ? "Confirm these changes to re-lock the record in Irys Blackboard."
            : "Changing the approved details will rescan every channel. Times are in IST."}
      </p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (!review) return confirm(true);
          if (
            await save({
              action: "manage",
              details: draft,
              profile: b.profile,
              reason,
            })
          )
            close();
        }}
      >
        {review ? (
          <>
            {changes.map((k) => (
              <p key={k} className="mb-3">
                <b>{cap(k)}</b>
                <br />
                <del>{val(b.approved, k)}</del> → <ins>{val(draft, k)}</ins>
              </p>
            ))}
            <p>{reason}</p>
          </>
        ) : (
          <>
            {fields.map((k) => (
              <label key={k}>
                {cap(k)}
                <input
                  required
                  name={k}
                  type={k === "venue" ? "text" : k}
                  maxLength={60}
                  value={draft[k]}
                  onChange={(e) => set({ ...draft, [k]: e.target.value })}
                />
              </label>
            ))}
            <label>
              Reason for change (optional)
              <input
                maxLength={160}
                value={reason}
                onChange={(e) => why(e.target.value)}
              />
            </label>
          </>
        )}
        <div className="buttons mt-6">
          <button
            type="button"
            onClick={() => (review ? confirm(false) : close())}
          >
            {review ? "Back" : "Cancel"}
          </button>
          <button
            className="primary"
            disabled={busy || !changes.length || !draft.venue.trim()}
          >
            <LockKeyhole />
            {review ? "Confirm & lock" : "Review changes"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
function Compare({ b, i }) {
  const current = b.cards[i],
    approved = b.approved;
  const bad = diff(current, approved);
  return (
    <div className="compare">
      {[current, approved].map((data, j) => (
        <section key={j}>
          <h3>
            {j ? <LockKeyhole /> : <ScanLine />}
            {j ? "Approved Master" : "Detected on Channel"}
          </h3>
          <div className="code">
            {["date", "time", "venue"].map((key, n) => {
              const changed = bad.includes(key),
                Tag = changed ? (j ? "ins" : "del") : "span";
              return (
                <div
                  key={key}
                  className={changed ? (j ? "added" : "removed") : ""}
                >
                  <span>{n + 1}</span>
                  <span>{changed ? (j ? "+" : "−") : ""}</span>
                  <div>
                    {cap(key)}:{" "}
                    <Tag>
                      {(!j && b.checks?.[i]?.samples?.[key]) || val(data, key)}
                    </Tag>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
function NativePreview({ b, i }) {
  const handle =
      b.profile.organizer.toLowerCase().replace(/[^a-z0-9]/g, "") ||
      "organizer",
    text = textFor(b, i);
  if (i === 0)
    return (
      <div className="native insta">
        <Poster b={b} />
        <div className="igbody">
          <div className="flex items-center gap-2">
            <span className="igavatar">{handle[0].toUpperCase()}</span>
            <b>{handle}.official</b>
            <Ellipsis className="ml-auto" />
          </div>
          <p className="caption whitespace-pre-line">
            <b>{handle}.official</b> {text}
          </p>
          <div className="flex gap-3 mt-auto border-t border-slate-100 pt-3">
            <Heart />
            <MessageCircle />
            <Send />
            <Bookmark className="ml-auto" />
          </div>
        </div>
      </div>
    );
  if (i === 2)
    return (
      <div className="native wa">
        <div>
          <b>{b.profile.organizer}</b>
          <p className="whitespace-pre-line">{text}</p>
        </div>
      </div>
    );
  if (i === 1)
    return (
      <div className="native web">
        <div>
          <small>OFFICIAL WEBSITE</small>
          <h2>{b.profile.name}</h2>
          <p className="whitespace-pre-line">
            {text.slice(text.indexOf("\n") + 2)}
          </p>
        </div>
        <Poster b={b} />
      </div>
    );
  return (
    <div className="native email">
      <div className="border-b border-slate-200 pb-3 mb-3">
        <b>{b.profile.name} · Confirmed details</b>
        <p className="muted">From {b.profile.organizer}</p>
      </div>
      <p className="whitespace-pre-line">{text}</p>
    </div>
  );
}
function Hub({ b, save, busy, notify, copy, tools }) {
  const token = b.link,
    offlineQR = useOffline && !(pulsePage && token === "pulse"),
    url =
      pulsePage && token === "pulse"
        ? pulsePage
        : location.origin + "/live/" + token,
    qr = "/api/live/" + token + "/qr",
    d = b.approved;
  const [ask, set] = useState(false);
  return (
    <div className="hub">
      <section className="hubLeft">
        <h2>Poster QR</h2>
        {token ? (
          <>
            <div className="qrbox">
              <img
                alt="Attendee QR code"
                src={qr + ".svg"}
                width="218"
                height="218"
              />
            </div>
            <div className="buttons">
              <a
                className="primary"
                download="EventSync.svg"
                href={qr + ".svg"}
              >
                <Download />
                SVG
              </a>
              <a download="EventSync.png" href={qr}>
                <Download />
                PNG
              </a>
              <button onClick={() => tools("#qr")}>
                <FileDown />
                Print poster
              </button>
            </div>
          </>
        ) : (
          <p className="my-5">
            Private event. Only the organizer can enable an attendee link.
          </p>
        )}
        <dl className="meta">
          <div>
            <dt>{offlineQR ? "QR content" : "Target URL"}</dt>
            <dd>
              {offlineQR && token ? (
                "Event name, venue, date and time"
              ) : token ? (
                <>
                  <a href={url} target="_blank" rel="noreferrer">
                    {url}
                  </a>
                  <button aria-label="Copy live link" onClick={() => copy(url)}>
                    <Copy />
                  </button>
                </>
              ) : (
                "Disabled"
              )}
            </dd>
          </div>
          <div>
            <dt>Irys State Hash</dt>
            <dd>
              <code>{b.fingerprint}</code>
            </dd>
          </div>
          <div>
            <dt>{offlineQR ? "Updates" : "Cache Policy"}</dt>
            <dd>
              {offlineQR
                ? "Download again after changes"
                : "Real-time · No store"}
            </dd>
          </div>
        </dl>
        <p className="muted my-4">
          {offlineQR
            ? "Scan the QR with a text reader. Saved copies work offline and cannot be revoked. The page preview requires sign-in."
            : "SHA-256 of the approved Blackboard record. QR codes require an active link and a reachable host."}
        </p>
        {!["pulse", "tech"].includes(token) && !b.archived && (
          <button disabled={busy} onClick={() => set(true)}>
            {token ? "Revoke live link" : "Enable live link"}
          </button>
        )}
        {ask && (
          <Modal
            close={() => set(false)}
            title={token ? "Revoke this link?" : "Share approved details?"}
          >
            <p className="my-5">
              {token
                ? "Live links stop working. Saved offline copies cannot be revoked."
                : "Anyone with this link can read the event name, venue, date, time and approval timestamp, including future updates. Contact details, posters and history remain private."}
            </p>
            <button
              className="primary"
              disabled={busy}
              onClick={async () => {
                if (await save({ action: token ? "unshare" : "share" })) {
                  set(false);
                  notify(token ? "Link revoked" : "Live link enabled");
                }
              }}
            >
              Confirm
            </button>
          </Modal>
        )}
      </section>
      <section className="mobileView">
        <h2>Mobile View</h2>
        <div className="phone">
          <div className="phoneLogo">
            <img width="20" height="20" alt="" src="/eventsync.svg" />
            EventSync
          </div>
          <p className="mt-6 font-semibold">{b.profile.name}</p>
          {fields.map((k) => (
            <div className="phoneFact" key={k}>
              <small>{cap(k)}</small>
              <b>{val(d, k)}</b>
            </div>
          ))}
          <span className="badge ledger">
            <ShieldCheck />
            Verified via Irys Blackboard
          </span>
          <div className="buttons mt-7">
            <a
              href={
                "https://www.google.com/maps/search/?api=1&query=" +
                encodeURIComponent(d.venue)
              }
              target="_blank"
              rel="noreferrer"
            >
              <MapPin />
              Maps
            </a>
            <button onClick={() => calendar(b)}>
              <CalendarPlus />
              Calendar
            </button>
          </div>
        </div>
        {token && (
          <a
            className="attendeeLink"
            href={url}
            target="_blank"
            rel="noreferrer"
          >
            {offlineQR ? "Preview attendee page" : "Open attendee page"}{" "}
            <ArrowUpRight />
          </a>
        )}
      </section>
    </div>
  );
}
function Audit({ b, refresh }) {
  const [message, set] = useState(""),
    [result, report] = useState(null);
  const checkVersion = useRef(0);
  let previous;
  const rows = [];
  for (const e of b.events.filter((e) =>
    ["original", "approval"].includes(e.kind),
  )) {
    const changed = previous ? diff(previous, e.details) : fields;
    for (const k of changed.length ? changed : ["profile"]) {
      rows.unshift(
        <tr key={e.entryId + k}>
          <td data-label="Timestamp">
            <time>{stamp(e.at)}</time>
          </td>
          <td data-label="Field">
            <b>{cap(k)}</b>
            <small>
              {e.actor || e.source}
              {e.reason ? " · " + e.reason : ""}
            </small>
          </td>
          <td data-label="Previous">
            {previous && k !== "profile" ? val(previous, k) : "—"}
          </td>
          <td data-label="Approved">
            {k === "profile" ? e.profile?.name : val(e.details, k)}
          </td>
          <td data-label="Irys hash">
            <details>
              <summary>{short(e.hash)}</summary>
              <code>{e.hash}</code>
              <small>Entry {e.entryId}</small>
            </details>
          </td>
        </tr>,
      );
    }
    previous = e.details;
  }
  async function check() {
    const request = ++checkVersion.current;
    const fresh = await refresh();
    if (!fresh || request !== checkVersion.current) return;
    const hits = window.findFields(message, fresh);
    let cursor = 0;
    const parts = [];
    for (const h of hits) {
      parts.push(message.slice(cursor, h.start));
      parts.push(
        h.match ? (
          h.raw
        ) : (
          <React.Fragment key={h.start}>
            <del>{h.raw}</del> <ins>{val(fresh.approved, h.key)}</ins>
          </React.Fragment>
        ),
      );
      cursor = h.end;
    }
    parts.push(message.slice(cursor));
    const missing = fields.filter((k) => !hits.some((h) => h.key === k));
    report(
      <div className="report">
        <b>{hits.filter((h) => !h.match).length} conflicts detected</b>
        <p className="whitespace-pre-wrap my-2">{parts}</p>
        {missing.length > 0 && <p>Not detected: {missing.join(", ")}</p>}
      </div>,
    );
  }
  return (
    <div className="audit">
      <section>
        <h2>Verify Resurfaced Invite</h2>
        <textarea
          rows={4}
          maxLength={8000}
          aria-label="Old invitation"
          placeholder="Join us at Room 102 on Oct 24, 2026 at 17:00 IST…"
          value={message}
          onChange={(e) => {
            checkVersion.current++;
            set(e.target.value);
            report(null);
          }}
        />
        <button className="primary" disabled={!message.trim()} onClick={check}>
          <ScanLine />
          Compare Against Approved Record
        </button>
        {result}
      </section>
      <section>
        <div className="tableTitle">
          <h2>Approved Changelog</h2>
          <span className="badge ledger">
            <ShieldCheck />
            Irys Blackboard
          </span>
        </div>
        <div className="tableWrap">
          <table className="timeline">
            <thead>
              <tr>
                {[
                  "Timestamp",
                  "Field Changed",
                  "Previous Value",
                  "Approved Value",
                  "Irys Record Hash",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>{rows}</tbody>
          </table>
        </div>
        <p className="muted mt-4">
          Record hashes are computed from Blackboard approvals. This local MCP
          returns entry IDs without network transaction hashes.
        </p>
      </section>
    </div>
  );
}
function App() {
  const [event, choose] = useState(
      sessionStorage.getItem("selectedEvent") ?? "tech",
    ),
    [b, update] = useState(null),
    [list, options] = useState([]),
    [user, account] = useState(null),
    [tab, view] = useState(0),
    [index, select] = useState(0),
    [busy, working] = useState(false),
    [error, fail] = useState(""),
    [message, say] = useState(""),
    [modal, open] = useState(""),
    [menu, show] = useState(false);
  const [copied, copiedAt] = useState(null);
  const copyTimer = useRef();
  const timer = useRef(),
    version = useRef(0),
    inspector = useRef();
  useEffect(() => {
    if (!b) return;
    const check = () => {
      if (!document.hidden && !busy && !modal) refresh();
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [b, busy, modal, event]);
  const query = event ? "?event=" + encodeURIComponent(event) : "";
  function notify(text) {
    clearTimeout(timer.current);
    say(text);
    timer.current = setTimeout(() => say(""), 3400);
  }
  function switchEvent(id) {
    ++version.current;
    sessionStorage.setItem("selectedEvent", id);
    choose(id);
    select(0);
    view(0);
    update(null);
    show(false);
  }
  async function refresh() {
    const v = ++version.current;
    try {
      const data = await api("/api/workspace" + query);
      if (v !== version.current) return null;
      update(data);
      fail("");
      return data;
    } catch (e) {
      if (v === version.current) {
        fail(e.message);
        if (event !== "tech" && e.message === "Event unavailable")
          switchEvent("tech");
      }
      return null;
    }
  }
  useEffect(() => {
    refresh();
  }, [event]);
  useEffect(() => {
    let timeout;
    const hosted = document.documentElement.hasAttribute("data-hosted");
    api("/api/account")
      .then(async (u) => {
        const events = hosted && !u.username ? [] : await api("/api/events");
        if (hosted)
          events.unshift({ id: "pulse", demo: true, name: "Pulse Fest ’26" });
        return [events, u];
      })
      .then(([events, u]) => {
        options(events);
        account(u.username);
        if (u.username)
          timeout = setTimeout(
            () => location.reload(),
            Math.max(1000, u.expires - Date.now() + 150),
          );
      })
      .catch((e) => fail(e.message));
    const bus =
      typeof BroadcastChannel !== "undefined"
        ? new BroadcastChannel("eventsync-account")
        : null;
    if (bus)
      bus.onmessage = () => {
        sessionStorage.clear();
        location.reload();
      };
    const restore = (e) => {
      if (e.persisted) location.reload();
    };
    window.addEventListener("pageshow", restore);
    return () => {
      bus?.close();
      clearTimeout(timeout);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  async function save(cmd) {
    working(true);
    try {
      const saved = await api("/api" + query, {
        ...cmd,
        id: b.id,
        revision: b.revision,
      });
      const next = await refresh();
      if (!next) throw Error("Refresh to verify the saved record.");
      notify(
        saved.publicPending
          ? "Saved locally. Check the public page before sharing."
          : cmd.action === "fix"
            ? "Channel marked as synced"
            : cmd.action === "all"
              ? "Local copies synced"
              : "Master record saved",
      );
      return true;
    } catch (e) {
      await refresh();
      open("");
      notify(e.message);
      return false;
    } finally {
      working(false);
    }
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      notify("Copied!");
    } catch {
      notify("Clipboard access blocked. Check your browser settings.");
    }
  }
  async function output(asset) {
    const next = await refresh();
    if (!next || next.revision !== b.revision || next.id !== b.id)
      return notify("Review the latest approval before exporting.");
    if (!asset) {
      try {
        await navigator.clipboard.writeText(textFor(b, index));
        copiedAt(index);
        clearTimeout(copyTimer.current);
        copyTimer.current = setTimeout(() => copiedAt(null), 2400);
      } catch {
        notify("Enable clipboard access to copy.");
      }
      return;
    }
    if (index === 0) {
      const canvas = document.createElement("canvas");
      draw(canvas, b);
      download(canvas.toDataURL(), "EventSync-Instagram.png");
    } else {
      const text = textFor(b, index),
        url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
      download(url, channels[index] + ".txt");
      setTimeout(() => URL.revokeObjectURL(url), 30000);
    }
    notify("Download ready");
  }
  function tools(action = "") {
    sessionStorage.setItem("selectedEvent", event);
    location.href = "/checker" + action;
  }
  const amount = b?.cards.filter((c) => diff(c, b.approved).length).length;
  const matched = b?.cards.filter(
    (_, i) => window.checkSource(b, i).state === "Verified",
  ).length;
  const active = b && !error;
  const today = b
    ? new Date(b.approved.date + "T" + b.approved.time + ":00+05:30") -
      Date.now()
    : 0;
  return (
    <>
      <header>
        <div className="bar">
          <strong>
            <img src="/eventsync.svg" width="23" height="23" alt="" />
            EventSync
          </strong>
          <span className="slash">/</span>
          <div className="picker">
            <select
              aria-label="Active event"
              disabled={busy}
              value={event}
              onChange={(e) =>
                e.target.value === "+"
                  ? tools("#create")
                  : switchEvent(e.target.value)
              }
            >
              <option value="tech">TechSpark Summit 2026</option>
              {list.map((l) => (
                <option key={l.id} value={l.demo ? "" : l.id}>
                  {l.name}
                  {l.archived ? " · Archived" : ""}
                </option>
              ))}
              <option value="+">＋ Create Event</option>
            </select>
            <ChevronDown />
          </div>
          <button
            className="state badge ledger"
            onClick={() => view(2)}
            title={b?.fingerprint}
          >
            <ShieldCheck />
            {active ? (
              <>
                <span>Irys Ledger:</span> {short(b.fingerprint)} · Locked
              </>
            ) : error ? (
              "Offline"
            ) : (
              "Reading…"
            )}
          </button>
          <button
            className="edit primary"
            disabled={!active || busy || b.archived}
            onClick={() => open("edit")}
          >
            <Pencil />
            Edit Master
          </button>
          <div className="relative">
            <button
              className="plain more"
              aria-label="Account and tools"
              aria-expanded={menu}
              onClick={() => show(!menu)}
            >
              <Ellipsis />
            </button>
            {menu && (
              <div
                className="menu panel"
                onKeyDown={(e) => {
                  if (e.key === "Escape") show(false);
                }}
              >
                <button onClick={() => tools("#account")}>
                  <UserRound />
                  {user ? "Account · " + user : "Sign in"}
                </button>
                <button onClick={() => tools("#create")}>
                  <Plus />
                  Create event
                </button>
                <button onClick={() => tools()}>
                  <ScanLine />
                  Poster & message checker
                </button>
                <button onClick={() => tools("#demo")}>
                  <Activity />
                  30s judge demo
                </button>
                <button disabled={b?.archived} onClick={() => tools("#pack")}>
                  <FileDown />
                  {b?.checks ? "Fix All" : "Correction pack"}
                </button>
                <a href="/organizer">
                  <Layers3 />
                  Organizer dashboard
                </a>
              </div>
            )}
          </div>
        </div>

        {b && (
          <section className="master">
            <div className="facts">
              {["date", "time", "venue"].map((k) => (
                <div key={k}>
                  <small>{k}</small>
                  <b>{val(b.approved, k)}</b>
                </div>
              ))}
            </div>
            <span
              aria-live="polite"
              className={
                "badge " + (amount ? "danger" : matched === 4 ? "ok" : "ledger")
              }
            >
              {amount ? (
                <TriangleAlert />
              ) : matched === 4 ? (
                <CheckCircle2 />
              ) : (
                <ScanLine />
              )}
              {amount
                ? amount +
                  " conflict" +
                  (amount === 1 ? " requires" : "s require") +
                  " attention"
                : b.checks
                  ? matched + " of 4 verified"
                  : b.link
                    ? "All 5 channels verified"
                    : "All 4 channels verified · QR private"}
            </span>
          </section>
        )}
        <nav aria-label="Workspace views">
          {tabs.map((label, n) => {
            const Mark = tabIcons[n];
            return (
              <button
                key={n}
                aria-current={tab === n ? "page" : undefined}
                onClick={() => {
                  view(n);
                  show(false);
                  window.scrollTo(0, 0);
                }}
              >
                <Mark />
                <span className="navFull">{label}</span>
                <span className="navShort">
                  {["Review", "Poster QR", "History"][n]}
                </span>
              </button>
            );
          })}
        </nav>
      </header>
      {!b ? (
        <main className="p-8">
          {error || "Reading approved details…"}
          {error && <button onClick={refresh}>Retry</button>}
        </main>
      ) : (
        <main onClick={() => show(false)}>
          {error && (
            <div className="danger p-3" role="alert">
              {error} · Last known data <button onClick={refresh}>Retry</button>
            </div>
          )}
          {amount > 0 && today > 0 && today < 86400000 && (
            <p className="danger p-3">
              Starts within 24 hours · Review outdated announcements now.
            </p>
          )}
          {tab === 0 ? (
            <div className="workspace">
              <aside>
                <div className="sectionTitle">
                  <small>Channel Index</small>
                  <button
                    disabled={busy}
                    className="plain"
                    onClick={async () => {
                      working(true);
                      if (await refresh()) notify("Channels rescanned");
                      working(false);
                    }}
                  >
                    <RefreshCw className={busy ? "animate-spin" : ""} />
                    Rescan
                  </button>
                </div>
                <div className="channelList">
                  {[0, 2, 1, 3, 4].map((i) => (
                    <button
                      key={i}
                      className="channel"
                      aria-pressed={index === i}
                      onClick={() => {
                        if (i === 4) {
                          view(1);
                          window.scrollTo(0, 0);
                          return;
                        }
                        select(i);
                        if (innerWidth <= 800)
                          inspector.current.scrollIntoView({ block: "start" });
                      }}
                    >
                      <Icon i={i} />
                      <b>{channels[i]}</b>
                      <Status i={i} b={b} />
                    </button>
                  ))}
                </div>
                <div className="sideActions">
                  <button
                    className="plain"
                    disabled={b?.archived}
                    onClick={() => tools("#pack")}
                  >
                    <FileDown />
                    {b?.checks ? "Fix All" : "Correction pack"}
                  </button>
                  <button className="plain" onClick={() => tools()}>
                    <ScanLine />
                    Scan poster
                  </button>
                </div>
              </aside>
              <section ref={inspector} className="inspector">
                <div className="inspectHead">
                  <div>
                    <h1>{channels[index]}</h1>
                    <time>
                      {b.checks
                        ? b.checks[index]
                          ? "Checked · " + stamp(b.checks[index].at)
                          : "No source checked"
                        : "Last scan · " + stamp(b.checked)}
                    </time>
                  </div>
                  <div className="buttons actions">
                    <button onClick={() => output(false)}>
                      {copied === index ? (
                        <>
                          <Check />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy />
                          Copy Fixed Text
                        </>
                      )}
                    </button>
                    <button onClick={() => output(true)}>
                      <Download />
                      Download Asset
                    </button>
                    {b.checks ? (
                      <button
                        className="sync primary"
                        disabled={b.archived}
                        onClick={() => tools("#check" + index)}
                      >
                        Check source
                      </button>
                    ) : (
                      <button
                        className="sync primary"
                        disabled={
                          busy ||
                          b.archived ||
                          !diff(b.cards[index], b.approved).length
                        }
                        onClick={() => save({ action: "fix", index })}
                      >
                        <Check />
                        {diff(b.cards[index], b.approved).length
                          ? "Mark Resolved"
                          : "Resolved"}
                      </button>
                    )}
                  </div>
                </div>
                <Compare b={b} i={index} />
                <div className="preview">
                  <div className="previewTitle">
                    <h2>Channel Preview</h2>
                    <span>Corrected copy</span>
                  </div>
                  <NativePreview b={b} i={index} />
                </div>
              </section>
            </div>
          ) : tab === 1 ? (
            <Hub
              tools={tools}
              b={b}
              save={save}
              busy={busy}
              notify={notify}
              copy={copy}
            />
          ) : (
            <Audit key={event} b={b} refresh={refresh} />
          )}
          <footer>
            <span>
              {event === "tech" || !event
                ? "Synthetic demo"
                : b.link
                  ? "Private workspace · Live link enabled"
                  : "Private event"}{" "}
              · Local channel copies only
            </span>
            <a href="/checker">Event dashboard</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a href="/contact">Contact</a>
          </footer>
          {modal === "edit" && (
            <Edit b={b} save={save} busy={busy} close={() => open("")} />
          )}
        </main>
      )}
      {message && (
        <div className="toast" role="status">
          {message}
        </div>
      )}
    </>
  );
}
class Boundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <main className="shell panel mt-8 p-8">
        Workspace unavailable. <a href="/">Reload EventSync</a>
      </main>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")).render(
  <Boundary>
    <App />
  </Boundary>,
);
