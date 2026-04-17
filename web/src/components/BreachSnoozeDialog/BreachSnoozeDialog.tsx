import React, { useState } from 'react';
import { breachSnoozeService, SnoozeOption } from '../../services/breachSnoozeService';
import './BreachSnoozeDialog.css';

interface BreachSnoozeDialogProps {
  companyId: string;
  companyName: string;
  onClose: () => void;
  onSnooze: () => void;
  currentUser?: string;
}

export const BreachSnoozeDialog: React.FC<BreachSnoozeDialogProps> = ({
  companyId,
  companyName,
  onClose,
  onSnooze,
  currentUser
}) => {
  const [selectedOption, setSelectedOption] = useState<SnoozeOption | null>(null);
  const [customDate, setCustomDate] = useState<string>('');
  const [customTime, setCustomTime] = useState<string>('09:00');
  const [note, setNote] = useState<string>('');
  const [error, setError] = useState<string>('');

  const handleSnooze = () => {
    if (!selectedOption) {
      setError('Please select a snooze option');
      return;
    }

    try {
      let customDateTime: Date | undefined;
      
      if (selectedOption === 'custom') {
        if (!customDate) {
          setError('Please select a date');
          return;
        }
        
        // Combine date and time
        customDateTime = new Date(`${customDate}T${customTime}`);
        
        // Validate it's in the future
        if (customDateTime <= new Date()) {
          setError('Please select a future date and time');
          return;
        }
      }

      // Apply the snooze
      breachSnoozeService.snoozeBreaches(
        companyId,
        companyName,
        selectedOption,
        customDateTime,
        note.trim() || undefined,
        currentUser
      );

      onSnooze();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to snooze breach');
    }
  };

  const getMinDateTime = () => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 1); // At least 1 minute in the future
    return now.toISOString().slice(0, 16);
  };

  const getMinDate = () => {
    return new Date().toISOString().split('T')[0];
  };

  const getOptionLabel = (option: SnoozeOption): string => {
    switch (option) {
      case 'tomorrow':
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        return `Tomorrow (${tomorrow.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })})`;
      
      case 'next-week':
        const nextWeek = new Date();
        nextWeek.setDate(nextWeek.getDate() + 7);
        return `Next Week (${nextWeek.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`;
      
      case 'next-month':
        const nextMonth = new Date();
        nextMonth.setMonth(nextMonth.getMonth() + 1);
        return `Next Month (${nextMonth.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })})`;
      
      case 'forever':
        return 'Forever (until manually cleared)';
      
      case 'custom':
        return 'Pick date & time';
      
      default:
        return option;
    }
  };

  return (
    <div className="breach-snooze-dialog-overlay" onClick={onClose}>
      <div className="breach-snooze-dialog" onClick={(e) => e.stopPropagation()}>
        <div className="breach-snooze-header">
          <h3>Snooze Breach Alert</h3>
          <button className="breach-snooze-close" onClick={onClose}>×</button>
        </div>

        <div className="breach-snooze-company">
          <span className="company-label">Company:</span>
          <span className="company-name">{companyName}</span>
        </div>

        <div className="breach-snooze-options">
          <label className="snooze-option-label">Snooze until:</label>
          
          <div className="snooze-options-grid">
            {(['tomorrow', 'next-week', 'next-month', 'forever', 'custom'] as SnoozeOption[]).map((option) => (
              <label key={option} className={`snooze-option ${selectedOption === option ? 'selected' : ''}`}>
                <input
                  type="radio"
                  name="snoozeOption"
                  value={option}
                  checked={selectedOption === option}
                  onChange={() => setSelectedOption(option)}
                />
                <span className="snooze-option-text">
                  {option === 'tomorrow' && '⏰'}
                  {option === 'next-week' && '📅'}
                  {option === 'next-month' && '📆'}
                  {option === 'forever' && '♾️'}
                  {option === 'custom' && '🎯'}
                  {' '}{getOptionLabel(option)}
                </span>
              </label>
            ))}
          </div>

          {selectedOption === 'custom' && (
            <div className="custom-datetime-inputs">
              <div className="datetime-input-group">
                <label htmlFor="customDate">Date:</label>
                <input
                  type="date"
                  id="customDate"
                  value={customDate}
                  min={getMinDate()}
                  onChange={(e) => setCustomDate(e.target.value)}
                  className="custom-date-input"
                />
              </div>
              <div className="datetime-input-group">
                <label htmlFor="customTime">Time:</label>
                <input
                  type="time"
                  id="customTime"
                  value={customTime}
                  onChange={(e) => setCustomTime(e.target.value)}
                  className="custom-time-input"
                />
              </div>
            </div>
          )}
        </div>

        <div className="breach-snooze-note">
          <label htmlFor="snoozeNote">Note (optional):</label>
          <textarea
            id="snoozeNote"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Add a note about why this is being snoozed..."
            maxLength={500}
            rows={3}
            className="snooze-note-input"
          />
          <span className="note-char-count">{note.length}/500</span>
        </div>

        {error && (
          <div className="breach-snooze-error">
            ⚠️ {error}
          </div>
        )}

        <div className="breach-snooze-actions">
          <button onClick={onClose} className="breach-snooze-cancel">
            Cancel
          </button>
          <button 
            onClick={handleSnooze} 
            className="breach-snooze-confirm"
            disabled={!selectedOption}
          >
            Snooze Breach
          </button>
        </div>
      </div>
    </div>
  );
};