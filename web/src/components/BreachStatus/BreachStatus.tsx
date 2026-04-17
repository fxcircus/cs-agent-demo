import React, { useState, useEffect } from 'react';
import { breachSnoozeService } from '../../services/breachSnoozeService';
import { BreachSnoozeDialog } from '../BreachSnoozeDialog/BreachSnoozeDialog';
import './BreachStatus.css';

interface BreachStatusProps {
  companyId: string;
  companyName: string;
  isBreaching: boolean;
  initialIgnoreStatus?: boolean;
  onStatusChange?: (snoozed: boolean) => void;
  currentUser?: string;
}

export const BreachStatus: React.FC<BreachStatusProps> = ({ 
  companyId, 
  companyName, 
  isBreaching,
  initialIgnoreStatus = false,
  onStatusChange,
  currentUser
}) => {
  const [isSnoozed, setIsSnoozed] = useState(() => 
    breachSnoozeService.isBreachSnoozed(companyId) || initialIgnoreStatus
  );
  const [snoozeData, setSnoozeData] = useState(() => 
    breachSnoozeService.getSnoozeData(companyId)
  );
  const [showSnoozeDialog, setShowSnoozeDialog] = useState(false);

  // Update state when companyId changes (switching between clients)
  useEffect(() => {
    const snoozed = breachSnoozeService.isBreachSnoozed(companyId);
    setIsSnoozed(snoozed || initialIgnoreStatus);
    setSnoozeData(breachSnoozeService.getSnoozeData(companyId));
  }, [companyId, initialIgnoreStatus]);

  useEffect(() => {
    // Listen for breach snooze updates
    const handleUpdate = (event: CustomEvent) => {
      if (event.detail.clientId === companyId || event.detail.expired || event.detail.cleared) {
        const snoozed = breachSnoozeService.isBreachSnoozed(companyId);
        setIsSnoozed(snoozed);
        setSnoozeData(breachSnoozeService.getSnoozeData(companyId));
        if (onStatusChange) {
          onStatusChange(snoozed);
        }
      }
    };

    const handleExpired = (event: CustomEvent) => {
      if (event.detail.clientId === companyId) {
        setIsSnoozed(false);
        setSnoozeData(null);
        if (onStatusChange) {
          onStatusChange(false);
        }
      }
    };

    window.addEventListener('breach-snooze-updated', handleUpdate as EventListener);
    window.addEventListener('breach-snooze-expired', handleExpired as EventListener);
    
    return () => {
      window.removeEventListener('breach-snooze-updated', handleUpdate as EventListener);
      window.removeEventListener('breach-snooze-expired', handleExpired as EventListener);
    };
  }, [companyId, onStatusChange]);

  const handleSnoozeClick = () => {
    setShowSnoozeDialog(true);
  };

  const handleUnsnooze = () => {
    breachSnoozeService.unsnoozeBreaches(companyId);
    setIsSnoozed(false);
    setSnoozeData(null);
    if (onStatusChange) {
      onStatusChange(false);
    }
  };

  const handleSnoozeComplete = () => {
    const snoozed = breachSnoozeService.isBreachSnoozed(companyId);
    setIsSnoozed(snoozed);
    setSnoozeData(breachSnoozeService.getSnoozeData(companyId));
    if (onStatusChange) {
      onStatusChange(snoozed);
    }
  };

  const getTimeUntilText = () => {
    if (!snoozeData) return '';
    return breachSnoozeService.getTimeUntilExpiration(snoozeData.snoozedUntil);
  };

  if (!isBreaching && !isSnoozed) {
    return null; // Don't show anything if not breaching
  }

  return (
    <>
      <div className={`breach-status ${isSnoozed ? 'snoozed' : 'active'}`}>
        <div className="breach-status-content">
          <div className="breach-status-info">
            {isSnoozed ? (
              <>
                <span className="breach-icon">😴</span>
                <span className="breach-text">Snoozed for {getTimeUntilText()}</span>
                <span className="breach-company">({companyName})</span>
              </>
            ) : (
              <>
                <span className="breach-icon">⚠️</span>
                <span className="breach-text">Breaching</span>
                <span className="breach-company">({companyName})</span>
              </>
            )}
          </div>
          
          <button 
            onClick={isSnoozed ? handleUnsnooze : handleSnoozeClick}
            className={`breach-toggle-btn ${isSnoozed ? 'unsnooze' : 'snooze'}`}
          >
            {isSnoozed ? 'Cancel Snooze' : 'Snooze Alert'}
          </button>
        </div>
        
        {isSnoozed && snoozeData && (
          <div className="breach-snoozed-note">
            <div className="snooze-details">
              This client's breaches are snoozed and won't appear in breach filters.
              {snoozeData.note && (
                <div className="snooze-note">
                  <span className="snooze-note-label">Note:</span> {snoozeData.note}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {showSnoozeDialog && (
        <BreachSnoozeDialog
          companyId={companyId}
          companyName={companyName}
          onClose={() => setShowSnoozeDialog(false)}
          onSnooze={handleSnoozeComplete}
          currentUser={currentUser}
        />
      )}
    </>
  );
};