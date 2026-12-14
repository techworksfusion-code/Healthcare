import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import services from "../data/services.js";

export default function ConsultationForm() {
  const [searchParams] = useSearchParams();
  const [whatsAppUrl, setWhatsAppUrl] = useState("");

  function handleSubmit(event) {
    event.preventDefault();

    const formData = new FormData(event.currentTarget);
    const serviceSelect = event.currentTarget.elements.namedItem("service");
    const serviceName = serviceSelect.selectedOptions[0].textContent;
    const preferredDate = formData.get("preferredDate");
    const note = formData.get("message");
    const message = [
      "Consultation request",
      `Name: ${formData.get("name")}`,
      `Phone: ${formData.get("phone")}`,
      `WhatsApp: ${formData.get("whatsapp")}`,
      `Email: ${formData.get("email")}`,
      `Area of care: ${serviceName}`,
      ...(preferredDate ? [`Preferred date: ${preferredDate}`] : []),
      ...(note ? [`Note: ${note}`] : []),
    ].join("\n");

    setWhatsAppUrl(`https://wa.me/918968507514?text=${encodeURIComponent(message)}`);
  }

  return (
    <form
      className="form-card consultation-form"
      onSubmit={handleSubmit}
      onChange={() => setWhatsAppUrl("")}
    >
      <label>
        Full name
        <input name="name" autoComplete="name" required />
      </label>
      <div className="form-row">
        <label>
          Phone number
          <input name="phone" type="tel" autoComplete="tel" required />
        </label>
        <label>
          Email address
          <input name="email" type="email" autoComplete="email" required />
        </label>
      </div>
      <label>
        WhatsApp number
        <span className="optional">+91 is prefilled; enter your 10-digit mobile number.</span>
        <input
          name="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          defaultValue="+91"
          maxLength={13}
          pattern="[+]91[6-9][0-9]{9}"
          title="Enter a valid 10-digit Indian mobile number after +91."
          required
        />
      </label>
      <div className="form-row">
        <label>
          Area of care
          <select name="service" defaultValue={searchParams.get("service") || ""} required>
            <option value="" disabled>Select a service</option>
            {services.map((service) => (
              <option value={service.slug} key={service.slug}>{service.title}</option>
            ))}
          </select>
        </label>
        <label>
          Preferred date
          <input name="preferredDate" type="date" />
        </label>
      </div>
      <label>
        Brief note <span className="optional">(optional; do not include sensitive medical details)</span>
        <textarea name="message" rows="4" maxLength="500" />
      </label>
      <label className="consent-label">
        <input name="contactConsent" type="checkbox" required />
        <span>I agree to share these details with the clinic via WhatsApp and to be contacted about this request.</span>
      </label>
      <button className="button" type="submit">
        Continue to WhatsApp <span aria-hidden="true">→</span>
      </button>
      <p className="form-disclaimer">
        Review the prepared message before sending it. Do not include sensitive
        medical details in the optional note.
      </p>
      {whatsAppUrl && (
        <p className="form-success" role="status">
          Your message is ready.{" "}
          <a href={whatsAppUrl} target="_blank" rel="noreferrer">
            Open WhatsApp and tap Send to submit your request.
          </a>{" "}
          Once received, the clinic will acknowledge it at the WhatsApp number you provided.
        </p>
      )}
    </form>
  );
}
