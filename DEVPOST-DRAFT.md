# Kisne Mangaya?

**Track** — AI + Cybersecurity

**Elevator pitch**

Help families check a cash-on-delivery parcel against the buyer’s order and spot unexpected payment requests, even when the buyer can’t answer the phone.

## Inspiration

Three parcels arrive while the person who ordered them is in class. Someone at home has to decide which parcel to accept and how much to pay. A family message saying “₹899 today” helps, but which box does it mean? And what if the courier asks for ₹999?

Kisne Mangaya means “Who ordered it?” The project focuses on the moment a family member has to answer that question at the door.

## What it does

The buyer reviews up to six shipments and creates an expiring, encrypted delivery card. The recipient opens the link, photographs a label, reviews the extracted fields and enters the amount requested. They can also check a parcel directly using the original order confirmation.

The app compares the reference, payment type and amount. It explains whether the details match, the payment differs, the reference is unexpected, or the evidence is too uncertain to confirm. English and Hindi text and audio make the result easier to use at the door.

## How it works

Tesseract’s neural OCR reads English and Hindi locally in the browser. ZXing reads Code 128 barcodes, giving the system a second way to check a printed tracking number when a barcode is readable. A small text classifier suggests possible payment lines for review. The app highlights the source lines so the user can check what it read.

TypeScript compares full identifiers and amounts in integer paise. An order number and a courier tracking number are separate identifiers. A prepaid parcel can have a ₹499 invoice and still have ₹0 due. Conflicting amounts trigger a request for review.

The browser encrypts the reviewed fields using Web Crypto. A Node.js service stores encrypted cards in SQLite and checks expiry and revocation. The original photos stay in the browser.

## Challenges and what we learned

A real Amazon Pay on Delivery order exposed a parsing bug. The order number and grand total appeared below their captions, and the summary also included a fee, a subtotal and a promotion. After a fix, the app extracted the correct order number, payment method and final amount from the pasted order details.

Another test exposed a false match when one label listed two different amounts due. The app now flags that conflict even when the amount requested agrees with the original order.

## Testing and limitations

The prototype passed 16 automated test groups, including 100 generated comparisons. Six browser demos use fictional documents. Tests also cover Hindi recognition, card revocation and duplicate scans within one tab.

The real order test covered order-side text extraction. We have not yet tested a genuine order with its corresponding physical label. A copied label can match, and the app cannot verify the contents of a box or the identity of the courier. No fraud prevention rate is claimed.

## What was built during ForgeHacks

The parcel workflow, browser interface, comparison engine, encrypted cards, bilingual guidance, sample documents and tests were created during this event. The project uses existing open-source libraries and pretrained OCR models. AI coding tools assisted development.

## What's next

Test consenting households’ actual shipment confirmations and labels. Measure how often they share an identifier, how often a correction is needed, and whether buyers remember to share a card. Explore an opt-in sharing option at dispatch if families find it useful.

## Built with

TypeScript, React, Vite, Tesseract.js, ZXing, Web Crypto, Node.js, SQLite, Playwright.
