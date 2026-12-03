import { FLAG_WARNINGS, HOLDER_FALLBACK, OWNER_LABEL, STAGES, STAGE_TONE } from "../labels.js";
import { AlertIcon, CheckIcon, ClockIcon, CopyButton, DotIcon, OkIcon, article, formatWhen, shortHash, shortId, whenText } from "./ui.jsx";
import { Mark } from "./Brand.jsx";
import IpfsReport from "./IpfsReport.jsx";

// 1st 2nd 3rd 4th ... 11th 12th 13th ... 21st
const ordinal = (n) => {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
};

function StatusBadge({ status }) {
  const tone = STAGE_TONE[status];
  const Icon = tone === "ok" ? OkIcon : tone === "warn" ? ClockIcon : DotIcon;
  return <span className={`status ${tone}`}><Icon /> {STAGES[status]}</span>;
}

// Shown first when a device is recalled or flagged. role="alert" so a screen reader announces it with the page.
function FlagWarning({ flag }) {
  const w = FLAG_WARNINGS[flag.kind];
  if (!w) return null;
  return (
    <div className="flag-warning" role="alert">
      <span className="flag-icon"><AlertIcon /></span>
      <div className="flag-body">
        <strong className="flag-title">Warning: {w.title}</strong>
        <p>{w.advice}</p>
        {flag.reason && <p className="flag-reason"><span className="label">Reason</span> {flag.reason}</p>}
        <p className="flag-meta">Raised by the {w.who} · {whenText(flag.when)}</p>
      </div>
    </div>
  );
}

function Track({ current }) {
  return (
    <ol className="track" aria-label="Where this device is in its journey">
      {STAGES.map((label, i) => {
        const state = i < current ? "done" : i === current ? "current" : "upcoming";
        return (
          <li key={label} className={`stage ${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="node">{state === "done" && <CheckIcon />}</span>
            <span className="stage-label">
              {label}
              <span className="sr-only"> ({state === "done" ? "completed" : state === "current" ? "current stage" : "not reached yet"})</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

// One part of the report. It shows its own skeleton or error, so one failing part never hides the rest.
// part = { state: "loading" | "ready" | "error", data, retry }
function Part({ id, title, part, empty, children }) {
  return (
    <section className="report-section" aria-labelledby={id}>
      <h2 id={id} className="section-label">{title}</h2>
      {part.state === "loading" && (
        <div className="part-skeleton skeleton" aria-hidden="true">
          <div className="bar" style={{ width: "70%" }} />
          <div className="bar" style={{ width: "45%" }} />
        </div>
      )}
      {part.state === "loading" && <span className="sr-only">Loading</span>}
      {part.state === "error" && (
        <p className="part-error">
          <AlertIcon /> We couldn’t load this part of the report.{" "}
          <button className="text-link no-print" onClick={part.retry}>Try again</button>
        </p>
      )}
      {part.state === "ready" && (part.data.length === 0 ? <p className="muted">{empty}</p> : children(part.data))}
    </section>
  );
}

// One layout for real reports and the sample on the home page, so the sample is honest about what you get.
// `check` and `share` are the "Check a report" and "Share this report" contents, supplied by the caller because they need the device ID.
// `device.flag` is optional: { kind, reason, when } when the device is recalled or flagged.
// `owners` is optional: the Owners part appears only when it is given and the device has been sold to a buyer.
export default function ReportView({ device, sample = false, repairs, inspections, history, owners, check, share, onTech }) {
  // The sample sits inside the home page, which already has its own h1. Ids are prefixed to stay unique there.
  const Title = sample ? "h3" : "h1";
  const p = sample ? "s-" : "";
  return (
    <article className={`report ${sample ? "is-sample" : ""}`} aria-label={sample ? "Sample device report" : `Device report for ${device.id}`}>
      {sample && <div className="sample-strip">Sample report. This is not a real device.</div>}
      <header className="report-head">
        <div className="report-brand"><Mark size={20} /> <span>Device report</span></div>
        <div className="report-checked">
          <span className="label">Report checked</span>
          <span>{sample ? "Date and time of your check" : formatWhen(device.checkedAt)}</span>
        </div>
      </header>

      {device.flag && <FlagWarning flag={device.flag} />}

      <div className="report-title">
        <Title className="report-model">{device.model}</Title>
        <div className="report-id">
          <span className="label">Device ID</span>
          <span className="mono">{device.id}</span>
          {!sample && <CopyButton text={device.id} label="device ID" />}
        </div>
        <StatusBadge status={device.status} />
      </div>

      <section className="report-section" aria-labelledby={`${p}journey`}>
        <h2 id={`${p}journey`} className="section-label">Journey so far</h2>
        <Track current={device.status} />
      </section>

      <section className="report-section" aria-labelledby={`${p}held`}>
        <h2 id={`${p}held`} className="section-label">{device.owner ? "Owned by" : "Currently held by"}</h2>
        <div className="held">
          <span className="held-role">
            {device.holderRole && device.holderRole !== "None" ? device.holderRole : device.owner ? OWNER_LABEL : HOLDER_FALLBACK}
          </span>
          <span className="mono" title={sample ? undefined : device.holder}>{shortId(device.holder)}</span>
          {!sample && <CopyButton text={device.holder} label={device.owner ? "owner ID" : "holder ID"} />}
        </div>
      </section>

      {owners && device.owner && (
        <Part id={`${p}owners`} title="Owners" part={owners} empty="No owners recorded yet.">
          {(list) => (
            <ol className="records">
              {list.map((o, i) => (
                <li key={`${o.owner}-${i}`}>
                  <div className="rec-title">
                    {ordinal(i + 1)} owner{o.current ? " (current)" : ""}: {o.ownerType.charAt(0).toUpperCase() + o.ownerType.slice(1)}
                  </div>
                  <div className="rec-meta">
                    {o.firstSale ? `Bought from ${article(o.fromType)}` : "Received from the previous owner"} · {whenText(o.when)}
                  </div>
                  <div className="rec-id">
                    <span className="label">Owner ID</span>
                    <span className="mono" title={o.owner}>{shortId(o.owner)}</span>
                    <CopyButton text={o.owner} label="owner ID" />
                  </div>
                </li>
              ))}
            </ol>
          )}
        </Part>
      )}

      <Part id={`${p}repairs`} title="Repairs" part={repairs} empty="No repairs recorded.">
        {(list) => (
          <ul className="records">
            {list.map((r, i) => (
              <li key={i}>
                <div className="rec-title">{r.description}</div>
                <div className="rec-meta">Done by {article(r.company)} · {whenText(r.when)}</div>
              </li>
            ))}
          </ul>
        )}
      </Part>

      <Part id={`${p}inspections`} title="Inspections" part={inspections} empty="Not inspected yet.">
        {(list) => (
          <ul className="records">
            {list.map((r, i) => (
              <li key={i}>
                <div className="rec-title">Certified by {article(r.company)}</div>
                <div className="rec-meta">{whenText(r.when)}</div>
                <div className="rec-id">
                  <span className="label">Report ID</span>
                  <span className="mono" title={sample ? undefined : r.reportId}>{shortHash(r.reportId)}</span>
                  {!sample && <CopyButton text={r.reportId} label="report ID" />}
                </div>
                {!sample && r.cid && <IpfsReport cid={r.cid} reportId={r.reportId} onTech={onTech} />}
              </li>
            ))}
          </ul>
        )}
      </Part>

      <section className="report-section" aria-labelledby={`${p}check`}>
        <h2 id={`${p}check`} className="section-label">Check a report</h2>
        {check}
      </section>

      <Part id={`${p}history`} title="History" part={history} empty="No history recorded yet.">
        {(list) => (
          <ol className="history">
            {list.map((ev) => (
              <li key={ev.key}>
                <div className="h-title">{ev.title}</div>
                {ev.detail && <div className="h-detail">{ev.detail}</div>}
                {ev.when && <div className="h-when">{whenText(ev.when)}</div>}
              </li>
            ))}
          </ol>
        )}
      </Part>

      <section className="report-section" aria-labelledby={`${p}share`}>
        <h2 id={`${p}share`} className="section-label">Share this report</h2>
        {share}
      </section>

      <footer className="report-foot">This report shows the latest recorded information for this device.</footer>
    </article>
  );
}
