import { Link } from "react-router-dom";
import { getServiceImage } from "../data/clinicImages.js";

export default function SpecialtyCard({ service }) {
  const image = getServiceImage(service.number);

  return (
    <article className="specialty-card service-specialty-card">
      {image && (
        <img
          className="specialty-image"
          src={image}
          alt=""
          loading="lazy"
          decoding="async"
        />
      )}
      <span className="specialty-number">{service.number}</span>
      <div className="service-specialty-content">
        <span className="specialty-symbol" aria-hidden="true">✳</span>
        <h3>{service.title}</h3>
        <p>{service.summary}</p>
        <Link to={`/services/${service.slug}`} aria-label={`Learn about ${service.title}`}>
          Learn more <span aria-hidden="true">↗</span>
        </Link>
      </div>
    </article>
  );
}
