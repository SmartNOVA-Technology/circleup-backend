# UI/UX specification — preserve approved CircleUp style

Use the already-approved violet/white, simple rounded-card, mobile-first v0.2 direction. Design tokens from v2.5 remain authoritative until consciously updated. UI hides unavailable actions for clarity, but all enforcement is backend-driven.

## User frontend — Next.js web and Expo iOS/Android
**Workspace chat screen:** Workspace title, member count, chat list with author/time, reply previews, reactions, unread badge, attachment thumbnail/card, loading skeletons, pagination, composer, attachment picker and upload/scanning state. On archived workspace show read-only explanation. On removed membership clear caches and show access denied.

**Direct message inbox:** Conversations list, last-message summary with privacy-sensitive redaction in push, unread badges, empty state and search of authorized contacts only (PROPOSED). Request inbox for accept/decline, block/report actions and request status chips; DM detail with sender/recipient bubbles, reply/react, attachments and retry states. A recipient does not receive messages until accepting a request (proposed safety policy).

**Chat attachment UI states:** selecting -> uploading -> scanning -> ready (download/preview) OR rejected/error. Show progress, retry/cancel, safe filename, size warning and permission denied states; never render potentially unsafe uploaded HTML inline. Distinguish temporary pending uploads from sent/READY message attachments.

**Responsive web:** Wider side-by-side chat list + detail, persistent workspace navigation, keyboard focus management. **Mobile:** bottom navigation and nested Chat/Messages destination, safe keyboard avoidance, accessible attachment picker, cross-platform deep linking and push routes to authenticated recipient only.

**Accessibility:** WCAG AA aim, color independent of status, semantic text, 44px touch targets, accessible reactions, screen-reader message announces without flooding, reduced-motion support, uploads with understandable errors, focus return after modal. Test screen readers on iOS/Android and keyboard flows on web.

**Personal vs group/business:** Personal space doesn't automatically create a workspace group chat. Private DMs remain in Messages, independent of group chat membership. Workspace OWNER is a customer and has no privileged access to a teammate's DMs.

## Management frontend — separate Next.js repository
Add operational counts (reported messages, pending abuse reports, attachment quarantine status) and scoped case review. NO full chat inbox browsing by default; role permissions from v2.8, purpose/reason capture, audited case access. Staff identity is separate and MFA-protected.

## v1.1 future design, not built in MVP 1.0
Audio/video affordances may appear only as clearly disabled future roadmap prototypes (not clickable in production). Later design requirements: microphone/camera permissions, background app call handling, participant consent, missed calls, media-provider cost caps, user block controls, encryption claims review, call logs and optional group limits.
