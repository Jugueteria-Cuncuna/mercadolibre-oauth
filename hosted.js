"use strict";
(async () => {
  const uri = "https://jugueteria-cuncuna.github.io/mercadolibre-oauth/";
  const edge = "https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-standalone";
  const storage = "cuncuna.pair.v1";
  const params = new URLSearchParams(location.search);
  const incoming = params.get("state") || "";
  if (incoming.startsWith("mlc1_")) return;
  const title = document.querySelector("h1");
  const detail = document.querySelector("#detail");
  const button = document.querySelector("button");
  const pairing = document.querySelector("#pairing");
  const setup = document.querySelector("#setup");
  function show(heading, text, status = "waiting") {
    title.textContent = heading;
    detail.textContent = text;
    document.querySelector("article").dataset.status = status;
  }
  function failed() {
    sessionStorage.removeItem(storage);
    setup.hidden = true;
    button.hidden = false;
    show("Conexión sin confirmar", "Revisa el último control en GitHub Actions antes de volver a intentar.", "error");
  }
  const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2, "0")).join("");
  const encode = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replaceAll("/", "_").replaceAll("+", "-").replace(/=+$/, "");
  const bytes = s => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), x => x.charCodeAt(0));
  const utf = s => new TextEncoder().encode(s);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  async function send(data) {
    const response = await fetch(edge, {method:"POST", credentials:"omit", redirect:"error",
      cache:"no-store", referrerPolicy:"no-referrer", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(data), signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error();
    return response.json();
  }
  async function begin() {
    if (window.top !== window.self || location.href !== uri) throw Error();
    button.hidden = true;
    const proof = hex(crypto.getRandomValues(new Uint8Array(32)));
    pairing.textContent = hex(await crypto.subtle.digest("SHA-256", utf(proof)));
    setup.hidden = false;
    show("Vincular cuenta", "Copia este identificador de vinculación. Solo sirve para iniciar esta sesión.");
    const end = Date.now() + 900000;
    while (Date.now() < end) {
      await sleep(5000);
      const r = await send({op:"status", proof});
      if (r.phase === "waiting") continue;
      if (r.phase !== "ready" || !/^[a-f0-9]{64}$/.test(r.state)) throw Error();
      const state = "mlh_" + r.state;
      const auth = new URL("https://auth.mercadolibre.cl/authorization");
      auth.search = new URLSearchParams({response_type:"code", client_id:"345824660990592", redirect_uri:uri, state});
      if (r.challenge) {
        auth.searchParams.set("code_challenge", r.challenge);
        auth.searchParams.set("code_challenge_method", "S256");
      }
      sessionStorage.setItem(storage, JSON.stringify({state, key:r.key, proof, expires:Date.now()+600000}));
      location.replace(auth.href);
      return;
    }
    throw Error();
  }
  button.addEventListener("click", () => begin().catch(failed));
  if (!location.search && !location.hash) return;
  try {
    const fragment = location.hash;
    history.replaceState(null, "", location.pathname);
    if (location.href !== uri || window.top !== window.self || fragment || params.has("error") ||
        params.getAll("state").length !== 1 || params.getAll("code").length !== 1) throw Error();
    const session = JSON.parse(sessionStorage.getItem(storage));
    sessionStorage.removeItem(storage);
    const code = params.get("code");
    if (!session || session.state !== incoming || Date.now() >= session.expires ||
        !/^mlh_[a-f0-9]{64}$/.test(incoming) || !/^[A-Za-z0-9._-]{1,440}$/.test(code)) throw Error();
    button.hidden = true;
    show("Verificando vendedor", "Mantén abierta esta pestaña hasta recibir la confirmación.");
    const state = incoming.slice(4);
    const key = await crypto.subtle.importKey("spki", bytes(session.key), {name:"RSA-OAEP",hash:"SHA-256"}, false, ["encrypt"]);
    const packet = encode(await crypto.subtle.encrypt({name:"RSA-OAEP",label:utf(state)}, key, utf(code)));
    const proof = session.proof;
    await send({op:"submit", state, proof, packet});
    for (let i=0; i<55; i++) {
      await sleep(2000);
      const result = await send({op:"status", proof});
      if (result.phase === "connected") {
        show("Cuenta conectada", "GitHub verificó al vendedor y guardó los tokens cifrados. La renovación está programada.", "ok");
        return;
      }
      if (!["sent","claimed"].includes(result.phase)) throw Error();
    }
    throw Error();
  } catch { failed(); }
})();
