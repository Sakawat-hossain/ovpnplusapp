import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import https from "node:https";

async function check(operation, signal) {
  const deadline = AbortSignal.any([signal, AbortSignal.timeout(6000)]);
  let abort;
  try {
    deadline.throwIfAborted();
    const cancelled = new Promise((_, reject) => {
      abort = () => reject(deadline.reason);
      deadline.addEventListener("abort", abort, { once: true });
    });
    return { ok: true, detail: await Promise.race([operation(deadline), cancelled]) };
  } catch (error) {
    return { ok: false, detail: String(error.name === "TimeoutError" ? "Timed out" : error.code || error.message) };
  } finally {
    if (abort) deadline.removeEventListener("abort", abort);
  }
}

// Use a direct socket independent of Chromium PAC rules and environment proxy
// URLs. Requests carry no cookies or credentials and never follow redirects.
function directRequest(url, method, signal, localAddress) {
  return new Promise((resolve, reject) => {
    const agent = new https.Agent({ proxyEnv: {} });
    const req = https.request(url, { agent, method, signal, family: 4, localAddress }, (res) => {
      if (method === "HEAD") {
        res.resume();
        if (res.statusCode >= 200 && res.statusCode < 400) resolve("HTTP " + res.statusCode);
        else reject(new Error("HTTP " + res.statusCode));
        return;
      }
      if (res.statusCode !== 200) {
        res.destroy();
        reject(new Error("HTTP " + res.statusCode));
        return;
      }
      let body = "";
      res.setEncoding("utf8");
      res.on("error", reject);
      res.on("data", chunk => {
        body += chunk;
        if (body.length > 4096) res.destroy(new Error("Unexpected exit response"));
      });
      res.on("end", () => {
        const ip = /^ip=(.+)$/m.exec(body)?.[1]?.trim();
        if (isIP(ip || "")) resolve(ip);
        else reject(new Error("Exit response contained no IP address"));
      });
    });
    req.on("error", reject);
    req.once("close", () => agent.destroy());
    req.end();
  });
}

export function proxySummary(rules) {
  return rules.split(";").map(rule => {
    const type = rule.trim().split(/\s+/)[0].toUpperCase();
    return ["DIRECT", "PROXY", "HTTPS", "SOCKS", "SOCKS4", "SOCKS5", "QUIC"].includes(type) ? type : "Unknown";
  }).join(" then ");
}

export async function checkConnectivity(panelURL, { signal, localAddress, resolveProxy, exit = false },
  { dnsLookup = lookup, request = directRequest } = {}) {
  const url = new URL(panelURL);
  const host = url.hostname.replace(/^\[|\]$/g, "");
  const checks = {
    dns: isIP(host) ? Promise.resolve({ ok: null, detail: "Panel uses an IP literal" }) :
      check(async () => (await dnsLookup(host, { family: 4 })).address, signal),
    https: url.protocol === "https:" ?
      check(s => request(url.origin, "HEAD", s, localAddress), signal) :
      Promise.resolve({ ok: null, detail: "Panel uses HTTP" }),
  };
  if (resolveProxy) checks.proxy = check(async () => proxySummary(await resolveProxy(url.origin)), signal);
  if (exit) checks.exit = check(s => request("https://1.1.1.1/cdn-cgi/trace", "GET", s, localAddress), signal);
  return Object.fromEntries(await Promise.all(Object.entries(checks).map(async ([name, probe]) => [name, await probe])));
}
