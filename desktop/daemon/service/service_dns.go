package service

import (
	"errors"
	"fmt"
	"net"
	"strings"

	"github.com/ivpn/desktop-app/daemon/service/dns"
	"github.com/ivpn/desktop-app/daemon/service/firewall"
	"github.com/ivpn/desktop-app/daemon/service/preferences"
	"github.com/ivpn/desktop-app/daemon/service/types"
)

// GetSettingsManualDNS returns current manual DNS settings from service connection parameters
func (s *Service) GetSettingsManualDNS() dns.DnsSettings {
	return s.GetConnectionParams().ManualDNS
}

// GetSettingsAntiTracker returns current AntiTracker settings from service connection parameters
func (s *Service) GetSettingsAntiTracker() types.AntiTrackerMetadata {
	// Get AntiTracker DNS settings. If error - use default date and ignore error
	retAtMetadata, err := s.normalizeAntiTrackerBlockListName(s.GetConnectionParams().Metadata.AntiTracker)
	if err != nil {
		log.Error(fmt.Sprintf("failed to normalize AntiTracker block list name: %v (using '%s')", err, retAtMetadata.AntiTrackerBlockListName))
	}
	return retAtMetadata
}

func (s *Service) GetSettingsTempPrioritizedDNS() types.TempDnsSettings {
	s.preferencesMu.Lock()
	defer s.preferencesMu.Unlock()
	return s.TempPrioritizedDns
}

// SetDnsOverride update the custom DNS parameters in service settings
// and apply new DNS value for current VPN connection (if it is connected)
func (s *Service) SetDnsOverride(
	dnsCfg *dns.DnsSettings,
	antiTracker *types.AntiTrackerMetadata,
	tempPrioritizedDns *types.TempDnsSettings) (retErr error) {

	s.dnsOverrideMu.Lock()
	defer s.dnsOverrideMu.Unlock()

	// validate parameters
	if dnsCfg != nil {
		if err := dnsCfg.ValidateAndNormalize(); err != nil {
			return fmt.Errorf("invalid DNS configuration: %w", err)
		}
	}
	if tempPrioritizedDns != nil {
		if err := tempPrioritizedDns.Dns.ValidateAndNormalize(); err != nil {
			return fmt.Errorf("invalid temporary prioritized DNS configuration: %w", err)
		}
		if tempPrioritizedDns.Dns.IsEmpty() {
			tempPrioritizedDns.Description = ""
		}
	}

	// Split-Tunneling related part
	if (dnsCfg != nil && !dnsCfg.IsEmpty()) || (antiTracker != nil && antiTracker.Enabled) || (tempPrioritizedDns != nil && !tempPrioritizedDns.Dns.IsEmpty()) {
		prefs := s.Preferences()
		if prefs.IsInverseSplitTunneling() && prefs.SplitTunnelAnyDns {
			return fmt.Errorf("custom DNS or AntiTracker cannot be enabled while allowing all DNS for Inverse Split Tunnel mode; please block non-IVPN DNS first in the Inverse Split Tunnel configuration")
		}
	}
	return s.applyAndSaveDnsParams(dnsCfg, antiTracker, tempPrioritizedDns)
}

// Apply a candidate first so a rejected request cannot become the next connection's default.
func (s *Service) applyAndSaveDnsParams(
	dnsCfg *dns.DnsSettings,
	antiTrackerCfg *types.AntiTrackerMetadata,
	tmpPrioritizedDnsCfg *types.TempDnsSettings) error {
	previous, oldTemp := s.GetConnectionParams(), s.GetSettingsTempPrioritizedDNS()
	defaultParams := previous

	// Check which parameters have to be updated
	isDnsNew := false
	isAttNew := false
	idPioNew := false

	if dnsCfg != nil {
		isDnsNew = !defaultParams.ManualDNS.Equal(*dnsCfg)
	}
	if antiTrackerCfg != nil {
		isAttNew = !defaultParams.Metadata.AntiTracker.Equal(*antiTrackerCfg)
	}
	if tmpPrioritizedDnsCfg != nil {
		idPioNew = !oldTemp.Equal(*tmpPrioritizedDnsCfg)
	}

	nextTemp := oldTemp
	if idPioNew {
		nextTemp = *tmpPrioritizedDnsCfg
	}

	if isAttNew {
		at, err := s.normalizeAntiTrackerBlockListName(*antiTrackerCfg)
		if err != nil {
			return err
		}
		defaultParams.Metadata.AntiTracker = at
	}

	if isDnsNew {
		defaultParams.ManualDNS = *dnsCfg
	}

	// Only the DNS filter depends on the resolver. Apply it before saving,
	// without restarting the entire split-tunnel driver on every DNS edit.
	apply := func(params types.ConnectionParams, temp types.TempDnsSettings) error {
		if err := s.applyDnsCandidate(params, temp); err != nil {
			return err
		}
		prefs := s.Preferences()
		if s.Connected() && !s.IsPaused() && prefs.IsInverseSplitTunneling() && !prefs.SplitTunnelAnyDns {
			return s.applyRestrictedDNS(params, temp)
		}
		return nil
	}
	restore := func(cause error) error {
		if err := apply(previous, oldTemp); err != nil {
			return errors.Join(cause, fmt.Errorf("restore previous DNS: %w", err))
		}
		return cause
	}
	if err := apply(defaultParams, nextTemp); err != nil {
		return restore(err)
	}
	if !isDnsNew && !isAttNew && !idPioNew {
		return nil
	}
	// An earlier ConnectSettings may still be queued for disconnect.
	// Never let its old DNS fields undo a successful change.
	s._tmpParamsMutex.Lock()
	defer s._tmpParamsMutex.Unlock()
	if err := s.saveNetworkPreferences(func(p *preferences.Preferences) {
		p.LastConnectionParams.ManualDNS = defaultParams.ManualDNS
		p.LastConnectionParams.Metadata.AntiTracker = defaultParams.Metadata.AntiTracker
	}); err != nil {
		return restore(err)
	}
	if s._tmpParams.CheckIsDefined() == nil {
		s._tmpParams.ManualDNS = defaultParams.ManualDNS
		s._tmpParams.Metadata.AntiTracker = defaultParams.Metadata.AntiTracker
	}
	s.preferencesMu.Lock()
	s.TempPrioritizedDns = nextTemp
	s.preferencesMu.Unlock()
	return nil
}

func (s *Service) applyRestrictedDNS(params types.ConnectionParams, temp types.TempDnsSettings) error {
	active, err := s.effectiveDnsFor(params, temp)
	if err != nil {
		return err
	}
	if vpn := s._vpn; active.IsEmpty() && vpn != nil {
		active = dns.DnsSettingsCreate(vpn.DefaultDNS())
	}
	if addresses := active.GetUnencryptedServersAddresses(); len(addresses) > 0 {
		return firewall.SingleDnsRuleOn(addresses)
	}
	return firewall.SingleDnsRuleOff()
}

func (s *Service) effectiveDnsFor(defaultParams types.ConnectionParams, temp types.TempDnsSettings) (dns.DnsSettings, error) {
	// If temporary prioritized DNS server is defined - use it (it has the highest priority)
	if !temp.IsEmpty() {
		return temp.Dns, nil
	}

	// If AntiTracker enabled - return DNS of AntiTracker server
	antiTrackerCfg := defaultParams.Metadata.AntiTracker
	if antiTrackerCfg.Enabled {
		return s.getAntiTrackerDns(antiTrackerCfg.Hardcore, antiTrackerCfg.AntiTrackerBlockListName)
	}

	// Return default manual DNS value
	return defaultParams.ManualDNS, nil
}

// applyDnsOverride applies current manual DNS settings for active VPN connection (if exists)
// This function is used for ensuring that DNS settings are applied correctly
// (e.g. after VPN reconnect or when DNS settings was changed while VPN is connected)
// Note: this have no effect if VPN is not connected
func (s *Service) applyDnsOverride() error {
	s.dnsOverrideMu.Lock()
	defer s.dnsOverrideMu.Unlock()
	return s.applyDnsCandidate(s.GetConnectionParams(), s.GetSettingsTempPrioritizedDNS())
}

func (s *Service) applyDnsCandidate(params types.ConnectionParams, temp types.TempDnsSettings) error {
	vpn := s._vpn
	if vpn == nil {
		return nil
	}
	dns, err := s.effectiveDnsFor(params, temp)
	if err != nil {
		return err
	}

	if dns.IsEmpty() {
		return vpn.ResetManualDNS()
	}
	return vpn.SetManualDNS(dns)
}

// Normalize AntiTracker block list name:
// - if antiTrackerPlusList not defined - return default value
// - if antiTrackerPlusList defined - check if it is valid; if not valid - return default value and error
func (s *Service) normalizeAntiTrackerBlockListName(antiTracker types.AntiTrackerMetadata) (types.AntiTrackerMetadata, error) {
	var retError error

	atBlistName := strings.ToLower(strings.TrimSpace(antiTracker.AntiTrackerBlockListName))
	// check if block list name is known
	if atBlistName != "" {
		servers, err := s.ServersList()
		if err == nil {
			for _, atp_svr := range servers.Config.AntiTrackerPlus.DnsServers {
				if strings.ToLower(strings.TrimSpace(atp_svr.Name)) == atBlistName {
					// Block-list name is OK. Just ensure to use correct case
					antiTracker.AntiTrackerBlockListName = strings.TrimSpace(atp_svr.Name)
					return antiTracker, nil
				}
			}
		}

		retError = fmt.Errorf("unexpected DNS block list name: '%s'", antiTracker.AntiTrackerBlockListName)
	}

	// Set default block list name (if empty)
	if tmpDns, err := s.getAntiTrackerDns(antiTracker.Hardcore, ""); err == nil {
		if tmpAt, err := s.getAntiTrackerInfo(tmpDns); err == nil {
			antiTracker.AntiTrackerBlockListName = tmpAt.AntiTrackerBlockListName
		}
	}

	return antiTracker, retError
}

// Get DNS server according to AntiTracker parameters
// 'isHardcore' - if true - get DNS for Hardcore AntiTracker, otherwise - for default AntiTracker
// 'antiTrackerPlusList' - if defined - use AntiTracker Plus DNS server with this block list name; otherwise - use old-style AntiTracker DNS
func (s *Service) getAntiTrackerDns(isHardcore bool, antiTrackerPlusList string) (dnsCfg dns.DnsSettings, err error) {
	defer func() {
		if dnsCfg.IsEmpty() && err == nil {
			err = fmt.Errorf("unable to determine AntiTracker DNS")
		}
	}()
	servers, err := s.ServersList()
	if err != nil {
		return dns.DnsSettings{}, fmt.Errorf("failed to determine AntiTracker parameters: %w", err)
	}

	// AntiTracker Plus list
	atListName := strings.ToLower(strings.TrimSpace(antiTrackerPlusList))
	if len(atListName) == 0 {
		// if block list name not defined - use default AntiTracker block list "Basic"
		atListName = "basic"
	}

	// If block list name defined - try to find it in AntiTracker Plus lists
	for _, atp_svr := range servers.Config.AntiTrackerPlus.DnsServers {
		if strings.ToLower(strings.TrimSpace(atp_svr.Name)) == atListName {
			if isHardcore {
				return dns.DnsSettingsCreate(net.ParseIP(atp_svr.Hardcore)), nil
			}
			return dns.DnsSettingsCreate(net.ParseIP(atp_svr.Normal)), nil
		}
	}

	// If AntiTracker Plus block list not found - ignore 'antiTrackerPlusList' and use old-style AntiTracker DNS
	if isHardcore {
		return dns.DnsSettingsCreate(net.ParseIP(servers.Config.Antitracker.Hardcore.IP)), nil
	}
	return dns.DnsSettingsCreate(net.ParseIP(servers.Config.Antitracker.Default.IP)), nil
}

// Get AntiTracker info according to DNS settings
func (s *Service) getAntiTrackerInfo(dnsVal dns.DnsSettings) (types.AntiTrackerMetadata, error) {
	// If uses encrypted DNS or multiple DNS servers - it is custom DNS, no AntiTracker info
	if dnsVal.IsEmpty() || dnsVal.UseEncryption() || len(dnsVal.Servers) != 1 {
		return types.AntiTrackerMetadata{}, nil
	}

	servers, err := s.ServersList()
	if err != nil {
		return types.AntiTrackerMetadata{}, fmt.Errorf("failed to determine AntiTracker parameters: %w", err)
	}

	dnsHost := strings.ToLower(strings.TrimSpace(dnsVal.Servers[0].Address))
	if dnsHost == "" {
		return types.AntiTrackerMetadata{}, nil
	}

	// Check AntiTracker Plus lists
	for _, atp_svr := range servers.Config.AntiTrackerPlus.DnsServers {
		if strings.EqualFold(dnsHost, strings.TrimSpace(atp_svr.Normal)) {
			return types.AntiTrackerMetadata{Enabled: true, Hardcore: false, AntiTrackerBlockListName: atp_svr.Name}, nil
		}
		if strings.EqualFold(dnsHost, strings.TrimSpace(atp_svr.Hardcore)) {
			return types.AntiTrackerMetadata{Enabled: true, Hardcore: true, AntiTrackerBlockListName: atp_svr.Name}, nil
		}
	}

	// Check AntiTracker values
	if strings.EqualFold(dnsHost, strings.TrimSpace(servers.Config.Antitracker.Default.IP)) {
		return types.AntiTrackerMetadata{Enabled: true, Hardcore: false}, nil
	}
	if strings.EqualFold(dnsHost, strings.TrimSpace(servers.Config.Antitracker.Hardcore.IP)) {
		return types.AntiTrackerMetadata{Enabled: true, Hardcore: true}, nil
	}

	return types.AntiTrackerMetadata{}, nil
}
