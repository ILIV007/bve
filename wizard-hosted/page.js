// bve hosted wizard — install page. Agent: Rick
// BPB-simple by design: one token field, one button, progress, result.
export const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>🪼 bve — install wizard</title><style>
body{font-family:system-ui,sans-serif;background:#0b1220;color:#e6edf7;margin:0}.wrap{max-width:640px;margin:6vh auto;padding:0 16px}
.logo{font-size:30px;font-weight:800}.logo span{color:#3b82f6}
.card{background:#111a2e;border:1px solid #22304d;border-radius:14px;padding:18px;margin:14px 0}
input,select{width:100%;background:#0d1526;border:1px solid #22304d;color:#e6edf7;border-radius:9px;padding:10px;font-size:14px;box-sizing:border-box}
button{background:#3b82f6;color:#fff;border:0;border-radius:9px;padding:11px 18px;font-size:15px;cursor:pointer}button:disabled{opacity:.5}
label{font-size:13px;color:#8fa3bf;display:block;margin:12px 0 5px}pre{background:#0d1526;border-radius:9px;padding:12px;white-space:pre-wrap;font-size:13px;min-height:60px}
.mut{color:#8fa3bf;font-size:13px}.ok{color:#22c55e}code{background:#0d1526;padding:2px 6px;border-radius:6px}
.privacy{border:1px solid #14532d;background:#0d1f16;border-radius:9px;padding:10px 12px;font-size:13px;color:#bbf7d0}
</style></head><body><div class="wrap">
<div class="logo">🪼 bve<span>.</span> wizard</div>
<p class="mut">Installs the 🪼 bve personal panel into <b>one</b> Cloudflare account — yours. Paste your own Cloudflare API token, pick the account, done.</p>
<p class="privacy">🔒 Your token is used only inside this request to talk to api.cloudflare.com. It is never stored, never logged, and never sent anywhere else.</p>
<div class="card">
<label>Cloudflare API token (Workers Scripts: Edit · Workers KV Storage: Edit · Account Settings: Read · User Details: Read)</label>
<input id="token" type="password" placeholder="Paste your Cloudflare API token" autocomplete="off">
<label>Account</label><select id="account"><option value="">— verify the token first —</option></select>
<div style="margin:12px 0"><button id="verifyBtn">Verify token</button></div>
<label>Admin username (fresh install)</label><input id="adminUser" value="admin">
<label>Admin password (fresh install — leave empty to auto-generate)</label><input id="adminPassword" type="text" autocomplete="off">
<div style="margin:14px 0"><button id="installBtn" disabled>Install / Update bve</button></div>
<pre id="log">Waiting…</pre>
<div id="result"></div>
</div>
<p class="mut">Re-running the wizard on an installed account updates the Worker and keeps every setting and credential.</p>
</div><script>
const $ = (id) => document.getElementById(id);
async function post(path, body) { const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return r.json(); }
$('verifyBtn').onclick = async () => {
  $('log').textContent = 'Verifying…';
  const r = await post('/api/verify', { token: $('token').value.trim() });
  if (!r.ok) { $('log').textContent = 'Error: ' + r.error; return; }
  $('account').innerHTML = r.accounts.map((a) => '<option value="' + a.id + '">' + a.name + '</option>').join('');
  $('log').textContent = 'Token OK — ' + r.accounts.length + ' account(s) found.';
  $('installBtn').disabled = false;
};
$('installBtn').onclick = async () => {
  $('installBtn').disabled = true; $('log').textContent = 'Installing…';
  const r = await post('/api/install', { token: $('token').value.trim(), accountId: $('account').value, adminUser: $('adminUser').value, adminPassword: $('adminPassword').value });
  if (!r.ok) { $('log').textContent = 'Error: ' + r.error; $('installBtn').disabled = false; return; }
  $('log').textContent = r.log.join('\\n');
  $('result').innerHTML = '<p class="ok">Installed.</p><p>Panel: <a style="color:#3b82f6" href="' + r.panelUrl + '" target="_blank">' + r.panelUrl + '</a></p>' +
    (r.adminPassword ? '<p>Admin user: <code>' + r.adminUser + '</code> · password: <code>' + r.adminPassword + '</code><br><span class="mut">Save this password now — it is shown only once. You can change it inside the panel.</span></p>' : '<p class="mut">Update complete — credentials unchanged.</p>');
};
</script></body></html>`;
