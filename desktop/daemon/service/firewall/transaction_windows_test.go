package firewall

import (
	"errors"
	"testing"
)

type rejectingFirewall struct{ aborted bool }

func (*rejectingFirewall) TransactionCommit() error   { return errors.New("rules rejected") }
func (tx *rejectingFirewall) TransactionAbort() error { tx.aborted = true; return nil }

func TestFirewallCommitFailure(t *testing.T) {
	original := clientLocalIPFilterIDs
	defer func() { clientLocalIPFilterIDs = original }()
	previous := []uint64{22}
	tx := &rejectingFirewall{}
	err := func() (err error) {
		defer finishTransaction(tx, &err, previous)
		clientLocalIPFilterIDs = []uint64{33}
		return nil
	}()
	if err == nil || !tx.aborted || len(clientLocalIPFilterIDs) != 1 || clientLocalIPFilterIDs[0] != 22 {
		t.Fatal("Rejected rule set must abort and restore the committed filter IDs", err, clientLocalIPFilterIDs)
	}
}
