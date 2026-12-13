package openvpn

import (
	"net"
	"strings"
	"testing"

	api "github.com/ivpn/desktop-app/daemon/api/types"
)

func TestAdvertisedPorts(t *testing.T) {
	udp := api.PortInfoBase{Type: "UDP", Port: 1194}
	tcp := api.PortInfoBase{Type: "TCP", Port: 8443}
	invalid := api.PortInfoBase{Type: "UDP", Port: 0}
	for _, test := range []struct {
		name     string
		ports    []api.PortInfoBase
		primary  int
		tcp      bool
		fallback int
	}{
		{"legacy", nil, 443, true, 0},
		{"udp-only", []api.PortInfoBase{udp}, 1194, false, 0},
		{"tcp-only", []api.PortInfoBase{invalid, tcp}, 8443, true, 0},
		{"auto", []api.PortInfoBase{tcp, udp}, 1194, false, 8443},
	} {
		t.Run(test.name, func(t *testing.T) {
			c := ConnectionParams{hostIP: net.ParseIP("192.0.2.1"), hostPort: 443, tcp: true, caCert: "test", tlsAuthKey: "test"}
			c.UseAdvertisedPorts(test.ports)
			if c.hostPort != test.primary || c.tcp != test.tcp || c.fallbackTCPPort != test.fallback {
				t.Fatal("Unexpected transport selection", c.hostPort, c.tcp, c.fallbackTCPPort)
			}
			if test.fallback != 0 {
				cfg, err := c.generateConfiguration(0, "127.0.0.1", 1234, "", "", true, "")
				if err != nil {
					t.Fatal(err)
				}
				text := strings.Join(cfg, "\n")
				if !strings.Contains(text, "remote 192.0.2.1 1194 udp\nremote 192.0.2.1 8443 tcp-client") || !strings.Contains(text, "connect-retry-max 1") {
					t.Fatal("Missing ordered, bounded UDP-to-TCP fallback")
				}
			}
		})
	}
}
