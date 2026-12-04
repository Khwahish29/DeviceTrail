import { useCallback, useEffect, useState } from "react";
import { BrowserProvider, Contract, ZeroAddress } from "ethers";
import { ABI, CHAIN_ID, CONTRACT_ADDRESS, ENABLE_DEMO, EXPLORER_URL, IS_SEPOLIA, NETWORK_NAME, ROLE_NAMES, RPC_URL } from "./config.js";
import { deviceHref, idFromQuery, useRoute } from "./router.js";
import Header from "./components/Header.jsx";
import Footer from "./components/Footer.jsx";
import Home from "./pages/Home.jsx";
import DeviceReport from "./pages/DeviceReport.jsx";
import Partners from "./pages/Partners.jsx";
import Demo from "./pages/Demo.jsx";
import { Notice } from "./components/ui.jsx";

// Hex chain id in the format MetaMask expects for switching networks.
const CHAIN_HEX = "0x" + CHAIN_ID.toString(16);

// What wallet_addEthereumChain needs when the wallet does not know the configured network yet.
const CHAIN_PARAMS = {
  chainId: CHAIN_HEX,
  chainName: NETWORK_NAME,
  rpcUrls: [RPC_URL],
  nativeCurrency: IS_SEPOLIA ? { name: "Sepolia Ether", symbol: "SepoliaETH", decimals: 18 } : { name: "Ether", symbol: "ETH", decimals: 18 },
  ...(EXPLORER_URL ? { blockExplorerUrls: [EXPLORER_URL] } : {}),
};

// QR links (/?productId=SN-1001) and old links (/?id=SN-1001) land on the device report.
(function redirectLink() {
  const id = idFromQuery(window.location.search);
  if (id && !window.location.hash) window.location.replace(`${window.location.pathname}${deviceHref(id)}`);
})();

// The live demo signs with the local node's test accounts, so it is switched off on a public network.
function DemoOff() {
  return (
    <div className="container page-demo">
      <h1>Workflow demo</h1>
      <Notice kind="info">The live demo runs only on the local test network. To see a real device, <a href="#/check">check a device by its ID</a>.</Notice>
    </div>
  );
}

export default function App() {
  const route = useRoute();
  const [wallet, setWallet] = useState(null);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState(null);
  const [tech, setTech] = useState({}); // developer details for the footer panel: lastError, lastTx, connectionFailed
  const [techOpen, setTechOpen] = useState(false);
  const addTech = useCallback((patch) => setTech((t) => ({ ...t, ...patch })), []);

  // Returns true when sign-in worked, so the header link can move on to the partner page.
  const connect = useCallback(async () => {
    if (!window.ethereum) {
      setConnectError("We couldn’t find a wallet in this browser. Install the MetaMask extension, then try again.");
      return false;
    }
    setConnecting(true);
    setConnectError(null);
    try {
      const provider = new BrowserProvider(window.ethereum);
      await provider.send("eth_requestAccounts", []);
      const signer = await provider.getSigner();
      const address = await signer.getAddress();
      const network = await provider.getNetwork();

      // A wrong network or address makes getRole fail, so treat that as an unknown role.
      let role = "Unknown";
      try {
        role = ROLE_NAMES[Number(await new Contract(CONTRACT_ADDRESS, ABI, provider).getRole(address))];
      } catch (e) {
        addTech({ lastError: `Could not read the account role: ${e.shortMessage || e.message}` });
      }
      setWallet({ signer, address, chainId: network.chainId, role });
      setConnecting(false);
      return true;
    } catch (e) {
      if (e.code !== "ACTION_REJECTED") {
        setConnectError("We couldn’t sign you in. Please try again.");
        addTech({ lastError: e.shortMessage || e.message });
      }
    }
    setConnecting(false);
    return false;
  }, [addTech]);

  // Keep the page right when the partner switches account or network inside their wallet.
  useEffect(() => {
    if (!window.ethereum || !wallet) return;
    const refresh = () => connect();
    window.ethereum.on("accountsChanged", refresh);
    window.ethereum.on("chainChanged", refresh);
    return () => {
      window.ethereum.removeListener("accountsChanged", refresh);
      window.ethereum.removeListener("chainChanged", refresh);
    };
  }, [wallet, connect]);

  // Go to the partner page first so progress and any error (for example no wallet installed) are visible there.
  async function signIn() {
    if (route.name !== "partners") window.location.hash = "#/partners";
    await connect();
  }

  async function switchNetwork() {
    try {
      try {
        await window.ethereum.request({ method: "wallet_switchEthereumChain", params: [{ chainId: CHAIN_HEX }] });
      } catch (e) {
        // The wallet does not know this network yet (error 4902), so add it, which also switches to it.
        if (e.code === 4902 || e.data?.originalError?.code === 4902 || e.code === -32603 || /unrecognized chain/i.test(e.message || "")) {
          await window.ethereum.request({ method: "wallet_addEthereumChain", params: [CHAIN_PARAMS] });
        } else {
          throw e;
        }
      }
      setConnectError(null);
    } catch (e) {
      setConnectError(`We couldn’t switch networks automatically. Switch to the ${NETWORK_NAME} in your wallet, then sign in again.`);
      addTech({ lastError: e.shortMessage || e.message });
    }
  }

  const wrongNetwork = Boolean(wallet) && wallet.chainId !== CHAIN_ID;
  const routeKey = JSON.stringify(route);

  // Page title and scroll position follow the route, like a normal multi-page site.
  useEffect(() => {
    document.title =
      route.name === "device" ? `Device report ${route.id} | DeviceTrail`
      : route.name === "partners" ? "For partners | DeviceTrail"
      : route.name === "demo" ? "Live demo | DeviceTrail"
      : "DeviceTrail | Check a refurbished device before you buy";
    if (route.name === "home" && route.target) {
      const el = document.getElementById(route.target === "check" ? "device-id-input" : route.target);
      el?.scrollIntoView({ block: route.target === "check" ? "center" : "start" });
      if (route.target === "check") el?.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, 0);
    }
  }, [routeKey]);

  const needsSetup = CONTRACT_ADDRESS === ZeroAddress || tech.connectionFailed;
  function showTechnical() {
    setTechOpen(true);
    setTimeout(() => document.getElementById("technical")?.scrollIntoView({ block: "center" }), 0);
  }

  return (
    <>
      <a className="skip" href="#main">Skip to content</a>
      <Header route={route} wallet={wallet} connecting={connecting} onSignIn={signIn} onSignOut={() => setWallet(null)} />

      {needsSetup && (
        <div className="setup-banner no-print" role="status">
          Setup needed: the report service isn’t connected yet.{" "}
          <button className="text-link" onClick={showTechnical}>Show technical details</button>
        </div>
      )}

      <main id="main">
        {route.name === "home" && <Home />}
        {route.name === "device" && <DeviceReport key={route.id} id={route.id} onTech={addTech} />}
        {route.name === "demo" && (ENABLE_DEMO ? <Demo /> : <DemoOff />)}
        {route.name === "partners" && (
          <Partners wallet={wallet} wrongNetwork={wrongNetwork} connecting={connecting} connectError={connectError}
            onSignIn={connect} onSwitchNetwork={switchNetwork} onTech={addTech} />
        )}
      </main>

      <Footer tech={tech} techOpen={techOpen} onTechToggle={setTechOpen} wallet={wallet} />
    </>
  );
}
