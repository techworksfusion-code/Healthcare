import { Link } from "react-router-dom";
import SpecialtyCard from "../components/SpecialtyCard.jsx";
import { doctorPortrait, serviceImages } from "../data/clinicImages.js";
import services from "../data/services.js";

const reasons = [
  "A personal, patient-first consultation",
  "Clear explanations and treatment planning",
  "Specialist focus in head and neck conditions",
];

export default function Home() {
  return (
    <>
      <section className="doctor-hero">
        <div className="hero-curve" aria-hidden="true" />
        <div className="container doctor-hero-grid">
          <div className="doctor-intro">
            <span className="eyebrow">HEAD &amp; NECK SURGICAL CARE</span>
            <h1>Dr. Gaurav <span>Goyal</span></h1>
            <p className="doctor-credentials">
              MBBS · MS (ENT &amp; Head and Neck Surgery) · M.Ch (Head and Neck Oncology)
            </p>
            <p className="doctor-role">Consultant — Head &amp; Neck Oncosurgery</p>
            <p className="doctor-location">AIIMS Delhi · Medanta Hospital, Noida</p>
            <p className="hero-description">
              Specialist care with time to listen, explain your options, and
              support you through your next steps. Whether you are seeking an
              initial assessment or another perspective, the clinic can help
              you understand how to arrange a consultation.
            </p>
            <div className="hero-actions">
              <Link className="button" to="/appointment">
                Request a consultation <span aria-hidden="true">→</span>
              </Link>
              <Link className="text-link" to="/about">
                Get to know your doctor <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <div className="hero-note">
              <span className="hero-note-icon" aria-hidden="true">+</span>
              <span>Clear guidance. Thoughtful care.</span>
            </div>
          </div>
          <div className="doctor-portrait-wrap">
            <div className="portrait-orbit" aria-hidden="true" />
            <div className="portrait-circle">
              <img
                className="doctor-portrait"
                src={doctorPortrait}
                alt="Portrait of Dr. Gaurav Goyal"
              />
            </div>
            <div className="portrait-label">
              <span className="portrait-label-dot" />
              <span>Here for your care journey</span>
            </div>
            <div className="portrait-side-note">COMPASSION · CLARITY · CARE</div>
          </div>
        </div>
      </section>

      <section className="practice-strip" aria-label="Practice details">
        <div className="container practice-strip-grid">
          <article className="practice-detail">
            <span className="detail-icon" aria-hidden="true">⌖</span>
            <div>
              <span className="detail-label">PRACTICE LOCATION</span>
              <h2>Medanta Hospital, Noida</h2>
              <p>Sector 50, Noida, Uttar Pradesh</p>
            </div>
          </article>
          <article className="practice-detail">
            <span className="detail-icon" aria-hidden="true">↗</span>
            <div>
              <span className="detail-label">CONSULTATIONS</span>
              <h2>Plan your visit</h2>
              <p>Contact the clinic to ask about availability</p>
            </div>
          </article>
          <Link className="practice-action" to="/appointment">
            Book a consultation <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

      <section className="specialties-section section">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">SPECIALIST SERVICES</span>
              <h2>Focused expertise, <em>personal care.</em></h2>
            </div>
            <Link className="text-link" to="/services">
              View all services <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="specialty-grid">
            {services.slice(0, 8).map((service) => (
              <SpecialtyCard key={service.slug} service={service} />
            ))}
          </div>
          <div className="services-more">
            <Link className="button" to="/services">
              Explore all {services.length} services <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="approach-section section">
        <div className="container approach-grid">
          <div className="approach-art" aria-hidden="true">
            <img
              className="approach-art-image"
              src={serviceImages[0]}
              alt=""
              loading="lazy"
              decoding="async"
            />
            <div className="approach-art-ring" />
            <div className="approach-art-card">
              <span>Care that starts<br />with listening.</span>
            </div>
            <span className="approach-art-caption">YOUR HEALTH, YOUR QUESTIONS, YOUR CARE</span>
          </div>
          <div className="approach-copy">
            <span className="eyebrow">A THOUGHTFUL APPROACH</span>
            <h2>Expertise matters.<br /><em>So does being heard.</em></h2>
            <p>
              A diagnosis can bring many questions. Every consultation is an
              opportunity to understand what matters to you, discuss your care
              options, and make informed decisions together.
            </p>
            <p>
              You can use the visit to review relevant reports, clarify
              unfamiliar terms, and identify questions to discuss with your
              care team. Recommendations depend on your individual assessment.
            </p>
            <ul className="reason-list">
              {reasons.map((reason) => (
                <li key={reason}><span aria-hidden="true">✓</span>{reason}</li>
              ))}
            </ul>
            <Link className="button" to="/about">
              About Dr. Goyal <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="consultation-cta">
        <div className="container consultation-cta-inner">
          <div>
            <span className="eyebrow">TAKE THE NEXT STEP</span>
            <h2>Let’s talk about your care.</h2>
            <p>Get in touch with the clinic to ask about a consultation.</p>
          </div>
          <Link className="button button-gold" to="/appointment">
            Request a consultation <span aria-hidden="true">→</span>
          </Link>
        </div>
      </section>

    </>
  );
}
