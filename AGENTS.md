# VoiceHub repository instructions

## Next development phase

When asked to continue, start the next phase, or work on VoiceHub without a more specific feature request, read [the VoiceHub integration blueprint](docs/roadmap/VoiceHub-integration-blueprint.md). Check the current implementation against its acceptance criteria before choosing the next unfinished item.

Start with **Phase 1 · Service Desk and inbox foundation**. Build the account-scoped customer timeline and pilot support mailbox intake in `voicehub-web/`. Reuse VoiceHub’s existing conversations, support tickets, leads, knowledge bases and signed call events where they fit. Keep email processing outside the live call path in `voicehub-runtime/`.

The roadmap then moves to **Phase 2 · AI email automation and follow-ups**, followed by **Phase 3 · Email marketing**. Follow a specific user request when given.
