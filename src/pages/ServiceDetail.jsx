import { Link, Navigate, useParams } from "react-router-dom";
import SpecialtyCard from "../components/SpecialtyCard.jsx";
import { getServiceImage } from "../data/clinicImages.js";
import services from "../data/services.js";

function ContentCards({ items, className = "" }) {
  return (
    <div className={`service-content-grid ${className}`}>
      {items.map((item, index) => {
        const [title, description] = Array.isArray(item) ? item : [item, ""];
        return (
        <article className="service-content-card" key={title}>
          <span className="content-card-number">{String(index + 1).padStart(2, "0")}</span>
          <h3>{title}</h3>
          {description && <p>{description}</p>}
        </article>
        );
      })}
    </div>
  );
}

export default function ServiceDetail({ aliasSlug }) {
  const { slug } = useParams();
  const requestedSlug = slug || aliasSlug;
  const service = services.find(
    (item) => item.slug === requestedSlug || item.aliases?.includes(requestedSlug),
  );

  if (!service) return <Navigate to="/services" replace />;

  const detail = service.detail;
  const suppliedServiceImage = getServiceImage(service.number);
  const serviceImage = service.image || suppliedServiceImage || "/assets/images/service-illustration-placeholder.svg";
  const hasServiceImage = Boolean(service.image || suppliedServiceImage);
  const relatedServices = services
    .filter((item) => item.slug !== service.slug)
    .slice(0, 3);

  return (
    <>
      <section className="service-hero">
        <div className="container service-hero-inner">
          <span className="service-category">
            <span aria-hidden="true">✧</span> {service.category}
          </span>
          <h1>{detail.heroTitle}</h1>
          <p>{service.summary}</p>
          <div className="service-hero-actions">
            <Link className="button service-button-light" to={`/appointment?service=${service.slug}`}>
              Request an appointment <span aria-hidden="true">→</span>
            </Link>
            <Link className="button service-button-outline" to="/contact">
              Contact the clinic <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="service-overview-section section">
        <div className="container service-overview-grid">
          <div className="service-overview-copy">
            <span className="eyebrow">OVERVIEW</span>
            <h2>{detail.introTitle}</h2>
            <p>{detail.intro}</p>
            <p className="medical-note">
              This page provides general information only. It is not a diagnosis
              or treatment recommendation.
            </p>
            <Link className="button" to={`/appointment?service=${service.slug}`}>
              Discuss your concerns <span aria-hidden="true">→</span>
            </Link>
          </div>
          <figure className="service-image-frame">
            <img
              src={serviceImage}
              alt=""
            />
            {!hasServiceImage && (
              <figcaption>
                Replace with a clinic-approved, service-relevant image.
              </figcaption>
            )}
          </figure>
        </div>
      </section>

      <section className="service-content-section section">
        <div className="container">
          <div className="service-section-heading">
            <span className="eyebrow">CARE OPTIONS</span>
            <h2>{detail.approachTitle}</h2>
            <p>{detail.approachLead}</p>
          </div>
          <ContentCards items={detail.approaches} />
          <p className="service-disclaimer">
            The options discussed depend on clinical assessment and may not be
            suitable for every patient.
          </p>
        </div>
      </section>

      <section className="service-symptoms-section section">
        <div className="container">
          <div className="service-section-heading">
            <span className="eyebrow">WHEN TO SEEK ADVICE</span>
            <h2>{detail.symptomsTitle}</h2>
            <p>{detail.symptomsLead}</p>
          </div>
          <div className="symptom-grid">
            {detail.symptoms.map((symptom, index) => (
              <article className="symptom-card" key={symptom}>
                <span>{String(index + 1).padStart(2, "0")}</span>
                <p>{symptom}</p>
              </article>
            ))}
          </div>
          <p className="service-disclaimer">
            If symptoms are severe or urgent, seek urgent medical care rather
            than waiting for a routine appointment.
          </p>
        </div>
      </section>

      <section className="service-content-section section">
        <div className="container">
          <div className="service-section-heading">
            <span className="eyebrow">YOUR APPOINTMENT</span>
            <h2>{detail.evaluationTitle}</h2>
            <p>{detail.evaluationLead}</p>
          </div>
          <ContentCards items={detail.evaluation} className="evaluation-grid" />
        </div>
      </section>

      <section className="service-recovery-section section">
        <div className="container">
          <div className="service-section-heading">
            <span className="eyebrow">ONGOING SUPPORT</span>
            <h2>{detail.recoveryTitle}</h2>
            <p>{detail.recoveryLead}</p>
          </div>
          <ContentCards items={detail.recovery} className="recovery-grid" />
          <div className="service-cta-inline">
            <p>Have questions about this service?</p>
            <Link className="button" to={`/appointment?service=${service.slug}`}>
              Request a consultation <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
      </section>

      <section className="service-faq-section section">
        <div className="container service-faq-layout">
          <div className="service-section-heading">
            <span className="eyebrow">HELPFUL INFORMATION</span>
            <h2>Frequently asked questions</h2>
            <p>These general answers are not a substitute for advice about your individual situation.</p>
            <Link className="text-link" to="/faq">
              Visit all FAQs <span aria-hidden="true">→</span>
            </Link>
          </div>
          <div className="faq-list">
            {detail.faqs.map(([question, answer]) => (
              <details className="faq-item" key={question}>
                <summary>{question}<span aria-hidden="true">+</span></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      <section className="related-services-section section">
        <div className="container">
          <div className="section-heading">
            <div>
              <span className="eyebrow">EXPLORE MORE</span>
              <h2>Related specialist <em>services.</em></h2>
            </div>
            <Link className="text-link" to="/services">All services <span aria-hidden="true">→</span></Link>
          </div>
          <div className="specialty-grid related-service-grid">
            {relatedServices.map((related) => (
              <SpecialtyCard service={related} key={related.slug} />
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
