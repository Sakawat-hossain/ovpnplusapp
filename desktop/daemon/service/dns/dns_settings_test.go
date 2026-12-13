package dns

import "testing"

func TestValidateDNSRejectsMalformedEntriesWithoutChangingCurrentSettings(t *testing.T) {
	var reset DnsSettings
	if err := reset.ValidateAndNormalize(); err != nil {
		t.Fatal("an explicit reset should remain valid", err)
	}
	const spaced = " 192.0.2.1 "
	for _, invalid := range []DnsServerConfig{
		{}, {Address: "invalid"}, {Address: "0.0.0.0"}, {Address: "224.0.0.1"}, {Address: "ff02::1"},
		{Address: "192.0.2.2", Encryption: EncryptionDnsOverHttps, Template: "http://example.org/dns-query"},
		{Address: "192.0.2.2", Encryption: EncryptionDnsOverHttps, Template: "https://user@example.org/"},
		{Address: "192.0.2.2", Encryption: EncryptionDnsOverHttps, Template: "https://example.org:65536/"},
		{Address: "192.0.2.2", Encryption: EncryptionDnsOverHttps, Template: "https://example.org/#a"},
	} {
		cfg := DnsSettings{Servers: []DnsServerConfig{{Address: spaced}, invalid}}
		if err := cfg.ValidateAndNormalize(); err == nil || cfg.Servers[0].Address != spaced {
			t.Fatalf("invalid list was accepted or mutated: %+v", cfg)
		}
	}
	before := DnsSettings{Servers: []DnsServerConfig{{Address: spaced, Encryption: EncryptionDnsOverHttps, Template: " https://example.org/dns-query "}}}
	next := before
	if err := next.ValidateAndNormalize(); err != nil || next.Servers[0].Address != "192.0.2.1" ||
		next.Servers[0].Template != "https://example.org/dns-query" || before.Servers[0].Address != spaced {
		t.Fatal("normalization must use a private copy", next, before, err)
	}
}
