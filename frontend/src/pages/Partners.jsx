import { useCallback, useId, useMemo, useState } from "react";
import { Contract, ZeroAddress } from "ethers";
import { ABI, CONTRACT_ADDRESS, NETWORK_NAME, ROLE_NAMES } from "../config.js";
import { HOLDER_FALLBACK, OWNER_LABEL, STAGES, STAGE_TONE } from "../labels.js";
import { deviceHref } from "../router.js";
import { revertReason } from "../lib/contractErrors.js";
import { ROLE_SUMMARY, actionsFor, sameAddress } from "../lib/partnerRules.js";
import { PartnerAction, TxProgress, useTx } from "../components/PartnerActions.jsx";
import { Notice, Spinner, shortId, withArticle } from "../components/ui.jsx";

// The QR generator accepts only these characters, so IDs that use anything else could never get a QR code.
const VALID_ID = /^[A-Za-z0-9._-]{1,64}$/;

const ID_RULES = "Use only letters, digits, “.”, “_” or “-” (up to 64 characters), so the ID works in a QR code.";

const isRole = (role) => Boolean(role) && role !== "None" && role !== "Unknown";

// Reads one device through the partner's wallet, so the result is up to date right after their own transaction.
async function loadDevice(reader, id) {
  const p = await reader.getProduct(id);
  const [holderRole, owner, inspected] = await Promise.all([
    reader.getRole(p.currentCustodian).then((n) => ROLE_NAMES[Number(n)]).catch(() => null),
    // getOwner and isInspected are missing on contracts deployed before those modules.
    reader.getOwner(id).catch(() => ZeroAddress),
    reader.isInspected(id).catch(() => false),
  ]);
  return { id, model: p.model, holder: p.currentCustodian, holderRole, status: Number(p.status), owner: owner === ZeroAddress ? null : owner, inspected };
}

function holderText(d, me) {
  if (sameAddress(d.holder, me)) return "You";
  if (d.owner && sameAddress(d.owner, d.holder)) return isRole(d.holderRole) ? `${withArticle(d.holderRole)} (owner)` : OWNER_LABEL;
  if (isRole(d.holderRole)) return withArticle(d.holderRole).replace(/^a/, "A");
  return HOLDER_FALLBACK;
}

// ---------- the shared device field ----------

function DevicePanel({ input, setInput, device, onLookUp, me }) {
  const fieldId = useId();
  const id = input.trim();
  const idProblem = id !== "" && !VALID_ID.test(id);
  const loading = device.state === "loading";
  const d = device.data;
  return (
    <section className="panel" aria-labelledby="device-title">
      <h2 id="device-title">Device</h2>
      <p className="muted">Enter a device ID to see where it is and what you can do with it.</p>
      <form onSubmit={(e) => { e.preventDefault(); if (VALID_ID.test(id)) onLookUp(id); }} noValidate>
        <div className="field">
          <label htmlFor={fieldId}>Device ID</label>
          <div className="lookup-row">
            <input id={fieldId} className="input id-input has-value" value={input} onChange={(e) => setInput(e.target.value)} placeholder="e.g. SN-1001" autoComplete="off" spellCheck="false" aria-invalid={idProblem} aria-describedby={`${fieldId}-help`} />
            <button className="btn secondary" disabled={!VALID_ID.test(id) || loading}>
              {loading && <Spinner />}
              {loading ? "Looking up…" : "Look up"}
            </button>
          </div>
          <p id={`${fieldId}-help`} className={`help ${idProblem ? "problem-text" : ""}`}>{idProblem ? ID_RULES : "The ID printed on the device label or QR code."}</p>
        </div>
      </form>

      <div aria-live="polite">
        {device.state === "missing" && <Notice kind="warn">There is no device with the ID “{device.id}”. Check the ID for typos.</Notice>}
        {device.state === "error" && <Notice kind="err">We couldn’t read this device. Please try again. If it keeps happening, see Technical details at the bottom of the page.</Notice>}
        {d && (
          <dl className={`device-facts ${loading ? "refreshing" : ""}`} aria-busy={loading}>
            <div><dt>Device ID</dt><dd className="mono">{d.id}</dd></div>
            <div><dt>Model</dt><dd>{d.model || "Not given"}</dd></div>
            <div><dt>Stage</dt><dd><span className={`badge ${STAGE_TONE[d.status] ?? ""}`}>{STAGES[d.status] ?? "Unknown"}</span></dd></div>
            <div><dt>Held by</dt><dd>{holderText(d, me)} <span className="mono muted" title={d.holder}>{shortId(d.holder)}</span></dd></div>
            {d.owner && <div><dt>Owner</dt><dd>{sameAddress(d.owner, me) ? "You" : OWNER_LABEL} <span className="mono muted" title={d.owner}>{shortId(d.owner)}</span></dd></div>}
            <div className="facts-link"><dt className="sr-only">Report</dt><dd><a href={deviceHref(d.id)}>View the report</a></dd></div>
          </dl>
        )}
      </div>
    </section>
  );
}

// ---------- register a new device (Manufacturer) ----------

function RegisterPanel({ wallet, wrongNetwork, onTech, onRegistered }) {
  const idField = useId();
  const modelField = useId();
  const [deviceId, setDeviceId] = useState("");
  const [model, setModel] = useState("");
  const t = useTx(wallet, onTech, onRegistered);

  const idOk = VALID_ID.test(deviceId.trim());
  const idProblem = deviceId.trim() !== "" && !idOk;
  const ready = idOk && model.trim();

  async function submit(e) {
    e.preventDefault();
    if (!ready || t.busy) return;
    const id = deviceId.trim();
    const ok = await t.run({
      ctx: { id, verb: "register devices" },
      success: `“${id}” is registered, and you are its first holder.`,
      send: (c) => c.registerProduct(id, model.trim()),
    });
    if (ok) { setDeviceId(""); setModel(""); }
  }

  return (
    <section className="panel" aria-labelledby="reg-title">
      <h2 id="reg-title">Register a new device</h2>
      <p className="muted">Registers a device so buyers can check it. You become its first holder.</p>
      <form onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor={idField}>Device ID</label>
          <input id={idField} className="input id-input has-value" value={deviceId} onChange={(e) => setDeviceId(e.target.value)} placeholder="e.g. SN-1001" disabled={t.busy} autoComplete="off" spellCheck="false" aria-invalid={idProblem} aria-describedby={`${idField}-help`} />
          <p id={`${idField}-help`} className={`help ${idProblem ? "problem-text" : ""}`}>
            {idProblem ? ID_RULES : "Must be unique. Letters, digits, “.”, “_” and “-” only, so it works in a QR code. It cannot be changed later."}
          </p>
        </div>
        <div className="field">
          <label htmlFor={modelField}>Model</label>
          <input id={modelField} className="input" value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. Laptop 14-inch, 16 GB" disabled={t.busy} autoComplete="off" />
          <p className="help">The name buyers will see at the top of the report.</p>
        </div>
        <button className="btn" disabled={!ready || t.busy || wrongNetwork}>
          {t.busy && <Spinner />}
          {t.busy ? "Saving…" : "Register device"}
        </button>
      </form>
      <TxProgress tx={t.tx} message={t.message} />
    </section>
  );
}

// ---------- the page ----------

export default function Partners({ wallet, wrongNetwork, connecting, connectError, onSignIn, onSwitchNetwork, onTech }) {
  const [input, setInput] = useState("");
  const [device, setDevice] = useState({ state: "idle", data: null }); // idle | loading | ready | missing | error

  const me = wallet?.address;
  const role = wallet?.role;
  // Reads go through the wallet's own connection, so they see a partner's transaction as soon as it is mined.
  const reader = useMemo(() => (wallet ? new Contract(CONTRACT_ADDRESS, ABI, wallet.signer.provider) : null), [wallet]);

  // quiet: keep the current facts on screen while refreshing after an action.
  const lookUp = useCallback(async (id, { quiet = false } = {}) => {
    if (!reader) return;
    setDevice((d) => ({ state: "loading", id, data: quiet && d.data?.id === id ? d.data : null }));
    try {
      setDevice({ state: "ready", id, data: await loadDevice(reader, id) });
    } catch (err) {
      const reason = revertReason(err);
      if (/Product not found/.test(reason)) setDevice({ state: "missing", id, data: null });
      else {
        onTech({ lastError: `Could not read device ${id}: ${reason}` });
        setDevice({ state: "error", id, data: null });
      }
    }
  }, [reader, onTech]);

  const refresh = useCallback((id) => lookUp(id, { quiet: true }), [lookUp]);
  const onRegistered = useCallback((id) => { setInput(id); return lookUp(id); }, [lookUp]);

  const d = device.data;
  const actions = d && wallet ? actionsFor(d, me, role) : [];
  const ready = wallet && !wrongNetwork;

  let lede = "Partner companies sign in here to register devices and record each step of a device’s journey. Partner accounts only.";
  if (wallet && wrongNetwork) lede = `You’re signed in. Switch your wallet to the ${NETWORK_NAME} to continue.`;
  else if (wallet && isRole(role)) lede = `You’re signed in as ${withArticle(role)}. ${ROLE_SUMMARY[role] ?? ""}`;
  else if (wallet && role === "None") lede = "You’re signed in, but this account has no partner role. If you own a device, you can pass it to a new owner here.";
  else if (wallet) lede = "You’re signed in, but we couldn’t read this account’s partner role.";

  return (
    <div className="container page-partners">
      <div className="partners-head">
        <h1>For partners</h1>
        <p className="lede">{lede}</p>
      </div>

      {connectError && <Notice kind="err" role="alert">{connectError}</Notice>}

      {!wallet && (
        <section className="panel" aria-labelledby="signin-title">
          <h2 id="signin-title">Partner sign in</h2>
          <p>Sign in with your partner account to register devices, hand them over and record repairs, inspections and sales. You will be asked to approve in your wallet. Signing in does not cost anything.</p>
          <button className="btn" onClick={onSignIn} disabled={connecting}>
            {connecting && <Spinner />}
            {connecting ? "Signing in…" : "Sign in with your wallet"}
          </button>
        </section>
      )}

      {wallet && wrongNetwork && (
        <Notice kind="warn" role="alert">
          Your wallet is connected to a different network than DeviceTrail uses ({NETWORK_NAME}).
          <div><button className="btn secondary sm" onClick={onSwitchNetwork}>Switch network</button></div>
        </Notice>
      )}

      {ready && !isRole(role) && (
        <section className="panel" aria-labelledby="role-title">
          <h2 id="role-title">{role === "None" ? "No partner role yet" : "We couldn’t read your role"}</h2>
          <p>
            {role === "None"
              ? "Partner companies (manufacturers, distributors, refurbishers, inspectors and retailers) need a role to change device records."
              : "The records service may be unreachable. Sign in again in a moment."}{" "}
            Need a role? Ask the DeviceTrail administrator to assign one to your account <span className="mono">{shortId(me)}</span>.
          </p>
        </section>
      )}

      {ready && (
        <>
          <DevicePanel input={input} setInput={setInput} device={device} onLookUp={lookUp} me={me} />

          {d && actions.length > 0 && (
            <div className="action-list" aria-label={`What you can do with ${d.id}`} role="region">
              {actions.map((a) => (
                <PartnerAction key={`${d.id}-${a.key}`} action={a} device={d} me={me} reader={reader} wallet={wallet} onTech={onTech} onDone={refresh} />
              ))}
            </div>
          )}
          {d && actions.length === 0 && (
            <p className="help no-actions">
              {isRole(role) ? `There’s nothing ${withArticle(role)} can do with this device.` : "You don’t own this device, so there’s nothing you can do with it here."}
            </p>
          )}
          {!d && isRole(role) && <p className="help no-actions">Look up a device to see the actions for your role.</p>}

          {role === "Manufacturer" && <RegisterPanel wallet={wallet} wrongNetwork={wrongNetwork} onTech={onTech} onRegistered={onRegistered} />}
        </>
      )}
    </div>
  );
}
