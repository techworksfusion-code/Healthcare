# Dr. Gaurav Goyal — specialist clinic website

A React single-page application for a specialist clinic. The design uses an
original navy-and-gold visual style and original placeholder artwork rather
than copying the reference website's text or image assets.

## Website structure

| Route | Page |
| --- | --- |
| `/` | Home, specialty cards, care approach, and consultation call-to-action |
| `/about` | Doctor profile and qualifications |
| `/services` | Specialist service directory |
| `/services/:slug` | Individual service details and consultation link |
| `/sinonasal-cancer-surgery-endoscopic-open` | Sinonasal service page alias for the requested reference URL |
| `/blog` | Patient education article directory |
| `/blog/:slug` | Individual article |
| `/appointment` | Consultation request form with WhatsApp handoff |
| `/patient-resources` | Visit preparation and patient information |
| `/reviews` | Patient feedback information |
| `/faq` | Common appointment questions |
| `/contact` | Phone, email, location, clinic hours, and embedded Google Map |

The homepage shows 8 specialty cards; the Services page shows all 11. Both use
the shared `src/components/SpecialtyCard.jsx` component. Service-detail routes
are generated from `src/data/services.js`. Blog articles are in
`src/data/articles.js`; have a clinician review health content before publishing.
Each service detail page uses the same hero, overview, care options, symptoms or
consultation topics, evaluation, recovery guidance, FAQ, and related-services
layout. The sinonasal detail is also available at
`/sinonasal-cancer-surgery-endoscopic-open`.

Cards and major content blocks reveal as they enter the viewport. The reveal
observer runs once per element, staggers card groups slightly, and respects the
operating system's reduced-motion preference.

Layouts adapt across desktop, tablet, and phone widths, with stacked content
grids, touch-friendly navigation, and a map sized for small screens.

The Contact page includes a lazy-loaded Google Maps embed for Medanta Hospital,
F Block, Sector 50, Noida. A brief branded loading screen appears on initial
page load. A floating WhatsApp chat button is available throughout the site.

## Image and icon guide

| File/folder | Used for | Recommended asset |
| --- | --- | --- |
| `Gemini_Generated_Image_c69ut7c69ut7c69u.png` | Homepage hero and About page | Used as Dr. Gaurav Goyal's portrait via `src/data/clinicImages.js`. |
| `Gemini_Generated_Image_c69ut7c69ut7c69u (1).png` | Header, footer, and homepage care-approach panel | Used as the clinic logo via `src/data/clinicImages.js`. |
| `Gemini_Generated_Image_c69ut7c69ut7c69u (2).png`–`(12).png` | Service cards and service detail pages | The matching numbered image is used for each service, with the placeholder retained only as a fallback. |
| `public/assets/images/service-illustration-placeholder.svg` | Fallback service overview image | Used only when a service has no supplied image. |
| `public/assets/icons/clinic-mark.svg` | Browser favicon | Clinic mark shown in the browser tab. |
| `public/assets/images/` | Optional future page images | Add approved clinic/hospital exterior, consultation-room, or service images here. Use descriptive names and optimized WebP/JPEG files. |
| `public/assets/icons/` | Optional future icons | Add licensed or original SVG icons here. |

Vite imports the supplied PNGs from the project root and emits them as build
assets. Confirm all images are approved for publication.

## Consultation form

The form is shown on `/appointment`. It validates required fields in the
browser, then prepares a WhatsApp message addressed to the clinic's listed
number. The visitor reviews the message and sends it from WhatsApp; the
website does not send or store the form data itself. The clinic acknowledges
the request manually at the WhatsApp number supplied by the visitor. Confirm
that the clinic number is WhatsApp-enabled and that staff can respond before
publishing. The form asks for consent to share the entered details via
WhatsApp; visitors are told not to include sensitive medical details.

## Customize for the client

1. Replace the doctor name, qualifications, location, telephone, email, and
   hours in `Header.jsx`, `Home.jsx`, `About.jsx`, `Contact.jsx`, and `Footer.jsx`.
2. Replace the portrait and clinic logo using the asset guide above.
3. Edit `src/data/services.js` to match the clinic's confirmed services.
4. Adjust the color variables near the top of `src/styles/global.css` to match
   the clinic's brand palette.
5. Confirm the WhatsApp number and response workflow in
   `src/components/ConsultationForm.jsx`, then test the form and the clinic's
   manual acknowledgement process.

Have the clinician or clinic approve all medical claims and credentials before
publishing, including symptom lists, investigations, and recovery guidance on
the service pages.

## Getting started

1. Install Node.js (version 18 or newer).
2. Install dependencies with `npm install`.
3. Start the development server with `npm run dev`.
4. Create a production build with `npm run build`.

Confirm all medical, contact, qualification, and opening-hours details with the
clinic before publishing.
