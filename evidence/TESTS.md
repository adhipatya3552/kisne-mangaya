# Verification record

Local production build on Windows, Node 24.16.0, Python 3.13, Playwright Chromium. All parcel data here is fictional. The film animates high-resolution captures of the production build, driven end to end over local TLS by `tools/film/capture.py`, which also asserts each displayed outcome. The doorstep scenes, camera view, status bars and diagrams are illustrations. Waiting time is shortened.

## What passed

- TypeScript and Vite production build. The original dependency audit reported zero known vulnerabilities. This patch changed no dependencies.
- 16 Node test groups, including 100 generated comparisons across 25 synthetic IDs and four variants each. These exercise a narrow template. They are not independent real-world samples.
- Multiline parsing tests cover an order number and final total on separate lines, discounted totals, COD fees, conflicting amounts, and mixed payment methods. Fixtures use fictional references and amounts. No customer documents are bundled.
- Two regression groups cover conflicting payable amounts, including Hindi numbers, reordered payment lines, and negative payment statements. A label showing both COD ₹899 and amount due ₹999 now returns **Cannot confirm** even if the requester asks for ₹899.
- Additional browser checks cover receipt status after edits and removal of a second shipment, separate manual and pasted drafts, correcting a duplicate shipment without starting over, Hindi digits in tracking numbers, and rescanning a reopened photo with Hindi enabled.
- All six browser demos used actual image recognition of three sample order confirmations and one label per scenario. The test asserted the displayed outcome on each run.
- A separate buyer browser uploaded three images, created an encrypted card, and a narrow recipient browser opened it. The browser checked that the create request excluded known identifiers, the key and image data. During the tested flow it observed no third-party requests. Both languages played their fallback audio. Duplicate recognition, revocation of an already-open card, invalid image rejection, manual entry and pasted text passed.
- Local TLS test used a temporary test certificate. It checked the WhatsApp destination and full URL encoding without visiting WhatsApp, read access in another context, a rejected incorrect key, Code 128 decoding, and extraction from a generated Hindi image with an English AWB and ₹699 due.
- Server tests included wrong origins, method and size limits, token separation, revocation, simulated expiry and rate limits. Tests ran against disposable storage.

| Synthetic case | Order due | Label due | Asked | Browser result |
|---|---:|---:|---:|---|
| Matching reference | ₹699 | ₹699 | ₹699 | Details match |
| More cash requested | ₹899 | ₹899 | ₹999 | Payment mismatch |
| Prepaid, ₹499 invoice | ₹0 | ₹0 | ₹499 | Payment mismatch |
| Unknown reference | — | ₹699 | ₹699 | Unexpected delivery |
| Unreadable ID | — | ₹699 | ₹699 | Cannot confirm |
| Changed label amount | ₹699 | ₹899 | ₹699 | Payment mismatch |

## Outstanding evidence

No genuine matched shipment pairs, real household interviews, physical camera tests, production hosting or live WhatsApp sends were used. The optional browser image model reported that a download was needed. Only its output guard was unit-tested. No model was downloaded. The optional Docker image was not built because the local engine was unavailable. The demonstration covers a small set of controlled layouts. No real-world accuracy, security guarantee, or commercial validation follows from these checks.
