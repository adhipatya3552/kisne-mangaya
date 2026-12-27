# Kisne Mangaya?

A family can check the parcel at the door against the shipment details a buyer shared earlier. The check compares the full reference, payment type, amount on the label, and the amount the courier requests. It does not authenticate the sender, courier, payment, or contents.

[Watch the 2½-minute film](evidence/Kisne-Mangaya-demo.mp4) · [Print the fictional documents](public/samples/print.pdf) · [Review the test record](evidence/TESTS.md)

## Try it

Use Node.js 24. The release ZIP includes a prebuilt `dist` directory. Extract it, open a terminal in the directory containing this file and run `node server.mjs`. Open [the local app](http://127.0.0.1:4173). Stop the server with Ctrl+C.

For a fresh source checkout, build first.

```sh
npm ci
npm run build
npm start
```

The default listener is local to this computer. To demonstrate an encrypted handoff on one PC, create a delivery card and open its preview in another browser window. Real cross-device use requires a reachable HTTPS origin. The local app explains this and hides the WhatsApp action.

### Walk through the demo

1. Select **Try a demo** and **Extra ₹100 requested**. The app reads three fictional dispatch confirmations and a physical-label sample on the device. These are real scans of synthetic images. The first scan loads the recognition engine.
2. Press **Check parcel**. The order and label say ₹899, but ₹999 was requested. Expand both sources to inspect highlighted lines and the decoded barcode.
3. Try **Already prepaid**. The invoice value is ₹499, the amount due is ₹0. Then try **Damaged label**. An unreadable tracking number cannot establish a match.
4. To test family sharing, choose **Create delivery card**. Upload `public/samples/order1.png`, confirm, and add the other two orders if desired. Pick an expiry, create the private link and open **Preview card**.
5. In the recipient tab, choose `public/samples/label1.png`, confirm what is visible, enter 699 and check. Read the copied-label warning. Mark the parcel received and repeat to see the same-tab duplicate warning. Switch languages with the header control and play the result.
6. Revoke the card from the buyer's original tab. A new lookup should be unavailable. Do not put a live link in a public recording.

### Using your own documents

Use one dispatch notice per shipment. A dispatch or tracking notice is often more useful than an initial checkout screen. Look for a tracking ID (AWB) or the same full order ID in both documents. The two identifier types are never compared to each other. Do not enter addresses, OTPs, PINs, phone numbers or banking details. Supply a bright, straight, cropped JPEG, PNG or WebP, up to 10 MiB and 40 megapixels. If recognition is uncertain, check the original yourself. Use manual input only for values you can actually read. Enter 0 only when no money is requested.

A buyer may add up to six shipments. For split orders, provide distinct tracking numbers. When the buyer provides a tracking number, a label with just the order ID is insufficient. An order-only match is weaker and requires checking for split shipments. Use the original shopping app or contact the buyer if anything is unclear.

If the label itself shows two different amounts due, the app returns **Cannot confirm**. Inspect the highlighted lines. If the label and order agree on ₹899 but the courier requests ₹999, the result is **Payment mismatch**. Both outcomes require a check before paying.

Within the editor you can switch between Image, Paste text and Manual without mixing their entries. Only the selected entry is saved. Switch on Hindi recognition to rescan an image. This replaces edits to the scanned fields with the newly recognized values. Marking a shipment as received is tied to its tracking number or, if absent, its order ID. Reconfirming the same shipment keeps its receipt status. Starting over or reloading clears local checks.

## Implementation

- React and TypeScript, built with Vite. Node serves a fixed static file list and three same-origin JSON endpoints. Node's bundled SQLite stores expiring cards. No account, API key, paid service or remote inference provider is needed.
- ZXing looks for horizontal Code 128 barcodes. Tesseract's local neural OCR reads English or English and Hindi. Lines tied to recognized fields are highlighted. The buyer reviews the extracted facts. The scanner checks identifiers and amounts and blocks conflicting evidence. A missed barcode supplies no corroboration.
- Explicit phrases distinguish prepaid from cash on delivery. Rupee amounts use integer paise. A small character-trigram classifier can suggest a likely payment amount in mixed-language text. Suggestions never approve a match.
- When a compatible image-capable browser language model is already available, the image editor can offer a second look at a missing payment amount. This opt-in step can only suggest an existing eligible OCR line. It cannot create fields, click links or change the result. No model downloads are initiated. The normal workflow is independent of this optional capability.
- The four outcomes are **Details match**, **Payment mismatch**, **Unexpected delivery** and **Cannot confirm**. The comparison logic lives in `src/domain.ts`. There are no payments or automatic messages. Device-local speech is preferred. Bundled recordings give general guidance in Hindi and English if a local voice is missing.
- The project implementation and fictional samples were created for this build. The approach draws on earlier experience with document OCR, deterministic checks and paired evaluation. No prior project code was imported. Dependencies and model packages are listed in the lockfile and distribution notices. The bundled fallback clips use synthesized Windows voices. The film’s narrator, mother and courier are synthetic voices from Fish Audio S3 Pro (designed voices Ethan, Meena and Ishaan, via OpenRouter). It also uses one of the app’s own Hindi clips, and music and effects generated by `tools/film/sound.py`.

## Privacy and security boundaries

Images, full OCR output and speech remain in the browser during the normal flow. Creating a card encrypts the reviewed IDs, payment methods and amounts with a fresh AES-GCM key using Web Crypto. The server receives ciphertext and the expiry choice. It stores the ciphertext, expiry and hashes of independent read and revoke tokens. Reads check expiry and the recipient rechecks access when comparing. Expired rows are purged on startup, during requests and periodically. The card decryption key travels in the URL fragment.

**Anyone with the complete URL can read the card.** This includes anyone it is forwarded to, and a service to which you explicitly send that link. The WhatsApp button passes the entire link to WhatsApp. Browser history and clipboard copies may persist. Only accept links from a known sender. Keep the original buyer tab open to revoke access. Revocation cannot erase screenshots, cached copies or information already seen. Duplicate tracking is local to the current tab and resets on reload. A copied label can pass even if the underlying parcel is fraudulent.

All uploaded documents are untrusted. Manual edits are possible and are flagged when used with extracted values. OCR errors, convincing false labels, unrecognized currencies and misleading text can still fool the system. The code uses a restrictive content security policy, no third-party scripts, input limits, origin checks, parameterized database statements, expiration and rate limits. These reduce risk. They do not establish production security. A malicious host serving modified JavaScript could access browser data.

## Run behind HTTPS

Use one Node instance with persistent storage. Set `PUBLIC_ORIGIN` to the exact external HTTPS origin with no path or trailing slash. Keep the backend on loopback unless you run it inside a private container network. Forward the original Host and Origin headers from a trusted TLS reverse proxy. Set `PORT` and `CARD_DIR` as needed. Only the proxy should be publicly reachable. Never expose the database, log request bodies or add tracking scripts. The app accepts either the configured origin or its default localhost configuration, depending on how it starts.

An optional Dockerfile builds the client and runs the server as the node user. Configure `PUBLIC_ORIGIN` when running the container and mount a writable persistent volume on `/app/cards`. The server limits creation to 24 requests per minute per direct peer, with a separate shared read/revoke window of 120. A reverse proxy can cause users to share a limit. Before a public launch, add trusted edge quotas, monitor availability and storage, test backups and expiry, and perform an independent security and privacy review.

## Reproduce the checks

Run the production build first. Run `npm test` for comparison, extraction and HTTP tests. For browser tests use Python 3.13 and a local Chromium browser.

```sh
python -m pip install playwright cryptography
python -m playwright install chromium
npm run e2e
npm audit
```

Set `CHROMIUM` to a browser executable if needed. Tests use temporary databases and ephemeral loopback ports. Only the local TLS test ignores certificate validation for a disposable self-signed certificate. Production clients use normal certificate validation. The test screenshots go to `tmp`.

Optional tooling includes `tools/samples.py` (ReportLab and PyMuPDF), and `tools/voices.ps1` (Windows voices). To rebuild the film, build the app, install `playwright cryptography imageio-ffmpeg numpy scipy soundfile librosa`, then run `capture.py`, `fish.py`, `sound.py`, `subtitles.py` and `render.py` from `tools/film` in that order. The voice step needs an `OPENROUTER_API_KEY` and sends the narration script to OpenRouter and Fish Audio, using a free model. Nothing else leaves the machine. Run `python tools/package.py` after building to generate the ZIP and third-party notices.

## Next field test

Obtain consent for two or three genuine pairs. Use each shipment's own dispatch confirmation and physical label. Record whether both expose the same identifier type, whether every digit agrees, what is due, whether the user needed corrections and whether the recipient understood the result. Include a swapped pair. Never publish personal details. Ask whether the buyer would actually share the card each time. The current evidence cannot establish adoption, market size or a fraud prevention rate.
