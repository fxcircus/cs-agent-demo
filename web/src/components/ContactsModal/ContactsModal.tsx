import React, { useState } from 'react';
import './ContactsModal.css';

interface ContactsModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientName: string;
  contacts: string[];
}

export const ContactsModal: React.FC<ContactsModalProps> = ({ 
  isOpen, 
  onClose, 
  clientName, 
  contacts 
}) => {
  const [copiedEmail, setCopiedEmail] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopyEmail = (email: string) => {
    navigator.clipboard.writeText(email).then(() => {
      setCopiedEmail(email);
      setTimeout(() => setCopiedEmail(null), 2000);
    });
  };

  const handleEmailClick = (email: string) => {
    window.location.href = `mailto:${email}`;
  };

  // Parse and clean email addresses
  const emailList = contacts
    .flatMap(contact => {
      // Remove quotes and split by common delimiters
      const cleaned = contact.replace(/["']/g, '');
      return cleaned.split(/[,;|\n]/);
    })
    .map(email => email.trim())
    .filter(email => email && email.includes('@'))
    .filter((email, index, self) => self.indexOf(email) === index); // Remove duplicates

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content contacts-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>📧 Contacts for {clientName}</h2>
          <button className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        
        <div className="modal-body">
          {emailList.length > 0 ? (
            <div className="contacts-list">
              {emailList.map((email, index) => (
                <div key={index} className="contact-item">
                  <span className="contact-email">{email}</span>
                  <div className="contact-actions">
                    <button
                      className={`copy-btn ${copiedEmail === email ? 'copied' : ''}`}
                      onClick={() => handleCopyEmail(email)}
                      title="Copy email"
                    >
                      {copiedEmail === email ? '✓' : '📋'}
                    </button>
                    <button
                      className="email-btn"
                      onClick={() => handleEmailClick(email)}
                      title="Send email"
                    >
                      ✉️
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="no-contacts">
              <p>No contact emails found for this client.</p>
            </div>
          )}
        </div>
        
        <div className="modal-footer">
          <div className="contact-count">
            {emailList.length} contact{emailList.length !== 1 ? 's' : ''} found
          </div>
          <button className="close-button" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
};