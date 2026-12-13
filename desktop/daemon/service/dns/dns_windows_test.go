package dns

import (
	"errors"
	"net"
	"testing"
)

func TestLocalDNSCleanupTargetsOnlyRecordedIPAndRetriesFailedWrites(t *testing.T) {
	addr := func(s string) net.IPNet { return net.IPNet{IP: net.ParseIP(s), Mask: net.CIDRMask(24, 32)} }
	vpn := addr("10.0.0.2")
	lan := addr("192.0.2.5")
	other := addr("192.0.2.6")
	networks := filterLocalNetworks([]net.IPNet{vpn, addr("127.0.0.1"), lan, other}, vpn.IP)
	if len(networks) != 2 || !networks[0].IP.Equal(lan.IP) || !networks[1].IP.Equal(other.IP) {
		t.Fatal("unexpected local networks", networks)
	}
	server := DnsServerConfig{Address: "192.0.2.1"}
	edits := []localDNSEdit{{ip: lan.IP, server: server}, {ip: net.ParseIP("192.0.2.9"), server: server}}
	failure := errors.New("write rejected")
	calls := 0
	apply := func(ip net.IP, cfg DnsServerConfig, op Operation) error {
		calls++
		if !ip.Equal(lan.IP) || cfg != server || op != OperationDel {
			t.Fatal("unexpected DNS write", ip, cfg, op)
		}
		if calls == 1 {
			return failure
		}
		return nil
	}
	left, err := removeLocalDNS(edits, networks, apply)
	if !errors.Is(err, failure) || len(left) != 1 || calls != 1 {
		t.Fatal("missing failed operation", left, calls, err)
	}
	left, err = removeLocalDNS(left, networks, apply)
	if err != nil || len(left) != 0 || calls != 2 {
		t.Fatal("failed retry", left, calls, err)
	}
}
