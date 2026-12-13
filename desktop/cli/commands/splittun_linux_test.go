package commands

import (
	"encoding/base64"
	"strings"
	"testing"
)

func TestLaunchHash(t *testing.T) {
	valid := base64.StdEncoding.EncodeToString(make([]byte, 64))
	if result, err := readLaunchHash(strings.NewReader(valid)); err != nil || result != valid {
		t.Fatal("valid launch data rejected")
	}
	for _, value := range []string{"", valid[:87], valid + "x", strings.Repeat("*", 88), base64.StdEncoding.EncodeToString(make([]byte, 65))} {
		if _, err := readLaunchHash(strings.NewReader(value)); err == nil {
			t.Error("accepted invalid launch data")
		}
	}
}
