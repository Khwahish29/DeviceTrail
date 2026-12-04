import { useEffect, useId, useState } from "react";
import { Contract, ZeroAddress, getAddress, isAddress } from "ethers";
import { ABI, CONTRACT_ADDRESS, IPFS_UPLOADS, ROLE_NAMES } from "../config.js";
import { STAGES } from "../labels.js";
import { deviceHref } from "../router.js";
import { explainError } from "../lib/contractErrors.js";
import { sameAddress } from "../lib/partnerRules.js";
import { fingerprintOf } from "../lib/records.js";
import { addToLocalIpfs, shortCid } from "../lib/ipfs.js";
import { CheckIcon, InfoIcon, Notice, Spinner, shortHash, shortId, withArticle } from "./ui.jsx";

const STEPS = ["Confirm in your wallet", "Saving", "Done"];

// ---------- one transaction: progress, success and plain-language errors ----------

// run({ send, ctx, success }) sends one contract call with the partner's wallet and tracks it through the three steps.
// send(contract) returns the sent transaction; success is the sentence shown when it is mined.
export function useTx(wallet, onTech, onDone) {
  const [tx, setTx] = useState(null); // { step: 0 wallet | 1 saving | 2 done, id, success }
  const [message, setMessage] = useState(null);

  async function run({ send, ctx, success }) {
    setMessage(null);
    try {
      setTx({ step: 0, id: ctx.id, success });
      const sent = await send(new Contract(CONTRACT_ADDRESS, ABI, wallet.signer));
      onTech({ lastTx: sent.hash });
      setTx({ step: 1, id: ctx.id, success });
      await sent.wait();
      setTx({ step: 2, id: ctx.id, success });
      await onDone?.(ctx.id);
      return true;
    } catch (err) {
      setTx(null);
      const m = explainError(err, ctx);
      if (m.reason) onTech({ lastError: m.reason });
      setMessage(m);
      return false;
    }
  }

  return { tx, message, busy: Boolean(tx && tx.step < 2), run, clear: () => { setTx(null); setMessage(null); } };
}

export function TxProgress({ tx, message }) {
  return (
    <div aria-live="polite">
      {tx && (
        <ol className="steps" aria-label="Progress">
          {STEPS.map((label, i) => {
            const done = i < tx.step || tx.step === 2;
            return (
              <li key={label} className={done ? "done" : i === tx.step ? "active" : ""}>
                <span className="mark-dot">{done && <CheckIcon />}</span>
                {label}
                <span className="sr-only">{done ? " (done)" : i === tx.step ? " (in progress)" : ""}</span>
              </li>
            );
          })}
        </ol>
      )}
      {tx?.step === 2 && (
        <Notice kind="ok">
          <strong>Saved.</strong> {tx.success} <a href={deviceHref(tx.id)}>View the report</a>
        </Notice>
      )}
      {message && <Notice kind={message.kind}>{message.text}</Notice>}
    </div>
  );
}

// ---------- an account address typed by the partner ----------

// Checks an address as it is typed. With needsRole, also looks up the account's partner role, because
// transferCustody refuses a recipient with no role. Returns { ok, text, tone: "ok" | "problem" | "" , address }.
function useRecipient(raw, { reader, needsRole, me, selfText }) {
  const value = raw.trim();
  const valid = isAddress(value);
  const [role, setRole] = useState({ for: null, name: null });

  useEffect(() => {
    if (!valid || !reader) return;
    let live = true;
    const t = setTimeout(() => {
      reader.getRole(value)
        .then((n) => live && setRole({ for: value, name: ROLE_NAMES[Number(n)] ?? "None" }))
        .catch(() => live && setRole({ for: value, name: "Unknown" }));
    }, 250);
    return () => { live = false; clearTimeout(t); };
  }, [value, valid, reader]);

  if (!value) return { ok: false, text: null, tone: "" };
  if (!valid) return { ok: false, tone: "problem", text: "That isn’t a valid account address. It starts with 0x followed by 40 letters and digits." };
  const address = getAddress(value);
  if (address === ZeroAddress) return { ok: false, tone: "problem", text: "That address is empty (all zeros). Enter a real account address." };
  if (sameAddress(address, me)) return { ok: false, tone: "problem", text: selfText };
  const known = role.for === value ? role.name : null;
  if (needsRole) {
    if (!known) return { ok: false, tone: "", text: "Checking this account…", checking: true };
    if (known === "Unknown") return { ok: false, tone: "problem", text: "We couldn’t check this account’s role. Try again in a moment." };
    if (known === "None") return { ok: false, tone: "problem", text: "This account has no partner role, so it can’t receive devices. Check the address." };
    return { ok: true, tone: "ok", text: `This account is ${withArticle(known)}.`, address, role: known };
  }
  // Buyers and new owners need no role.
  const kind = known && known !== "None" && known !== "Unknown" ? `This account is ${withArticle(known)}.` : "This is a private account (no partner role needed).";
  return { ok: true, tone: "ok", text: known ? kind : "Looks like a valid address.", address };
}

function AddressField({ label, value, onChange, check, help, disabled }) {
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <input id={id} className={`input ${value ? "id-input has-value" : ""}`} value={value} onChange={(e) => onChange(e.target.value)} placeholder="0x…" disabled={disabled} autoComplete="off" spellCheck="false" aria-invalid={check.tone === "problem"} aria-describedby={`${id}-help`} />
      <p id={`${id}-help`} className={`help ${check.tone === "problem" ? "problem-text" : check.tone === "ok" ? "ok-text" : ""}`} aria-live="polite">
        {check.text ?? help}
      </p>
    </div>
  );
}

// ---------- the panel around every action ----------

function ActionPanel({ action, busy, canSubmit, submitLabel, onSubmit, tx, message, children, extra }) {
  const titleId = useId();
  const reasonId = useId();
  const blocked = Boolean(action.reason);
  return (
    <section className="panel action-panel" aria-labelledby={titleId}>
      <h2 id={titleId}>{action.title}</h2>
      <p className="muted">{action.description}</p>
      {blocked && (
        <p className="blocked-reason" id={reasonId}><InfoIcon /> <span>{action.reason}</span></p>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (!blocked && canSubmit && !busy) onSubmit(); }} noValidate>
        <fieldset className="plain" disabled={blocked || busy}>
          {children}
          <button className="btn" disabled={blocked || busy || !canSubmit} aria-describedby={blocked ? reasonId : undefined}>
            {busy && <Spinner />}
            {busy ? "Saving…" : submitLabel}
          </button>
        </fieldset>
        {extra}
      </form>
      <TxProgress tx={tx} message={message} />
    </section>
  );
}

// ---------- the actions ----------

const VERB = {
  handOver: "hand it over",
  status: "change its stage",
  repair: "log repairs",
  certify: "certify inspections",
  sell: "sell it",
  transferOwnership: "pass it to a new owner",
};

function HandOver({ action, device, me, reader, t }) {
  const [to, setTo] = useState("");
  const check = useRecipient(to, { reader, needsRole: true, me, selfText: "That’s your own account. Enter the next company’s address." });
  return (
    <ActionPanel action={action} busy={t.busy} tx={t.tx} message={t.message} canSubmit={check.ok} submitLabel="Hand over device"
      onSubmit={async () => {
        const ok = await t.run({
          ctx: { id: device.id, verb: VERB.handOver },
          success: `“${device.id}” is now held by ${withArticle(check.role)} (${shortId(check.address)}).`,
          send: (c) => c.transferCustody(device.id, check.address),
        });
        if (ok) setTo("");
      }}>
      <AddressField label="Recipient’s account address" value={to} onChange={setTo} check={check} disabled={t.busy}
        help="The wallet address of the company you are handing the device to. It must have a partner role." />
    </ActionPanel>
  );
}

function StatusChange({ action, device, t }) {
  return (
    <ActionPanel action={action} busy={t.busy} tx={t.tx} message={t.message} canSubmit submitLabel={action.title}
      onSubmit={() => t.run({
        ctx: { id: device.id, verb: VERB.status },
        success: `“${device.id}” is now “${STAGES[action.to]}”.`,
        send: (c) => c.updateStatus(device.id, action.to),
      })} />
  );
}

function LogRepair({ action, device, t }) {
  const id = useId();
  const [text, setText] = useState("");
  return (
    <ActionPanel action={action} busy={t.busy} tx={t.tx} message={t.message} canSubmit={text.trim().length > 0} submitLabel="Log repair"
      onSubmit={async () => {
        const ok = await t.run({
          ctx: { id: device.id, verb: VERB.repair },
          success: "The repair was added to the device’s history.",
          send: (c) => c.addRepairRecord(device.id, text.trim()),
        });
        if (ok) setText("");
      }}>
      <div className="field">
        <label htmlFor={id}>What was repaired</label>
        <textarea id={id} className="input" rows={3} maxLength={300} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Replaced battery (57Wh, original part)" aria-describedby={`${id}-help`} />
        <p id={`${id}-help`} className="help">Buyers see this text in the report. Keep it short and specific ({300 - text.length} characters left).</p>
      </div>
    </ActionPanel>
  );
}

// Waits at most `ms` for an IPFS upload, so a node that is down or far away never stalls the form.
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error("IPFS upload timed out")), ms))]);

function CertifyInspection({ action, device, reader, t, onTech }) {
  const fileId = useId();
  const cidId = useId();
  const [file, setFile] = useState(null); // { name, bytes, hash, alreadyHere }
  const [cid, setCid] = useState("");
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState(null);

  async function pick(e) {
    const f = e.target.files?.[0];
    setFile(null);
    setFileError(null);
    if (!f) return;
    try {
      // SHA-256 of the file's exact bytes as bytes32, as docs/REPAIR_INSPECTION.md specifies.
      const bytes = new Uint8Array(await f.arrayBuffer());
      const hash = fingerprintOf(bytes);
      const alreadyHere = await reader.verifyInspectionReport(device.id, hash).catch(() => false);
      setFile({ name: f.name, bytes, hash, alreadyHere });
    } catch (err) {
      setFileError("We couldn’t read this file. Choose it again.");
      onTech({ lastError: err.message });
    }
  }

  const cidText = cid.trim();
  const cidProblem = cidText.length > 100 ? "An IPFS address is at most 100 characters." : null;
  const canSubmit = Boolean(file && !file.alreadyHere && !cidProblem) && !uploading;

  async function submit() {
    let reportCid = cidText || null;
    let note = "";
    if (!reportCid && IPFS_UPLOADS) {
      setUploading(true);
      try {
        reportCid = await withTimeout(addToLocalIpfs(file.bytes, file.name), 20000);
      } catch (err) {
        note = " The file couldn’t be added to IPFS, so only its fingerprint was saved.";
        onTech({ lastError: `IPFS upload failed: ${err.message}` });
      }
      setUploading(false);
    }
    const ok = await t.run({
      ctx: { id: device.id, verb: VERB.certify },
      success: reportCid
        ? `The inspection is certified, and buyers can open the report file (IPFS ${shortCid(reportCid)}).`
        : `The inspection is certified by the report’s fingerprint.${note}`,
      send: (c) => (reportCid ? c.certifyInspectionWithReport(device.id, file.hash, reportCid) : c.certifyInspection(device.id, file.hash)),
    });
    if (ok) { setFile(null); setCid(""); }
  }

  const busy = t.busy || uploading;
  return (
    <ActionPanel action={action} busy={busy} tx={t.tx} message={t.message} canSubmit={canSubmit} submitLabel="Certify inspection" onSubmit={submit}
      extra={uploading && <p className="help working" role="status"><Spinner /> Adding the report file to IPFS…</p>}>
      <div className="field">
        <label htmlFor={fileId}>Inspection report file</label>
        {/* key resets the file input after a successful certification */}
        <input key={t.tx?.step === 2 ? "done" : "pick"} id={fileId} type="file" className="file-input" onChange={pick} aria-describedby={`${fileId}-help`} />
        <p id={`${fileId}-help`} className={`help ${fileError || file?.alreadyHere ? "problem-text" : ""}`} aria-live="polite">
          {fileError
            ? fileError
            : file?.alreadyHere
              ? "This exact report is already certified for this device. Each inspection needs its own report file."
              : file
                ? <>Fingerprint <span className="mono">{shortHash(file.hash)}</span> of “{file.name}”.</>
                : "Choose the final report. It is read in your browser to compute its fingerprint."}
        </p>
        <p className="help">
          {IPFS_UPLOADS
            ? "Only the file’s fingerprint and its IPFS address are saved in the device’s records. A copy goes to IPFS so buyers can open it."
            : "Only the file’s fingerprint is saved in the device’s records, never the file itself."}
        </p>
      </div>
      {!IPFS_UPLOADS && (
        <div className="field">
          <label htmlFor={cidId}>IPFS address of the file <span className="optional">(optional)</span></label>
          <input id={cidId} className={`input ${cidText ? "id-input has-value" : ""}`} value={cid} onChange={(e) => setCid(e.target.value)} placeholder="bafy…" autoComplete="off" spellCheck="false" aria-invalid={Boolean(cidProblem)} aria-describedby={`${cidId}-help`} />
          <p id={`${cidId}-help`} className={`help ${cidProblem ? "problem-text" : ""}`}>
            {cidProblem || "If you added this exact file to IPFS (npm run ipfs:add), paste its address so buyers can open the file from the report."}
          </p>
        </div>
      )}
    </ActionPanel>
  );
}

function SellToBuyer({ action, device, me, reader, t }) {
  const [buyer, setBuyer] = useState("");
  const check = useRecipient(buyer, { reader, needsRole: false, me, selfText: "That’s your own account. Enter the buyer’s address." });
  return (
    <ActionPanel action={action} busy={t.busy} tx={t.tx} message={t.message} canSubmit={check.ok} submitLabel="Sell to buyer"
      onSubmit={async () => {
        const ok = await t.run({
          ctx: { id: device.id, verb: VERB.sell },
          success: `“${device.id}” is sold. ${shortId(check.address)} is now its owner.`,
          send: (c) => c.sellDevice(device.id, check.address),
        });
        if (ok) setBuyer("");
      }}>
      <AddressField label="Buyer’s account address" value={buyer} onChange={setBuyer} check={check} disabled={t.busy}
        help="The buyer’s wallet address. Buyers don’t need a partner role." />
    </ActionPanel>
  );
}

function TransferOwnership({ action, device, me, reader, t }) {
  const [to, setTo] = useState("");
  const check = useRecipient(to, { reader, needsRole: false, me, selfText: "That’s your own account. Enter the new owner’s address." });
  return (
    <ActionPanel action={action} busy={t.busy} tx={t.tx} message={t.message} canSubmit={check.ok} submitLabel="Transfer ownership"
      onSubmit={async () => {
        const ok = await t.run({
          ctx: { id: device.id, verb: VERB.transferOwnership },
          success: `${shortId(check.address)} is now the owner of “${device.id}”.`,
          send: (c) => c.transferOwnership(device.id, check.address),
        });
        if (ok) setTo("");
      }}>
      <AddressField label="New owner’s account address" value={to} onChange={setTo} check={check} disabled={t.busy}
        help="The wallet address of the person or company taking over the device." />
    </ActionPanel>
  );
}

const FORMS = { handOver: HandOver, status: StatusChange, repair: LogRepair, certify: CertifyInspection, sell: SellToBuyer, transferOwnership: TransferOwnership };

// One action with its own transaction state.
export function PartnerAction({ action, device, me, reader, wallet, onTech, onDone }) {
  const t = useTx(wallet, onTech, onDone);
  const Form = FORMS[action.kind];
  return <Form action={action} device={device} me={me} reader={reader} t={t} onTech={onTech} />;
}
