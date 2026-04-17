import React, { useState } from 'react';
import { navigationService, UserPreferences } from '../services/navigationService';

export const Settings: React.FC = () => {
  const [preferences, setPreferences] = useState<UserPreferences>(navigationService.getPreferences());
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saving' | 'saved'>('idle');

  const handlePreferenceChange = (key: keyof UserPreferences, value: any) => {
    const newPreferences = { ...preferences, [key]: value };
    setPreferences(newPreferences);
    navigationService.savePreferences(newPreferences);
    setSaveStatus('saving');
    if (key === 'autoLoadCSV' || key === 'refreshInterval') {
      window.dispatchEvent(new CustomEvent('preferences-changed'));
    }
    setTimeout(() => {
      setSaveStatus('saved');
      setTimeout(() => setSaveStatus('idle'), 2000);
    }, 500);
  };

  const handleResetPreferences = () => {
    navigationService.resetPreferences();
    setPreferences(navigationService.getPreferences());
    setSaveStatus('saved');
    setTimeout(() => setSaveStatus('idle'), 2000);
  };

  return (
    <div style={{ padding: '20px', maxWidth: '800px', margin: '0 auto' }}>
      <div style={{ marginBottom: '20px' }}>
        <button
          onClick={() => window.location.href = '/'}
          style={{
            background: '#6B7280', color: 'white', border: 'none',
            padding: '10px 20px', borderRadius: '5px', cursor: 'pointer',
            fontSize: '14px', display: 'flex', alignItems: 'center', gap: '8px',
          }}
        >
          ← Back to Dashboard
        </button>
      </div>

      <h1>Settings</h1>

      <section style={{ marginTop: '30px' }}>
        <h2>Integrations</h2>
        <div style={{ background: '#fef3c7', border: '1px solid #fbbf24', padding: '16px', borderRadius: '8px', color: '#78350f' }}>
          <strong>Demo mode — HubSpot integration is mocked.</strong>
          <p style={{ margin: '8px 0 0 0', fontSize: '14px' }}>
            In the production app this panel connects to a real HubSpot workspace via OAuth 2.0
            (token refresh every 20 min, notes & tasks synced to the CRM). For the demo, all notes
            and tasks are stored in your browser's localStorage. Clear site data to reset.
          </p>
        </div>
      </section>

      <section style={{ marginTop: '30px' }}>
        <h2>User Preferences</h2>
        <div style={{ background: '#f8f9fa', padding: '20px', borderRadius: '5px', marginBottom: '20px' }}>
          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>Default Landing Page</label>
            <select
              value={preferences.defaultPage}
              onChange={(e) => handlePreferenceChange('defaultPage', e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ddd', fontSize: '14px' }}
            >
              <option value="dashboard">Dashboard</option>
              <option value="clients">Client View</option>
              <option value="csm">CSM View</option>
              <option value="last-visited">Last Visited Page</option>
            </select>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'block', marginBottom: '8px', fontWeight: 'bold' }}>Default CSM View Tab</label>
            <select
              value={preferences.defaultCSMTab}
              onChange={(e) => handlePreferenceChange('defaultCSMTab', e.target.value)}
              style={{ width: '100%', padding: '8px', borderRadius: '4px', border: '1px solid #ddd', fontSize: '14px' }}
            >
              <option value="tasks">📋 Tasks</option>
              <option value="quarterly">📈 Quarterly</option>
              <option value="list">📊 List</option>
              <option value="calendar">📅 Calendar</option>
              <option value="onboarding">🚀 Onboarding</option>
            </select>
          </div>

          <div style={{ marginBottom: '20px' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={preferences.autoLoadCSV}
                onChange={(e) => handlePreferenceChange('autoLoadCSV', e.target.checked)}
                style={{ width: '18px', height: '18px' }}
              />
              <span style={{ fontWeight: 'bold' }}>Auto-load CSV on start</span>
            </label>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
            <button
              onClick={handleResetPreferences}
              style={{
                background: '#6B7280', color: 'white', border: 'none',
                padding: '8px 16px', borderRadius: '4px', cursor: 'pointer', fontSize: '14px',
              }}
            >
              Reset to Defaults
            </button>
            {saveStatus === 'saving' && <span style={{ color: '#FFA500' }}>Saving...</span>}
            {saveStatus === 'saved' && <span style={{ color: '#28a745' }}>✓ Preferences saved</span>}
          </div>
        </div>
      </section>

      <section style={{ marginTop: '30px' }}>
        <h2>About</h2>
        <div style={{ background: '#f8f9fa', padding: '15px', borderRadius: '5px', fontSize: '14px', color: '#666' }}>
          <p><strong>CS Agent Demo</strong> — interview showcase build</p>
          <p style={{ marginTop: '10px' }}>Fictional companies, synthetic usage data, localStorage-only notes.</p>
        </div>
      </section>
    </div>
  );
};
