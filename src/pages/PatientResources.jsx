export default function PatientResources() {
  return (
    <section className="page-section">
      <div className="container narrow">
        <span className="eyebrow">BEFORE YOUR VISIT</span>
        <h1>Helpful notes for <em>patients.</em></h1>
        <p className="page-lead">
          A few simple preparations can help you make the most of your consultation.
        </p>
        <div className="resource-list">
          <article className="info-panel">
            <h2>Preparing for your visit</h2>
            <p>Bring relevant reports, investigation results, a current medication list, and questions you would like to discuss. If you have many documents, keep them together in date order so they are easier to review.</p>
          </article>
          <article className="info-panel">
            <h2>Appointments and changes</h2>
            <p>Contact the office directly to confirm your appointment or ask about rescheduling. Check the visit time, hospital location, and any instructions before you travel.</p>
          </article>
          <article className="info-panel">
            <h2>Make a question list</h2>
            <p>Write down the topics that matter most to you, including questions about findings, options, or next steps. A trusted person may join you if that would help you remember the discussion.</p>
          </article>
          <article className="info-panel">
            <h2>Privacy reminder</h2>
            <p>The appointment form prepares a WhatsApp message with your contact details and request. Review it before sending, and do not include confidential health records or detailed medical information in the message.</p>
          </article>
        </div>
      </div>
    </section>
  );
}
