// Executed in every test process before production modules are imported.
if(process.env.MELI_CLIENT_SECRET || process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN)
  throw Error('Synthetic tests must not inherit production privileges');
globalThis.fetch=async()=>{throw Error('Network disabled during OAuth tests')};
