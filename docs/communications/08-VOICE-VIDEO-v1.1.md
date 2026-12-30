# Voice and video — APPROVED FOR v1.1 ONLY

Product intent: one-to-one and group calls where permitted by DM/workspace membership, with blocking, consent, permissions and accessible call UI. Specific participants, call limits and recording policy still require approval.

Proposed architecture: WebRTC via managed SFU provider (e.g., LiveKit), NestJS authenticated room-token brokerage and call event logging, Next.js + Expo client media SDKs, secure notification/deep links and call lifecycle cleanup. Provider selection and cost controls pending. **Do not build, activate or charge for calls in MVP 1.0.** Do not claim end-to-end encryption or promise recordings.
