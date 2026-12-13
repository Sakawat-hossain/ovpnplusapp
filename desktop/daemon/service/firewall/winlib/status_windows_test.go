package winlib

import "testing"

func TestWFPStatusUsesReturnedDWORD(t *testing.T) {
	if err := checkDefaultAPIResp(0); err != nil {
		t.Fatal(err)
	}
	for _, status := range []uintptr{5, 0x80320009, 0xFFFFFFFF} {
		if checkDefaultAPIResp(status) == nil {
			t.Fatalf("accepted failed WFP call %#x", status)
		}
	}
}
