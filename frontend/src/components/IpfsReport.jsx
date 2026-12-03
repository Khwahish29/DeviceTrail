import { useEffect, useState } from "react";
import { checkReportOnIpfs, ipfsLink, shortCid } from "../lib/ipfs.js";
import { CopyButton, Notice, Spinner } from "./ui.jsx";

// For an inspection whose report file is on IPFS: a link to the file, and an automatic check that the
// file really is the one the inspector certified (its SHA-256 must equal the recorded report ID).
export default function IpfsReport({ cid, reportId, onTech }) {
  const [check, setCheck] = useState({ kind: "working" }); // working | match | nomatch | unreachable
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setCheck({ kind: "working" });
    checkReportOnIpfs(cid, reportId)
      .then(({ matches }) => live && setCheck({ kind: matches ? "match" : "nomatch" }))
      .catch((err) => {
        if (!live) return;
        onTech?.({ lastError: `IPFS: ${err.name === "AbortError" ? "timed out" : err.message}` });
        setCheck({ kind: "unreachable" });
      });
    return () => { live = false; };
  }, [cid, reportId, attempt]);

  return (
    <div className="ipfs-report">
      <div className="rec-id">
        <span className="label">Report file</span>
        <a className="mono ext-link" href={ipfsLink(cid)} target="_blank" rel="noreferrer" title={cid}>
          {shortCid(cid)} on IPFS
        </a>
        <CopyButton text={cid} label="IPFS address" />
      </div>
      <div aria-live="polite">
        {check.kind === "working" && <p className="rec-meta ipfs-working"><Spinner /> Checking the file on IPFS…</p>}
        {check.kind === "match" && (
          <Notice kind="ok"><strong>Verified.</strong> The report file on IPFS matches what the inspector certified.</Notice>
        )}
        {check.kind === "nomatch" && (
          <Notice kind="err">
            <strong>The file on IPFS does not match the record.</strong> Don’t rely on it: it is not the report the inspector certified.
          </Notice>
        )}
        {check.kind === "unreachable" && (
          <Notice kind="warn">
            We couldn’t reach IPFS to check the report file right now.{" "}
            <button type="button" className="text-link no-print" onClick={() => setAttempt((n) => n + 1)}>Try again</button>
          </Notice>
        )}
      </div>
    </div>
  );
}
