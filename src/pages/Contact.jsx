import { Link } from "react-router-dom";

export default function Contact() {
  const mapQuery = "Medanta Hospital, F Block, Sector 50, Noida";
  const mapUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQuery)}`;
  const mapEmbedUrl = `https://maps.google.com/maps?q=${encodeURIComponent(mapQuery)}&output=embed`;

  return (
    <section className="page-section">
      <div className="container contact-page">
        <span className="eyebrow">WE’RE HERE TO HELP</span>
        <h1>Get in <em>touch.</em></h1>
        <p className="page-lead">
          Contact the clinic with questions about the practice or to ask about
          arranging a consultation. Please confirm appointment availability
          and visiting instructions directly with the clinic before travelling.
        </p>
        <div className="contact-grid">
          <article className="info-panel">
            <span className="eyebrow">CALL</span>
            <h2>Phone</h2>
            <p><a href="tel:+918968507514">+91 89685 07514</a></p>
          </article>
          <article className="info-panel">
            <span className="eyebrow">VISIT</span>
            <h2>Location</h2>
            <p>F Block, Sector 50, Noida, Uttar Pradesh 201303</p>
          </article>
          <article className="info-panel">
            <span className="eyebrow">HOURS</span>
            <h2>Office hours</h2>
            <p>Monday–Saturday, 9:00 AM–5:00 PM. Confirm availability with the clinic.</p>
          </article>
        </div>
        <p className="contact-email">
          Email: <a href="mailto:mevimmi.gautam299@gmail.com">mevimmi.gautam299@gmail.com</a>
        </p>
        <Link className="button" to="/appointment">Request an appointment <span aria-hidden="true">→</span></Link>
        <section className="contact-map-section" aria-labelledby="contact-map-heading">
          <div className="contact-map-heading">
            <div>
              <span className="eyebrow">FIND THE CLINIC</span>
              <h2 id="contact-map-heading">Medanta Hospital, Noida</h2>
              <p>F Block, Sector 50, Noida, Uttar Pradesh 201303</p>
            </div>
            <a className="text-link" href={mapUrl} target="_blank" rel="noreferrer">
              Open in Google Maps <span aria-hidden="true">↗</span>
            </a>
          </div>
          <div className="contact-map-frame">
            <iframe
              title="Map showing Medanta Hospital, F Block, Sector 50, Noida"
              src={mapEmbedUrl}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          </div>
          <p className="medical-note">
            The map shows the hospital location. Contact the clinic or hospital
            to confirm the correct department and any visitor instructions.
          </p>
        </section>
      </div>
    </section>
  );
}
