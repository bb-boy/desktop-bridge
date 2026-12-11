# UI screenshot preview compression

The default display-only `cua_get_desktop_state` call requests a 1920-pixel
long-edge limit (unless the caller supplies an explicit limit). New agents use
the CUA driver's own scaling and coordinate mapping, then encode the returned
PNG as WebP (quality 85, effort 3) on the computer, before journal persistence
and WebSocket transport. The relay and viewer already support WebP.

- Set `max_image_dimension: 0` for the original native-resolution PNG. Large native PNGs can exceed the existing 8 MiB result cap; save them with `screenshot_out_file` instead.
- Direct `image_delivery: "model"` calls, window captures and
  `screenshot_out_file` calls keep their previous behavior.
- If Sharp is unavailable, fails, or produces a larger image, keep the
  driver-returned PNG. The default UI dimension cap still applies.
- The relay uses an out-of-band call flag; old agents ignore it, and new agents
  connected to old relays do not compress. The driver never receives the flag.
- Recovered calls return the saved capture, not a fresh or original PNG.
  To inspect native resolution, request a new model or explicit original capture.
- WebSocket framing, heartbeat and permission checks are unchanged. Existing
  Sharp 0.35.5 is explicitly pinned without upgrading transitive dependencies.
