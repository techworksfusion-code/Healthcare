import { useState } from "react";
import { useSearchParams } from "react-router-dom";
import { clinicWhatsAppUrl } from "../data/clinicContact.js";
import services from "../data/services.js";

export default function ConsultationForm() {
  const [searchParams] = useSearchParams();
  const [whatsAppUrl, setWhatsAppUrl] = useState("");
  const [submissionState, setSubmissionState] = useState("idle");
  const [submissionMessage, setSubmissionMessage] = useState("");

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmissionState("submitting");
    setSubmissionMessage("");
    setWhatsAppUrl("");

    const form = event.currentTarget;
    const formData = new FormData(form);
    const serviceSelect = form.elements.namedItem("service");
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
    const fallbackUrl = `${clinicWhatsAppUrl}?text=${encodeURIComponent(message)}`;
    const apiBaseUrl = (import.meta.env.VITE_API_URL || "http://127.0.0.1:8000/api").replace(/\/$/, "");

    try {
      const response = await fetch(`${apiBaseUrl}/appointments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.get("name"),
          phone: formData.get("phone"),
          whatsapp: formData.get("whatsapp"),
          email: formData.get("email"),
          service_slug: formData.get("service"),
          service_title: serviceName,
          preferred_date: preferredDate || null,
          message: note || null,
          contact_consent: formData.get("contactConsent") === "on",
          website: "",
        }),
      });

      if (!response.ok) {
        const data = await response.json().catch(() => null);
        const detail = Array.isArray(data?.detail) ? data.detail[0]?.msg : data?.detail;
        throw new Error(detail || "The clinic could not receive your request right now.");
      }

      setSubmissionState("success");
      setSubmissionMessage("Your consultation request has been received. The clinic will contact you shortly.");
      form.reset();
    } catch (error) {
      setSubmissionState("fallback");
      setSubmissionMessage(error.message || "The clinic could not receive your request right now.");
      setWhatsAppUrl(fallbackUrl);
    }
  }

  return (
    <form
      className="form-card consultation-form"
      onSubmit={handleSubmit}
      onChange={() => {
        setWhatsAppUrl("");
        if (submissionState !== "submitting") setSubmissionState("idle");
      }}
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
        <input name="whatsapp" type="tel" inputMode="tel" autoComplete="tel" defaultValue="+91" maxLength={13} pattern="[+]91[6-9][0-9]{9}" title="Enter a valid 10-digit Indian mobile number after +91." required />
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
          <input name="preferredDate" type="date" min={new Date().toLocaleDateString("en-CA")} />
        </label>
      </div>
      <label>
        Brief note <span className="optional">(optional; do not include sensitive medical details)</span>
        <textarea name="message" rows="4" maxLength="500" />
      </label>
      <label className="consent-label">
        <input name="contactConsent" type="checkbox" required />
        <span>I agree to share these details with the clinic and to be contacted about this request.</span>
      </label>
      <button className="button" type="submit" disabled={submissionState === "submitting"}>
        {submissionState === "submitting" ? "Sending request…" : "Request consultation"}
      </button>
      <p className="form-disclaimer">Do not include sensitive medical details in the optional note.</p>
      {submissionState === "success" && (
        <p className="form-success" role="status">{submissionMessage}</p>
      )}
      {whatsAppUrl && submissionState === "fallback" && (
        <p className="form-success" role="status">
          {submissionMessage} You can still send it directly by WhatsApp.{" "}
          <a href={whatsAppUrl} target="_blank" rel="noreferrer">Open WhatsApp and tap Send.</a>
        </p>
      )}
    </form>
  );
}
