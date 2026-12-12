# Bring your own SIP number

A carrier such as SureTel or Switch Telecom can deliver an inbound call to an Asterisk PBX. Run the VoiceUp AudioSocket bridge on that same host. The bridge sends two-way audio to the VoiceUp runtime over an authenticated WebSocket. The runtime resolves the dialed number using the existing agent assignment.

## Configure the runtime

Set `SIP_GATEWAY_SECRET` to a strong random value (at least 32 characters) and `SIP_GATEWAY_ACCOUNTS` to a JSON object mapping allowed E.164 numbers to their VoiceUp account IDs, for example `{"+27870000000":"your-workspace-account-id"}`. Without these settings, SIP upgrades are rejected. Only allow numbers belonging to the workspace you intend this PBX to serve. In VoiceUp **Phone numbers**, use **Add a number you already have**, choose **SIP carrier through a VoiceUp gateway**, and enter the same E.164 number and selecting the agent.

## Configure the PBX host

Install Asterisk with `app_audiosocket` and configure the carrier's authenticated PJSIP trunk and inbound route. Use the carrier's assigned DID and trunk authentication settings. Run the bridge on the Asterisk host with Node.js 20 or newer:

```sh
cd voicehub-runtime
npm ci --omit=dev
export SIP_GATEWAY_URL=wss://voicehub-runtime.onrender.com/sip-media
export SIP_GATEWAY_ROUTES='{"9019":"+27870000000"}'
# Inject the same SIP_GATEWAY_SECRET from the PBX host's secret store.
npm run sip:gateway
```

Replace the example number with the DID assigned to the agent. Each DID gets its own loopback port. On the carrier's dedicated inbound context, route that DID to the corresponding loopback port. Configure Asterisk to provide a unique UUID for every call, for example with its `UUID()` dialplan function.

```ini
[voiceup-carrier-inbound]
exten => +27870000000,1,Answer()
 same => n,AudioSocket(${UUID()},127.0.0.1:9019)
 same => n,Hangup()
```

Use the extension format your carrier sends and keep this context restricted to the authenticated carrier trunk. Keep AudioSocket bound to loopback and run the bridge under a process supervisor. For the first call, check that the assigned agent speaks, can be interrupted, and that its transcript appears in VoiceUp Calls.

This integration handles inbound audio and call logging. AudioSocket does not supply caller ID to the bridge. Outbound campaigns, SIP transfers from the agent, and call recording over this gateway are not implemented.

## Pilot with missed or after-hours calls

Keep the existing public business number and the usual daytime route. In the PBX or carrier portal, forward missed or after-hours calls to the route connected to the VoiceUp bridge. Use a separate fallback route for staff or voicemail to avoid routing back to the same forwarding rule. Verify one daytime call, one missed call, and one after-hours call before enabling the rule for customers.
