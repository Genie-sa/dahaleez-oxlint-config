---
"dahaleez-oxlint-config": minor
---

Enable five new rules in `effect()` for named Option and Result conversions, pipe style, generator bindings, array emptiness checks and filtering with Effect's Array helpers. The existing `no-raw-globals` rule now also flags calls to Node crypto's random byte and UUID generators and recommends `SecureRandom`.
