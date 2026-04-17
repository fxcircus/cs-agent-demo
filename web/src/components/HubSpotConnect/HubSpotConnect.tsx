import React, { useState, useEffect } from 'react';
import { useAuth } from '../../auth/MockAuthProvider';
import { hubspotService } from '../../services/hubspotService';
import './HubSpotConnect.css';

export const HubSpotConnect: React.FC = () => {
  const { user } = useAuth();
  const [connectionStatus, setConnectionStatus] = useState<'loading' | 'connected' | 'disconnected'>('loading');
  const [accountInfo, setAccountInfo] = useState<any>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [tokenInfo, setTokenInfo] = useState<{ expiresAt: Date | null, minutesRemaining: number | null }>({ 
    expiresAt: null, 
    minutesRemaining: null 
  });
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    checkConnectionStatus();
    
    // Listen for connection events
    const handleConnected = () => {
      checkConnectionStatus();
    };
    
    window.addEventListener('hubspot-connected', handleConnected);
    
    // Set up interval to update token expiration display
    const interval = setInterval(() => {
      if (connectionStatus === 'connected') {
        const info = hubspotService.getTokenExpirationInfo();
        setTokenInfo(info);
      }
    }, 30000); // Update every 30 seconds
    
    return () => {
      window.removeEventListener('hubspot-connected', handleConnected);
      clearInterval(interval);
    };
  }, [connectionStatus]);

  const checkConnectionStatus = async () => {
    try {
      const status = await hubspotService.getConnectionStatus();
      setConnectionStatus(status.connected ? 'connected' : 'disconnected');
      if (status.accountInfo) {
        setAccountInfo(status.accountInfo);
      }
      // Also get token expiration info
      if (status.connected) {
        const info = hubspotService.getTokenExpirationInfo();
        setTokenInfo(info);
      }
    } catch (error) {
      console.error('Failed to check HubSpot status:', error);
      setConnectionStatus('disconnected');
    }
  };
  
  const handleRefreshToken = async () => {
    setIsRefreshing(true);
    try {
      const success = await hubspotService.forceTokenRefresh();
      if (success) {
        // Update token info after refresh
        const info = hubspotService.getTokenExpirationInfo();
        setTokenInfo(info);
        
        // Show success message
        const message = document.createElement('div');
        message.style.cssText = `
          position: fixed;
          top: 20px;
          right: 20px;
          background: #28a745;
          color: white;
          padding: 15px 20px;
          border-radius: 5px;
          z-index: 1000;
        `;
        message.textContent = '✅ Token refreshed successfully!';
        document.body.appendChild(message);
        setTimeout(() => message.remove(), 3000);
      } else {
        throw new Error('Refresh failed');
      }
    } catch (error) {
      console.error('Failed to refresh token:', error);
      // Show error message
      const message = document.createElement('div');
      message.style.cssText = `
        position: fixed;
        top: 20px;
        right: 20px;
        background: #dc3545;
        color: white;
        padding: 15px 20px;
        border-radius: 5px;
        z-index: 1000;
      `;
      message.textContent = '❌ Failed to refresh token';
      document.body.appendChild(message);
      setTimeout(() => message.remove(), 3000);
    } finally {
      setIsRefreshing(false);
    }
  };

  const handleConnect = async () => {
    setIsConnecting(true);
    try {
      const { authUrl } = await hubspotService.initiateConnection();
      // Redirect to HubSpot OAuth
      window.location.href = authUrl;
    } catch (error) {
      console.error('Failed to connect to HubSpot:', error);
      setIsConnecting(false);
    }
  };

  const handleDisconnect = async () => {
    if (window.confirm('Are you sure you want to disconnect from HubSpot?')) {
      try {
        await hubspotService.disconnect();
        setConnectionStatus('disconnected');
        setAccountInfo(null);
      } catch (error) {
        console.error('Failed to disconnect:', error);
      }
    }
  };

  if (connectionStatus === 'loading') {
    return <div className="hubspot-loading">Checking HubSpot connection...</div>;
  }

  return (
    <div className="hubspot-connect">
      {connectionStatus === 'connected' ? (
        <div className="hubspot-connected">
          <div className="connection-status">
            <span className="status-icon">✅</span>
            <span>Connected to HubSpot</span>
          </div>
          {accountInfo && (
            <div className="account-info">
              <p><strong>Account:</strong> {accountInfo.accountName}</p>
              <p><strong>Portal ID:</strong> {accountInfo.portalId}</p>
              <p><strong>Connected:</strong> {new Date(accountInfo.connectedAt).toLocaleDateString()}</p>
            </div>
          )}
          
          {/* Token expiration info */}
          {tokenInfo.expiresAt && (
            <div className="token-info" style={{
              marginTop: '15px',
              padding: '10px',
              background: tokenInfo.minutesRemaining! <= 5 ? '#fee' : '#f0f8ff',
              borderRadius: '5px',
              fontSize: '14px'
            }}>
              <p style={{ margin: '5px 0' }}>
                <strong>Token Status:</strong>{' '}
                {tokenInfo.minutesRemaining! > 5 ? (
                  <span style={{ color: '#28a745' }}>✅ Valid</span>
                ) : (
                  <span style={{ color: '#dc3545' }}>⚠️ Expiring Soon</span>
                )}
              </p>
              <p style={{ margin: '5px 0' }}>
                <strong>Expires:</strong> {tokenInfo.expiresAt.toLocaleString()}
              </p>
              <p style={{ margin: '5px 0' }}>
                <strong>Time Remaining:</strong> {tokenInfo.minutesRemaining} minutes
              </p>
              {tokenInfo.minutesRemaining! <= 25 && (
                <button
                  onClick={handleRefreshToken}
                  disabled={isRefreshing}
                  style={{
                    marginTop: '10px',
                    background: '#007bff',
                    color: 'white',
                    border: 'none',
                    padding: '8px 16px',
                    borderRadius: '4px',
                    cursor: isRefreshing ? 'not-allowed' : 'pointer',
                    opacity: isRefreshing ? 0.6 : 1
                  }}
                >
                  {isRefreshing ? '🔄 Refreshing...' : '🔄 Refresh Token'}
                </button>
              )}
            </div>
          )}
          
          <button onClick={handleDisconnect} className="disconnect-btn" style={{ marginTop: '15px' }}>
            Disconnect HubSpot
          </button>
        </div>
      ) : (
        <div className="hubspot-disconnected">
          <div className="connection-prompt">
            <h3>Connect to HubSpot</h3>
            <p>Connect your HubSpot account to enable notes and task management.</p>
            <button onClick={handleConnect} disabled={isConnecting} className="connect-btn">
              {isConnecting ? 'Connecting...' : 'Connect to HubSpot'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};