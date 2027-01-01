# luci-app-rigctld

Edits `/etc/config/rigctld`, from OpenWrt's `hamlib` package. Modelled on
`luci-app-p910nd`.

## Choices

- No rpcd plugin: the ACL allows two `rigctl` commands, one listing the
  models and one reading frequency and mode.
- *Running* only says that `rigctld` runs; it also runs without a radio. *Test*
  asks the radio through `rigctld`, so it is only there when that runs.
- The radio model is a text field with a `<datalist>`, as LuCI's dropdown can't
  search. It shows the model number, so the name is shown below it.
- The serial ports come from `ham-support`, as for the other apps here.
- New radios listen on `127.0.0.1`, as `rigctld` has no password.
- Two enabled radios can't use the same port. `rigctld` would start anyway.
- `twiddle_timeout` is left out: it is deprecated, and the init script passes it
  with the wrong name so that `rigctld` exits.
- *Save & Apply* needs a `hamlib` whose init script has a reload trigger. With
  OpenWrt's 4.6.5, run `/etc/init.d/rigctld reload` afterwards.

## Testing

Without hardware, use the model *Hamlib Dummy* (1), which needs no device.

To test with a serial port, install `hamlib-sim` and start a simulated Elecraft:

```
simelecraft
```

It prints its port, e.g. `name=/dev/pts/1`. Add a radio with the model *Elecraft
KX3* (2045), that device and baud rate 38400, then save, apply and press *Test*.
Stop the simulator and press *Test* again to see the error.

Check what was started, and the log:

```
ubus call service list '{"name":"rigctld"}'
logread -e rigctld
```

To try changes without building, copy `htdocs/*` to `/www/` and `root/*` to `/` on
the router. Then run `/etc/init.d/rpcd reload` and log in again.
