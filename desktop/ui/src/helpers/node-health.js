import { HostId, UsableHosts } from '@/helpers/helpers_premium';

// Never assume an unmonitored host is down. Prefer another host in the chosen
// location, then the same country, then the lowest latency online location.
export function healthyAlternative(settings, locations, nodes, premium, ping, port) {
  const selected = settings.serverEntry;
  if (!selected || settings.isMultiHop || !nodes || !locations?.length) return null;
  const current = UsableHosts(selected, premium).filter(host =>
    !settings.serverEntryHostId || HostId(host) === settings.serverEntryHostId);
  const unavailable = host => ['offline', 'maintenance'].includes(nodes[host.hostname]?.state);
  if (!current.length || !current.some(unavailable)) return null;
  const candidates = [];
  for (const location of locations) {
    for (const host of UsableHosts(location, premium)) {
      if (nodes[host.hostname]?.state !== 'online') continue;
      if (!settings.ovpnAutoTransport && port && host.ports?.length && !host.ports.some(p =>
        Number(p.port) === port.port && (p.type === port.type || p.type === (port.type ? 'TCP' : 'UDP')))) continue;
      const sameCity = selected.gateway === location.gateway;
      candidates.push({ location, host, rank: sameCity ? 0 : location.country_code === selected.country_code ? 1 : 2,
        ms: ping(host) > 0 ? ping(host) : Infinity });
    }
  }
  const best = candidates.sort((a, b) => a.rank - b.rank || a.ms - b.ms)[0];
  if (current.some(host => !unavailable(host)) && best?.rank !== 0) return null;
  return best || null;
}
