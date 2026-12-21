"use strict";
(async () => {
  const params = new URLSearchParams(location.search);
  const state = params.get("state") || "";
  // Leave older terminal flows untouched. Only the dedicated launcher uses this prefix.
  if (!/^mlc1_[A-Za-z0-9_-]{43}$/.test(state)) return;
  const article = document.querySelector("article");
  const title = document.createElement("h1");
  const message = document.createElement("p");
  article.replaceChildren(title, message);
  const show = (heading, detail) => {
    title.textContent = heading;
    message.textContent = detail;
  };
  document.querySelector("footer").textContent =
    "La verificación del vendedor y el guardado se realizan en el repositorio privado.";
  show("Recibiendo autorización", "Permite la conexión local con la aplicación que acabas de abrir.");
  const local = "http://127.0.0.1:48153/meli";
  const options = {cache: "no-store", credentials: "omit", redirect: "error", referrerPolicy: "no-referrer"};
  try {
    const fragment = location.hash;
    history.replaceState(null, "", location.pathname);
    if (fragment || window.top !== window.self || params.getAll("state").length !== 1) throw Error();
    const cancelled = params.has("error");
    if (cancelled ? params.has("code") :
        params.getAll("code").length !== 1 || !/^[A-Za-z0-9_.~-]{1,2048}$/.test(params.get("code"))) throw Error();
    // A different process on the loopback port must not receive the code.
    const proof = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state));
    const expected = Array.from(new Uint8Array(proof), x => x.toString(16).padStart(2, "0")).join("");
    const check = await fetch(local, {...options, signal: AbortSignal.timeout(60000)});
    if (!check.ok || (await check.text()) !== expected) throw Error();
    const response = await fetch(local, {
      ...options, method: "POST", signal: AbortSignal.timeout(10000),
      headers: {"Content-Type":"application/json"},
      body: JSON.stringify(cancelled ? {state, cancel:true} : {state, code:params.get("code")})
    });
    if (response.status !== 204) throw Error();
    if (cancelled) show("Autorización cancelada", "Puedes cerrar esta pestaña.");
    else show("Respuesta recibida", "Vuelve a la aplicación y espera la confirmación de GitHub antes de cerrarla.");
  } catch {
    show("No se pudo entregar la respuesta", "Abre nuevamente la aplicación en este equipo y permite la conexión local. No compartas esta dirección.");
  }
})();
