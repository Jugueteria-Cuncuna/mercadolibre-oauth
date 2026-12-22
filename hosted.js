"use strict";
(async () => {
  const uri = "https://jugueteria-cuncuna.github.io/mercadolibre-oauth/";
  const edge = "https://yzkgzjhbpzjspvfzkqkn.supabase.co/functions/v1/mlc-oauth";
  const keyName = "mlc.oauth.once.v1";
  const params = new URLSearchParams(location.search);
  const fragment = location.hash;
  const incoming = params.get("state") || "";
  if (!fragment.startsWith("#hosted=") && !incoming.startsWith("mlh_")) return;
  const title = document.querySelector("h1");
  const detail = document.querySelector("#detail");
  const card = document.querySelector("article");
  document.querySelector("#manual").hidden = true;
  function show(heading, text, status="waiting") {
    title.textContent = heading;
    detail.textContent = text;
    card.dataset.status = status;
  }
  const sleep = ms => new Promise(done => setTimeout(done,ms));
  const bytes = n => crypto.getRandomValues(new Uint8Array(n));
  const hex = a => Array.from(a, x => x.toString(16).padStart(2,"0")).join("");
  const pack = a => btoa(String.fromCharCode(...a)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  const unpack = s => Uint8Array.from(atob(s.replaceAll("-","+").replaceAll("_","/")+"="), c=>c.charCodeAt(0));
  const utf8 = s => new TextEncoder().encode(s);
  async function send(data) {
    const response = await fetch(edge, {method:"POST",credentials:"omit",referrerPolicy:"no-referrer",
      cache:"no-store", redirect:"error", headers:{"Content-Type":"application/json"},
      body:JSON.stringify(data), signal:AbortSignal.timeout(20000)});
    if (!response.ok) throw Error();
    return response.json();
  }
  const errorText = "Abre el enlace privado del último control en GitHub. Si la aplicación cambió, revisa las credenciales en el repositorio.";
  try {
    history.replaceState(null,"",location.pathname);
    if (location.href !== uri || window.self !== window.top) throw Error();
    if (fragment) {
      if (params.size || !/^#hosted=[A-Za-z0-9_-]{43}$/.test(fragment)) throw Error();
      const seed = fragment.slice(8);
      const browser = hex(bytes(32));
      const gate = hex(new Uint8Array(await crypto.subtle.digest("SHA-256",unpack(seed))));
      show("Preparando la conexión","Mantén esta pestaña abierta. GitHub verificará la solicitud en su próximo control horario y te llevará a Mercado Libre.");
      await send({op:"begin",gate,browser});
      const start = Date.now();
      while (Date.now()-start < 2*60*60*1000) {
        const r = await send({op:"status",browser});
        if (r.phase === "waiting") { await sleep(14000); continue; }
        if (r.phase !== "ready" || !/^mlh_[a-f0-9]{64}$/.test(r.state) || !/^[0-9]{1,25}$/.test(r.app)) throw Error();
        const auth = new URL("https://auth.mercadolibre.cl/authorization");
        const fields = {response_type:"code", client_id:r.app, redirect_uri:uri, state:r.state};
        if (r.challenge) {
          if (!/^[A-Za-z0-9_-]{43}$/.test(r.challenge)) throw Error();
          fields.code_challenge = r.challenge;
          fields.code_challenge_method = "S256";
        }
        auth.search = new URLSearchParams(fields);
        sessionStorage.setItem(keyName, JSON.stringify({seed,browser,state:r.state,app:r.app,at:Date.now()}));
        location.replace(auth.href);
        return;
      }
      throw Error();
    }
    const saved = JSON.parse(sessionStorage.getItem(keyName));
    if (!saved || params.getAll("state").length !== 1 || incoming !== saved.state ||
        Date.now() - saved.at > 480000 || Date.now() < saved.at) throw Error();
    sessionStorage.removeItem(keyName);
    const {browser,state,seed,app} = saved;
    if (params.has("error") && !params.has("code")) {
      await send({op:"submit",browser,state,cancel:true});
      return show("Autorización cancelada","La conexión anterior se conserva. Puedes cerrar esta pestaña.","error");
    }
    const code = params.get("code");
    if (params.has("error") || params.getAll("code").length !== 1 || !/^[A-Za-z0-9_.~-]{1,2048}$/.test(code)) throw Error();
    show("Verificando la cuenta","GitHub está comprobando la cuenta vendedora de Chile y guardando la conexión cifrada.");
    const key = await crypto.subtle.importKey("raw",unpack(seed),"AES-GCM",false,["encrypt"]);
    const iv = bytes(12);
    const ciphertext = await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8(state+"|"+app+"|"+uri)},key,utf8(code));
    const sealed = pack(new Uint8Array([...iv,...new Uint8Array(ciphertext)]));
    await send({op:"submit",browser,state,sealed});
    for (let i=0;i<75;i++) {
      await sleep(2500);
      const r = await send({op:"status",browser});
      if (r.phase === "connected") return show("Cuenta conectada","GitHub verificó al vendedor y guardó la conexión. La renovación es automática. Puedes cerrar esta pestaña.","ok");
      if (!["processing","received"].includes(r.phase)) throw Error();
    }
    throw Error();
  } catch {
    show("No se pudo confirmar la conexión",errorText,"error");
  }
})();
