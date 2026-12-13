package protocol

import (
	"testing"

	"github.com/ivpn/desktop-app/daemon/vpn"
)

func TestTunnelHealthSurvivesPauseAndDropsStaleEvents(t *testing.T) {
	p := &Protocol{}
	connected := vpn.NewStateInfo(vpn.CONNECTED, "")
	stale := vpn.StateInfo{State: vpn.TUNNEL_HEALTH, IsUnhealthy: true}
	p.cacheVpnEvent(&connected)
	p.cacheVpnEvent(&stale)
	p.cacheVpnEvent(&vpn.StateInfo{State: vpn.TRAFFIC_STATS})
	state, bad, notify := p.cacheVpnEvent(nil)
	if !notify || state.State != vpn.CONNECTED || !bad {
		t.Fatal("pause refresh lost the connection health")
	}
	p.cacheVpnEvent(&vpn.StateInfo{State: vpn.TUNNEL_HEALTH})
	if _, bad := p.vpnSnapshot(); bad {
		t.Fatal("recovery was ignored")
	}
	p.cacheVpnEvent(&stale)
	p.cacheVpnEvent(&vpn.StateInfo{State: vpn.DISCONNECTED})
	if _, _, notify := p.cacheVpnEvent(&stale); notify {
		t.Fatal("accepted health for a disconnected tunnel")
	}
	if state, bad := p.vpnSnapshot(); state.State != vpn.DISCONNECTED || bad {
		t.Fatal("stale connection status")
	}
}
