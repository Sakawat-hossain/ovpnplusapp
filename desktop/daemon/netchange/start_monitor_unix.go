//go:build linux || darwin

package netchange

func (d *Detector) startMonitor() { go d.doStart() }
