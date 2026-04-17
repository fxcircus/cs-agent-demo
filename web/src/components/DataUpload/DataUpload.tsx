import React, { useRef, useState } from 'react';
import { DataProcessor } from '../../services/dataProcessor';
import { ClientData } from '../../types';
import './DataUpload.css';

interface DataUploadProps {
  onDataLoaded: (data: ClientData[]) => void;
  isAutoLoadEnabled?: boolean;
  lastAutoLoadTime?: Date | null;
}

export const DataUpload: React.FC<DataUploadProps> = ({ onDataLoaded, isAutoLoadEnabled = false, lastAutoLoadTime }) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);

  const handleFileSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!file.name.endsWith('.csv')) {
      setError('Please select a CSV file');
      return;
    }

    setIsLoading(true);
    setError(null);
    setFileName(file.name);

    try {
      const data = await DataProcessor.parseCSV(file);
      onDataLoaded(data);
    } catch (err) {
      setError('Failed to parse CSV file. Please check the file format.');
      console.error('CSV parsing error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrop = async (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();

    const file = event.dataTransfer.files[0];
    if (!file) return;

    if (!file.name.endsWith('.csv')) {
      setError('Please drop a CSV file');
      return;
    }

    setIsLoading(true);
    setError(null);
    setFileName(file.name);

    try {
      const data = await DataProcessor.parseCSV(file);
      onDataLoaded(data);
    } catch (err) {
      setError('Failed to parse CSV file. Please check the file format.');
      console.error('CSV parsing error:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleClick = () => {
    fileInputRef.current?.click();
  };

  const handleClear = () => {
    setFileName(null);
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  // If auto-load is enabled and we tried but no CSV was found, show a message
  const showAutoLoadInfo = isAutoLoadEnabled && !fileName;

  return (
    <div className="data-upload">
      {showAutoLoadInfo && (
        <div style={{
          backgroundColor: '#fef3c7',
          border: '1px solid #fbbf24',
          borderRadius: '8px',
          padding: '16px',
          marginBottom: '20px',
          display: 'flex',
          alignItems: 'flex-start',
          gap: '12px'
        }}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#f59e0b" strokeWidth="2">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
          </svg>
          <div style={{ flex: 1 }}>
            <p style={{ margin: '0 0 8px 0', fontWeight: 600, color: '#92400e' }}>
              No CSV data available on server
            </p>
            <p style={{ margin: '0 0 8px 0', fontSize: '14px', color: '#78350f' }}>
              Please run <code style={{ 
                backgroundColor: '#fef3c7', 
                padding: '2px 6px', 
                borderRadius: '4px',
                fontFamily: 'monospace'
              }}>python3 app.py</code> to generate the latest CSV data.
            </p>
            <p style={{ margin: 0, fontSize: '14px', color: '#78350f' }}>
              You can also upload a CSV file manually below.
            </p>
          </div>
        </div>
      )}
      <div 
        className={`upload-zone ${isLoading ? 'loading' : ''} ${fileName ? 'has-file' : ''}`}
        onClick={!fileName ? handleClick : undefined}
        onDrop={handleDrop}
        onDragOver={handleDragOver}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".csv"
          onChange={handleFileSelect}
          style={{ display: 'none' }}
        />
        
        {isLoading ? (
          <div className="upload-loading">
            <div className="spinner"></div>
            <p>Processing CSV file...</p>
          </div>
        ) : fileName ? (
          <div className="upload-success">
            <svg className="icon-success" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
            </svg>
            <p className="file-name">{fileName}</p>
            <button className="btn-clear" onClick={handleClear}>
              Clear and upload new file
            </button>
          </div>
        ) : (
          <div className="upload-prompt">
            <svg className="icon-upload" viewBox="0 0 24 24" fill="none" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
            </svg>
            <p className="upload-text">
              Drop your CSV file here or click to browse
            </p>
            <p className="upload-hint">
              Upload your CS Agent analysis results (CSV format)
            </p>
          </div>
        )}
      </div>
      
      {error && (
        <div className="upload-error">
          <svg className="icon-error" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <span>{error}</span>
        </div>
      )}
      
      {!fileName && !showAutoLoadInfo && (
        <div className="csv-source-link">
          <p>Need the latest CSV data?</p>
          <a 
            href="https://drive.google.com/drive/folders/1pOkmUtCodxiK41MpF6CI6b4P_Kq8ADf_?usp=sharing" 
            target="_blank" 
            rel="noopener noreferrer"
            className="drive-link"
          >
            <svg className="icon-folder" viewBox="0 0 24 24" fill="none" stroke="currentColor" width="16" height="16">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 7v10a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-6l-2-2H5a2 2 0 00-2 2z" />
            </svg>
            Access CSV files on Google Drive
          </a>
        </div>
      )}
      
      <div className="upload-info">
        <h4>Data Security Notice</h4>
        <ul>
          {isAutoLoadEnabled ? (
            <>
              <li>CSV data is automatically loaded from the secure server</li>
              <li>Data is fetched only after authentication</li>
              <li>Updates are checked every 30 seconds</li>
              <li>Manual upload is available as a fallback option</li>
            </>
          ) : (
            <>
              <li>Your CSV data is processed entirely in your browser</li>
              <li>No data is sent to or stored on any server</li>
              <li>Data is cleared when you close or refresh the page</li>
              <li>All processing happens locally on your device</li>
            </>
          )}
        </ul>
        {lastAutoLoadTime && (
          <p style={{ fontSize: '12px', color: '#6b7280', marginTop: '8px' }}>
            Last auto-loaded: {lastAutoLoadTime.toLocaleTimeString()}
          </p>
        )}
      </div>
    </div>
  );
};