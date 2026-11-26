# Project memory

## Product intent & audience

- Product name: **Munqidh** (Arabic: منقذ, "savior/rescuer").
- Appears to be a **medical records / health app** — references to medical record data, heart-with-pulse iconography.
- User wants a **mobile app experience**, not a traditional website.

## Brand personality & voice

- Health/medical context — connotes trust, urgency, care.
- App icon: teal heart with pulse line.

## Visual design & UX direction

- **Mobile-first PWA**: installable to home screen, full-screen launch, no browser chrome.
- Portrait orientation locked; phone-shaped frame shown on desktop preview, full-screen on actual phone.
- Safe-area insets applied to headers/footers (notch + home indicator clearance).
- Input focus zoom disabled for native feel.
- Teal as primary brand color.
- App shell cached for offline launch; medical record data always fetched live (never stale).
- Icons from `lucide-react`; icon name `Share` (not `Share1`).
- Font import must precede Tailwind statements in CSS.

## Decisions, constraints & rationale

- **PWA chosen over native Expo** because Bolt hosts web apps; true store-distributed native requires the Expo template.
- Android: in-app "Install" prompt; iOS: banner guides through Share → Add to Home Screen.
- Generated full icon set (all sizes) from a single design.
- Web app manifest + HTML head meta added for installability.
- Migration to Expo possible later — screens and design would carry over but requires rebuilding the project from the Expo template.

## Open questions & assumptions

- Full feature set / screens of Munqidh not yet detailed beyond medical records context.
- Whether user will want eventual App Store / Google Play distribution via Expo migration.
- Target audience specifics (patients, clinicians, emergency responders?) unknown.