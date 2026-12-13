package service

import (
	"errors"
	"testing"
	"time"

	"github.com/ivpn/desktop-app/daemon/service/preferences"
)

func TestOldSessionCallbacksDoNotAffectReplacement(t *testing.T) {
	s := new(Service)
	s._preferences.Session.Session = "replacement"
	s._preferences.Session.WGPublicKey = "current"
	s._preferences.Session.DeviceName = "current device"
	// A stale callback should never reach the persistence or notification paths.
	for _, token := range []string{"previous", ""} {
		s.OnSessionNotFound(token)
		s.OnSessionStatus(token, preferences.SessionMutableData{DeviceName: "old device"})
		if err := s.WireGuardSaveNewKeys(token, "old", "", "", ""); err == nil {
			t.Fatal("accepted credentials for another session")
		}
	}
	p := s.Preferences()
	if p.Session.Session != "replacement" || p.Session.DeviceName != "current device" || p.Session.WGPublicKey != "current" {
		t.Fatal("a previous session changed the active account")
	}
}

func TestSessionCheckerStopDoesNotNeedAReceiver(t *testing.T) {
	s := new(Service)
	ch := make(chan struct{})
	s._sessionCheckerStopChn = ch
	done := make(chan struct{})
	go func() { s.stopSessionChecker(); s.stopSessionChecker(); close(done) }()
	select {
	case <-done:
	case <-time.After(time.Second):
		t.Fatal("stopping the checker blocked on a receiver")
	}
	select {
	case _, ok := <-ch:
		if ok {
			t.Fatal("stop channel is still open")
		}
	default:
		t.Fatal("stop channel was not closed")
	}
}

func TestRejectedPreferencesDoNotPublishDraft(t *testing.T) {
	s := new(Service)
	s._preferences.FwUserExceptions = "192.0.2.1"
	reject := errors.New("rejected test edit")
	err := s.updatePreferences(func(p *preferences.Preferences) error {
		p.FwUserExceptions = "192.0.2.2"
		return reject
	})
	if !errors.Is(err, reject) || s.Preferences().FwUserExceptions != "192.0.2.1" {
		t.Fatal("a rejected edit changed the active preferences")
	}
}
