import { Link } from "react-router-dom";
import SpecialtyCard from "../components/SpecialtyCard.jsx";
import services from "../data/services.js";

export default function Services() {
  return (
    <section className="page-section">
      <div className="container">
        <span className="eyebrow">SPECIALIST SERVICES</span>
        <h1>Focused care for <em>head and neck conditions.</em></h1>
        <p className="page-lead">
          Explore the areas you can ask about during a consultation. Your
          clinician will discuss what may be appropriate for your individual needs.
          Each service page offers general background, common reasons people
          seek an assessment, and topics you may wish to discuss. These pages cannot
          determine a diagnosis or replace advice based on an individual
          examination and medical history.
        </p>
        <div className="specialty-grid services-grid">
          {services.map((service) => (
            <SpecialtyCard key={service.slug} service={service} />
          ))}
        </div>
        <Link className="button" to="/appointment">Request a consultation <span aria-hidden="true">→</span></Link>
      </div>
    </section>
  );
}
