import ConsultationForm from "../components/ConsultationForm.jsx";

export default function Appointment() {
  return (
    <section className="page-section">
      <div className="container form-layout">
        <div>
          <span className="eyebrow">CONSULTATION REQUEST</span>
          <h1>Let’s plan your <em>next step.</em></h1>
          <p className="page-lead">
            Share your contact details and preferred area of care. The form
            prepares a WhatsApp message for the clinic, which you can review
            and send from WhatsApp.
          </p>
          <p>
            Before starting, consider which concern you would like to discuss
            and note any questions you want answered. Bring relevant reports
            and investigation results to your visit rather than including
            sensitive medical details in this form.
          </p>
          <div className="info-panel">
            <h2>For urgent medical needs</h2>
            <p>This website is not monitored for emergencies. Contact local emergency services or seek urgent medical care.</p>
          </div>
          <p>
            After you send your WhatsApp request, the clinic will acknowledge it
            at the WhatsApp number you provide. Appointment availability and
            timing will be confirmed by the clinic.
          </p>
        </div>
        <ConsultationForm />
      </div>
    </section>
  );
}
