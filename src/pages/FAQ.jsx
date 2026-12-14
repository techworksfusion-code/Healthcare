import { Link } from "react-router-dom";

const questions = [
  {
    question: "How do I request a consultation?",
    answer: "Use the consultation request form or contact the clinic directly. The clinic will confirm availability and appointment details.",
  },
  {
    question: "What should I bring to my appointment?",
    answer: "Bring relevant previous reports, scan results, a list of medicines, and any questions you want to discuss. Contact the clinic if you need specific instructions.",
  },
  {
    question: "Can I request a second opinion?",
    answer: "You can request an appointment to discuss another opinion. Bring copies of relevant reports and the treatment plan you would like reviewed.",
  },
  {
    question: "Does the online form confirm my appointment?",
    answer: "No. The form prepares a WhatsApp message for you to review and send. The clinic will acknowledge the request after receiving it; your appointment time is confirmed only when the clinic confirms availability.",
  },
  {
    question: "Can I use the form for urgent medical problems?",
    answer: "No. The form is not monitored for emergencies. Contact local emergency services or seek urgent medical care if you need immediate assistance.",
  },
  {
    question: "Can I send medical reports through this website?",
    answer: "Please do not submit confidential reports or detailed medical information through this website. Bring relevant documents to your appointment or ask the clinic which approved channel to use.",
  },
  {
    question: "Does the website provide a diagnosis?",
    answer: "No. Website information is general and cannot assess your individual health. Discuss your symptoms and questions with a qualified clinician.",
  },
];

export default function FAQ() {
  return (
    <section className="page-section">
      <div className="container narrow">
        <span className="eyebrow">HELPFUL INFORMATION</span>
        <h1>Frequently asked <em>questions.</em></h1>
        <p className="page-lead">
          Practical answers to common questions about arranging and preparing for a visit.
        </p>
        <div className="faq-list">
          {questions.map(({ question, answer }) => (
            <details className="faq-item" key={question}>
              <summary>{question}<span aria-hidden="true">+</span></summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
        <p className="faq-contact">
          Need more help? <Link to="/contact">Contact the clinic</Link>.
        </p>
      </div>
    </section>
  );
}
